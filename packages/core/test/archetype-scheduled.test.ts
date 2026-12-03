// Stage 89 step 4 (ADR 1140): the scheduled archetype's crew is the host's `staffed` rule, with no
// rule of the pack's own. A fixture whose visit and crew place are made only from
// `archetypes.scheduled({ staff: { crew } })` and the words, first state and cancel each gives
// refuses a crew member put on two overlapping visits, and a visit moved onto a time its crew is
// busy at, whole; and its crew places move and are cancelled with their visit.
import { env } from "cloudflare:workers";
import {
  adopt,
  adoptAlongside,
  archetypes,
  defineExtension,
  toManifest,
  validateManifest,
} from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invoke } from "../src/index.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";

const fixture = (id: string) => {
  const scheduled = archetypes.scheduled({
    object: `${id}.visit`,
    type: `${id}.vtype`,
    staff: { crew: "place" },
  });
  const crew = adoptAlongside(scheduled, {
    objects: {
      place: {
        label: "Crew place",
        plural: "Crew places",
        fields: { visit: { label: "Visit" }, staff: { label: "Who" }, type: { label: "Kind" } },
      },
    },
  });
  const objects = {
    vtype: {
      label: "Visit type",
      plural: "Visit types",
      titleField: "name",
      fields: { name: { type: "text" as const, label: "Name", required: true } },
    },
    visit: adopt(scheduled, {
      label: "Visit",
      plural: "Visits",
      fields: { type: { label: "Kind" } },
      states: {
        initial: "booked",
        add: [{ value: "booked", label: "Booked" }],
        moves: [{ from: "booked", to: "cancelled", by: ["staff"] }],
      },
    }),
    ...crew.objects,
  };
  return toManifest(
    defineExtension({ id, version: "1.0.0", contractVersion: 1, permissions: {}, objects }),
  );
};

const ext = extId("sch");
const VISIT = `${ext}.visit`;
const PLACE = `${ext}.place`;
const NOW = "2031-05-31T00:00:00.000Z";
const at = (day: string, time: string) => `2031-06-${day}T${time}:00.000Z`;

let admin: ActingUser;
const as = (user: ActingUser) => context(user, { clock: () => new Date(NOW) });
type Values = Record<string, unknown>;
const create = (object: string, values: Values) =>
  invoke("record.create", { object, values }, as(admin)) as Promise<Values & { id: string }>;
const update = (object: string, id: string, values: Values) =>
  invoke("record.update", { object, id, values }, as(admin)) as Promise<Values & { id: string }>;
const get = async (object: string, id: string) =>
  ((await invoke("record.get", { object, id }, as(admin))) as { values: Values }).values;

let kind: string;
const visit = async (starts: string, ends: string) =>
  (await create(VISIT, { type: kind, starts, ends, zone: "UTC" })).id;
const place = async (visitId: string, staff: string) =>
  (await create(PLACE, { visit: visitId, staff })).id;
const refused = { code: "conflict", details: { rule: "double_booked" } };

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(fixture(ext), NOW);
  await env.DB.prepare(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', '{}', ?, ?, ?)",
  )
    .bind(ext, admin.id, NOW, NOW)
    .run();
  kind = (await create(`${ext}.vtype`, { name: "Electrical" })).id;
}, 60_000);

describe("a crew made only from the scheduled archetype", () => {
  it("passes the contract", () => {
    expect(validateManifest(fixture("okschd")).issues).toEqual([]);
  });

  it("refuses a crew member booked on two visits at once", async () => {
    const user = await createUser("member");
    await place(await visit(at("02", "09:00"), at("02", "11:00")), user.id);
    const second = await visit(at("02", "10:00"), at("02", "12:00"));
    await expect(place(second, user.id)).rejects.toMatchObject(refused);
    // Another time is free.
    await place(await visit(at("02", "11:00"), at("02", "12:00")), user.id);
  });

  it("refuses, whole, moving a visit onto a time its crew is busy at", async () => {
    const user = await createUser("member");
    await place(await visit(at("03", "09:00"), at("03", "10:00")), user.id);
    const later = await visit(at("03", "13:00"), at("03", "14:00"));
    const id = await place(later, user.id);
    await expect(
      update(VISIT, later, { starts: at("03", "09:30"), ends: at("03", "10:30") }),
    ).rejects.toMatchObject(refused);
    expect(await get(VISIT, later)).toMatchObject({ starts: at("03", "13:00") });
    expect(await get(PLACE, id)).toMatchObject({ starts: at("03", "13:00") });
  });

  it("moves its crew places with it, and cancels them with it", async () => {
    const user = await createUser("member");
    const v = await visit(at("04", "09:00"), at("04", "10:00"));
    const id = await place(v, user.id);
    await update(VISIT, v, { starts: at("04", "11:00"), ends: at("04", "12:00") });
    expect(await get(PLACE, id)).toMatchObject({ starts: at("04", "11:00"), state: "booked" });
    await update(VISIT, v, { state: "cancelled" });
    expect(await get(PLACE, id)).toMatchObject({ state: "cancelled" });
  });
});
