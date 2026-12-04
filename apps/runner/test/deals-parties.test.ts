// Stage 89 step 5 (ADR 1141): Deals' participants carried onto core parties by the pack's data
// step, through the real upgrade. A host running the Deals of before (a `participant` object: a
// deal, a person, a role and a note) is upgraded to this release's: the dry run counts what it will
// carry first, writing nothing, and the shipped install then carries every participant's deal,
// person, role and note onto the deal's parties and retires `deals.participant` (hidden, its rows
// kept for the usual 30 days). Installed again, it carries nothing twice.
import { env } from "cloudflare:workers";
import {
  type ActingUser,
  applyPlan,
  installShippedExtensions,
  planReconcile,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { type ExtensionManifest, manifestSchema, toManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import deals from "../../../packs/deals/index.ts";
import { call, createAdmin, db, host, unique } from "./helpers.ts";

let admin: ActingUser;

const ROLES = [
  { value: "decisionMaker", label: "Decision maker" },
  { value: "champion", label: "Champion" },
  { value: "influencer", label: "Influencer" },
  { value: "user", label: "User" },
  { value: "other", label: "Other" },
];

/** Deals as it was before this release: no parties, and its own participant object. */
function dealsBefore(): ExtensionManifest {
  const m = structuredClone(toManifest(deals as never)) as ExtensionManifest;
  const deal = m.objects.deal as ExtensionManifest["objects"][string] & { parties?: unknown };
  delete deal.parties;
  m.objects.participant = {
    label: "Deal participant",
    plural: "Deal participants",
    icon: "users",
    titleField: "role",
    description: "A person involved in a deal, and their role in it.",
    navigation: "none",
    fields: {
      role: { type: "select", label: "Role", required: true, options: ROLES },
      deal: { type: "relation", label: "Deal", to: "deals.deal", required: true },
      person: { type: "relation", label: "Person", to: "person", required: true },
      note: { type: "text", label: "Note" },
    },
    indexes: [["deal"], ["person"]],
  } as never;
  return manifestSchema.parse(m);
}

const count = async (sql: string) =>
  Number((await env.DB.prepare(sql).first<{ n: number }>())?.n ?? 0);

type Before = { deal: string; person: string; role: string; note: string | null };
const before: Before[] = [];
let trashed: string;

beforeAll(async () => {
  admin = await createAdmin();
  const plan = await planReconcile(db.query, dealsBefore(), { now: new Date().toISOString() });
  expect(plan.issues).toEqual([]);
  await applyPlan((statements) => db.batch(statements), plan);
  await refreshSchemaRegistry(db.query);
  const person = async () =>
    (await call<{ id: string }>(admin, "person.create", { displayName: unique("P") })).id;
  const pipeline = await call<{ id: string }>(admin, "record.create", {
    object: "deals.pipeline",
    values: { name: "Sales", position: 1 },
  });
  const stage = await call<{ id: string }>(admin, "record.create", {
    object: "deals.stage",
    values: { name: "Talking", pipeline: pipeline.id, position: 1, type: "open" },
  });
  const deal = async (name: string) =>
    (
      await call<{ id: string }>(admin, "record.create", {
        object: "deals.deal",
        values: { name, pipeline: pipeline.id, stage: stage.id },
      })
    ).id;
  const [a, b] = [await deal("Acme renewal"), await deal("Globex pilot")];
  const [p, q, r] = [await person(), await person(), await person()];
  for (const row of [
    { deal: a, person: p, role: "decisionMaker", note: "Signs off" },
    { deal: a, person: q, role: "champion", note: null },
    { deal: a, person: p, role: "user", note: null },
    { deal: b, person: r, role: "influencer", note: "Met at the expo" },
    { deal: b, person: q, role: "other", note: null },
  ]) {
    await call(admin, "record.create", { object: "deals.participant", values: row });
    before.push(row);
  }
  // A participant already in the Trash is not carried.
  const gone = await call<{ id: string }>(admin, "record.create", {
    object: "deals.participant",
    values: { deal: b, person: p, role: "user" },
  });
  await call(admin, "record.delete", { object: "deals.participant", id: gone.id });
  trashed = p;
});

describe("Deals' participants become parties", () => {
  it("the dry run counts every participant it will carry, and writes nothing", async () => {
    const plan = await planReconcile(db.query, toManifest(deals as never), {
      now: new Date().toISOString(),
    });
    expect(plan.issues).toEqual([]);
    expect(plan.changes).toContainEqual({
      kind: "carry_parties",
      object: "deals.deal",
      from: "deals.participant",
      detail: "5 deals.participant records carried onto deals.deal's parties",
    });
    expect(await count("SELECT count(*) AS n FROM core_party")).toBe(0);
  });

  it("the upgrade carries every participant's deal, person, role and note, once", async () => {
    const results = await installShippedExtensions({ db, host });
    expect(results).toContainEqual({ id: "deals", outcome: "installed" });
    const carried = [];
    for (const deal of new Set(before.map((row) => row.deal))) {
      const { items } = await call<{
        items: { recordId: string; personId: string; role: string; note: string | null }[];
      }>(admin, "party.list", { object: "deals.deal", recordId: deal });
      carried.push(
        ...items.map((i) => ({ deal: i.recordId, person: i.personId, role: i.role, note: i.note })),
      );
    }
    expect(carried).toEqual(before);
    expect(carried.some((c) => c.deal === before[3]?.deal && c.person === trashed)).toBe(false);
    // deals.participant is retired: no longer an object of the host's, its rows kept, hidden.
    const object = await env.DB.prepare(
      "SELECT status FROM core_extension_objects WHERE name = 'deals.participant'",
    ).first<{ status: string }>();
    expect(object?.status).toBe("hidden");
    await expect(call(admin, "record.list", { object: "deals.participant" })).rejects.toMatchObject(
      { code: "invalid_input" },
    );
    // Nothing more is carried by a later release.
    const again = await planReconcile(db.query, toManifest(deals as never), {
      now: new Date().toISOString(),
    });
    expect(again.changes.filter((c) => c.kind === "carry_parties")).toEqual([]);
    expect(await count("SELECT count(*) AS n FROM core_party")).toBe(before.length);
  });

  it("the deal's roles are the participants' five", async () => {
    const { objects } = await call<{ objects: { parties: unknown }[] }>(admin, "schema.objects", {
      object: "deals.deal",
    });
    expect(objects[0]?.parties).toEqual({ roles: ROLES });
  });
});
