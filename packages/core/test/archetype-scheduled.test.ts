// Stage 89 step 4 (ADR 1140): an object made only from `archetypes.scheduled` with a crew, and
// its crew places as the archetype gives them, declare no rule of their own: the host refuses a
// crew member booked in two places at once (the `staffed` rule, ADR 0621), a visit moved moves
// its crew (`timesFrom`, ADR 0751), and a cancelled visit cancels its crew places (ADR 0507). An
// object adopting it with a states map keeps its own states, and `schema.objects` carries the map.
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
import { type ActingUser, invoke, type ObjectInfo } from "../src/index.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";

const ext = extId("sch");
const KIND = `${ext}.kind`;
const VISIT = `${ext}.visit`;
const PLACE = `${ext}.place`;
const SESSION = `${ext}.session`;

const scheduled = archetypes.scheduled({
  object: VISIT,
  type: { to: KIND, label: "Visit type" },
  staff: { crew: "place" },
});
const crew = adoptAlongside(scheduled, {
  objects: { place: { label: "Crew place", plural: "Crew places" } },
});

/** An object already holding data: its own names and states, the archetype's by a map. */
const session = archetypes.scheduled({
  object: SESSION,
  type: { to: KIND, label: "Service" },
  staff: { one: "coach" },
  fields: { starts: "startsAt", ends: "endsAt", type: "service" },
  states: { scheduled: "booked", done: "attended", cancelled: "cancelled" },
});

const manifest = toManifest(
  defineExtension({
    id: ext,
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      kind: {
        label: "Visit type",
        plural: "Visit types",
        titleField: "name",
        fields: { name: { type: "text", label: "Name", required: true } },
      },
      // Nothing of its own but its words.
      visit: adopt(scheduled, { label: "Visit", plural: "Visits" }),
      ...crew.objects,
      session: adopt(session, {
        label: "Session",
        plural: "Sessions",
        fields: {
          coach: { type: "user", label: "Coach" },
          state: {
            type: "select",
            label: "State",
            options: [
              { value: "booked", label: "Booked" },
              { value: "attended", label: "Attended" },
              { value: "cancelled", label: "Cancelled" },
            ],
          },
        },
        states: {
          field: "state",
          initial: "booked",
          moves: [
            { from: "booked", to: "attended", by: ["staff"], final: true },
            { from: "booked", to: "cancelled", by: ["staff"], final: true },
          ],
        },
        staffed: { live: ["booked", "attended"] },
      }),
    },
  }),
);

const NOW = "2031-05-31T00:00:00.000Z";
const at = (day: string, time: string) => `2031-06-${day}T${time}:00.000Z`;

let admin: ActingUser;
const as = (user: ActingUser) => context(user, { clock: () => new Date(NOW) });

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(manifest, NOW);
  await env.DB.prepare(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', '{}', ?, ?, ?)",
  )
    .bind(ext, admin.id, NOW, NOW)
    .run();
}, 60_000);

type Values = Record<string, unknown>;
const create = (object: string, values: Values) =>
  invoke("record.create", { object, values }, as(admin)) as Promise<Values & { id: string }>;
const update = (object: string, id: string, values: Values) =>
  invoke("record.update", { object, id, values }, as(admin)) as Promise<Values & { id: string }>;
const get = async (object: string, id: string) =>
  ((await invoke("record.get", { object, id }, as(admin))) as { values: Values }).values;

let kind: string;
async function visit(starts: string, ends: string) {
  kind ??= (await create(KIND, { name: "Electrical" })).id;
  return (await create(VISIT, { type: kind, starts, ends, zone: "Australia/Sydney" })).id;
}
const place = async (visitId: string, staff: string) =>
  (await create(PLACE, { visit: visitId, staff })).id;

describe("an object made only from the scheduled archetype, with a crew", () => {
  it("passes the contract with no rule of its own", () => {
    expect(validateManifest(manifest).issues).toEqual([]);
  });

  it("refuses a crew member booked in two places at once", async () => {
    const person = await createUser("member");
    const first = await visit(at("02", "09:00"), at("02", "11:00"));
    const second = await visit(at("02", "10:00"), at("02", "12:00"));
    const later = await visit(at("02", "11:00"), at("02", "12:00"));
    await place(first, person.id);
    await expect(place(second, person.id)).rejects.toMatchObject({
      code: "conflict",
      details: { rule: "double_booked", account: person.id },
    });
    // Back to back is not a clash.
    await expect(place(later, person.id)).resolves.toBeTypeOf("string");
  });

  it("moves its crew with it, and cancels their places with it", async () => {
    const person = await createUser("member");
    const v = await visit(at("03", "09:00"), at("03", "11:00"));
    const id = await place(v, person.id);
    expect(await get(PLACE, id)).toMatchObject({ starts: at("03", "09:00"), type: kind });
    await update(VISIT, v, { starts: at("03", "13:00"), ends: at("03", "15:00") });
    expect(await get(PLACE, id)).toMatchObject({
      starts: at("03", "13:00"),
      ends: at("03", "15:00"),
      state: "booked",
    });
    await update(VISIT, v, { state: "cancelled", cancelledReason: "Rain" });
    expect(await get(PLACE, id)).toMatchObject({ state: "cancelled" });
  });
});

describe("schema.objects", () => {
  const read = async (object: string) =>
    ((await invoke("schema.objects", { object }, as(admin))) as { objects: ObjectInfo[] })
      .objects[0];

  it("carries the mark, with a states map where the object names the archetype's states", async () => {
    expect((await read(VISIT))?.archetype).toEqual({ name: "scheduled", fields: {} });
    expect((await read(SESSION))?.archetype).toEqual({
      name: "scheduled",
      fields: { starts: "startsAt", ends: "endsAt", type: "service", staff: "coach" },
      states: { scheduled: "booked", done: "attended" },
    });
    expect((await read(PLACE))?.archetype).toBeNull();
  });
});
