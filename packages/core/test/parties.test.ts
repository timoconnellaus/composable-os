// Stage 89 step 5 (ADR 1141): parties, a core record. An object declares the roles a person or an
// organisation can have on its records; party.add, party.remove and party.list run on it with its
// own permissions and refuse a role it does not declare; erase, merge and the Trash carry parties;
// a pack's data step (`parties.carry`) makes a retired object's records parties as its upgrade
// hides it, counted by the dry run first.
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, coreRegistry, createInvoker, type ObjectInfo } from "../src/index.ts";
import { check, extId, manifest, plan, reconcile } from "./extension-helpers.ts";
import { context, createUser, refusal, unique } from "./helpers.ts";

const { invoke } = createInvoker(coreRegistry);
const ext = extId("pty");
const ROLES = [
  { value: "tenant", label: "Tenant" },
  { value: "landlord", label: "Landlord" },
];

let admin: ActingUser;
let member: ActingUser;
let viewer: ActingUser;

const job = () =>
  manifest(ext, {
    objects: {
      job: {
        label: "Job",
        plural: "Jobs",
        titleField: "name",
        fields: { name: { type: "text", label: "Name" } },
        parties: { roles: ROLES },
      },
      quote: {
        label: "Quote",
        plural: "Quotes",
        titleField: "name",
        fields: { name: { type: "text", label: "Name" } },
      },
    },
  });

async function person(name = unique("Pat")) {
  return (await invoke("person.create", { displayName: name }, context(member))) as {
    id: string;
  };
}

async function record(object: string, name = unique("Job")) {
  return (await invoke(
    "record.create",
    { object: `${ext}.${object}`, values: { name } },
    context(member),
  )) as { id: string };
}

type Party = { id: string; personId: string | null; role: string; roleLabel: string };
const list = async (input: Record<string, unknown>, user = member) =>
  ((await invoke("party.list", input, context(user))) as { items: Party[] }).items;

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  viewer = await createUser("viewer");
  await reconcile(job());
});

describe("parties on a record", () => {
  it("adds, lists and removes a person in a declared role, with the object's permissions", async () => {
    const tenant = await person("Tina Tenant");
    const { id } = await record("job");
    const added = (await invoke(
      "party.add",
      { object: `${ext}.job`, recordId: id, personId: tenant.id, role: "tenant", note: "Keys" },
      context(member),
    )) as Party;
    expect(added).toMatchObject({ personId: tenant.id, role: "tenant", roleLabel: "Tenant" });
    expect(await list({ object: `${ext}.job`, recordId: id }, viewer)).toMatchObject([
      { id: added.id, name: "Tina Tenant", note: "Keys", recordTitle: expect.any(String) },
    ]);
    expect(await list({ personId: tenant.id })).toMatchObject([
      { object: `${ext}.job`, recordId: id },
    ]);
    // A viewer reads it but cannot change it.
    expect(
      (
        await refusal(
          invoke(
            "party.add",
            { object: `${ext}.job`, recordId: id, personId: tenant.id, role: "landlord" },
            context(viewer),
          ),
        )
      ).code,
    ).toBe("forbidden");
    await invoke("party.remove", { id: added.id }, context(member));
    expect(await list({ object: `${ext}.job`, recordId: id })).toEqual([]);
  });

  it("refuses a role the object does not declare, an object with none, and a double", async () => {
    const p = await person();
    const { id } = await record("job");
    const bad = await refusal(
      invoke(
        "party.add",
        { object: `${ext}.job`, recordId: id, personId: p.id, role: "agency" },
        context(member),
      ),
    );
    expect(bad.code).toBe("invalid_input");
    const quote = await record("quote");
    expect(
      (
        await refusal(
          invoke(
            "party.add",
            { object: `${ext}.quote`, recordId: quote.id, personId: p.id, role: "tenant" },
            context(member),
          ),
        )
      ).code,
    ).toBe("invalid_input");
    const input = { object: `${ext}.job`, recordId: id, personId: p.id, role: "tenant" };
    await invoke("party.add", input, context(member));
    expect((await refusal(invoke("party.add", input, context(member)))).code).toBe("conflict");
    // The same person in another role is a second party.
    await invoke("party.add", { ...input, role: "landlord" }, context(member));
    expect(await list({ object: `${ext}.job`, recordId: id })).toHaveLength(2);
  });

  it("shows the roles in schema.objects", async () => {
    const { objects } = (await invoke(
      "schema.objects",
      { object: `${ext}.job` },
      context(admin),
    )) as { objects: ObjectInfo[] };
    expect(objects[0]?.parties).toEqual({ roles: ROLES });
  });
});

describe("erase, merge and the Trash carry parties", () => {
  it("merge moves the merged person's parties to the one kept, once per role", async () => {
    const kept = await person();
    const merged = await person();
    const a = await record("job");
    const b = await record("job");
    for (const [rec, who] of [
      [a.id, kept.id],
      [a.id, merged.id],
      [b.id, merged.id],
    ] as const) {
      await invoke(
        "party.add",
        { object: `${ext}.job`, recordId: rec, personId: who, role: "tenant" },
        context(member),
      );
    }
    await invoke("person.merge", { survivorId: kept.id, mergedId: merged.id }, context(member));
    expect((await list({ object: `${ext}.job`, recordId: a.id })).map((p) => p.personId)).toEqual([
      kept.id,
    ]);
    expect((await list({ object: `${ext}.job`, recordId: b.id })).map((p) => p.personId)).toEqual([
      kept.id,
    ]);
    // The double on a is dropped, not left behind on the merged person (hidden, but still a row).
    const left = await env.DB.prepare("SELECT count(*) AS n FROM core_party WHERE person_id = ?")
      .bind(merged.id)
      .first<{ n: number }>();
    expect(left?.n).toBe(0);
  });

  it("erase takes the erased person's parties, and clears another party's note naming them", async () => {
    const p = await person();
    const other = await person();
    const { id } = await record("job");
    await invoke(
      "party.add",
      { object: `${ext}.job`, recordId: id, personId: p.id, role: "tenant" },
      context(member),
    );
    const named = (await invoke(
      "party.add",
      {
        object: `${ext}.job`,
        recordId: id,
        personId: other.id,
        role: "landlord",
        note: `Rents to ${p.id}`,
      },
      context(member),
    )) as { id: string };
    await invoke("person.erase", { id: p.id }, context(admin));
    const left = await env.DB.prepare("SELECT count(*) AS n FROM core_party WHERE person_id = ?")
      .bind(p.id)
      .first<{ n: number }>();
    expect(left?.n).toBe(0);
    // The other party stays, its note naming the erased person cleared.
    expect(await list({ object: `${ext}.job`, recordId: id })).toMatchObject([
      { id: named.id, personId: other.id, note: null },
    ]);
  });

  it("the Trash keeps a person's parties, shown again on restore, and the purge takes them", async () => {
    const p = await person();
    const { id } = await record("job");
    await invoke(
      "party.add",
      { object: `${ext}.job`, recordId: id, personId: p.id, role: "landlord" },
      context(member),
    );
    await invoke("person.delete", { id: p.id }, context(member));
    expect(await list({ object: `${ext}.job`, recordId: id })).toEqual([]);
    await invoke("person.restore", { id: p.id }, context(member));
    expect(await list({ object: `${ext}.job`, recordId: id })).toHaveLength(1);
    // A record in the Trash keeps its parties.
    await invoke("record.delete", { object: `${ext}.job`, id }, context(member));
    expect(
      (await refusal(invoke("party.list", { object: `${ext}.job`, recordId: id }, context(member))))
        .code,
    ).toBe("not_found");
    await invoke("record.restore", { object: `${ext}.job`, id }, context(member));
    expect(await list({ object: `${ext}.job`, recordId: id })).toHaveLength(1);
    // Purged for good: its parties go with it.
    await env.DB.prepare("DELETE FROM core_person WHERE id = ?").bind(p.id).run();
    expect(await list({ object: `${ext}.job`, recordId: id })).toEqual([]);
    const left = await env.DB.prepare("SELECT count(*) AS n FROM core_party WHERE person_id = ?")
      .bind(p.id)
      .first<{ n: number }>();
    expect(left?.n).toBe(0);
  });
});

describe("a pack's data step carries a retired object's records onto parties", () => {
  it("counts them in the dry run, then carries every one as the upgrade hides the object", async () => {
    const id = extId("carry");
    const roles = [
      { value: "champion", label: "Champion" },
      { value: "other", label: "Other" },
    ];
    const deal = {
      label: "Deal",
      plural: "Deals",
      titleField: "name",
      fields: { name: { type: "text" as const, label: "Name" } },
    };
    await reconcile(
      manifest(id, {
        objects: {
          deal,
          participant: {
            label: "Participant",
            plural: "Participants",
            titleField: "role",
            fields: {
              role: { type: "select", label: "Role", required: true, options: roles },
              deal: { type: "relation", label: "Deal", to: `${id}.deal`, required: true },
              person: { type: "relation", label: "Person", to: "person", required: true },
              note: { type: "text", label: "Note" },
            },
          },
        },
      }),
    );
    const d = (await invoke(
      "record.create",
      { object: `${id}.deal`, values: { name: "Big one" } },
      context(member),
    )) as { id: string };
    const a = await person();
    const b = await person();
    for (const [who, role, note] of [
      [a.id, "champion", "Loves it"],
      [b.id, "other", null],
    ] as const) {
      await invoke(
        "record.create",
        { object: `${id}.participant`, values: { deal: d.id, person: who, role, note } },
        context(member),
      );
    }
    const next = manifest(id, {
      objects: {
        deal: {
          ...deal,
          parties: {
            roles,
            carry: {
              from: "participant",
              record: "deal",
              person: "person",
              role: "role",
              note: "note",
            },
          },
        },
      },
    });
    const dry = await check(next);
    expect(dry.plan?.changes).toContainEqual(
      expect.objectContaining({
        kind: "carry_parties",
        detail: `2 ${id}.participant records carried onto ${id}.deal's parties`,
      }),
    );
    const planned = await plan(next);
    expect(planned.issues).toEqual([]);
    expect(planned.changes).toContainEqual(
      expect.objectContaining({
        kind: "carry_parties",
        object: `${id}.deal`,
        from: `${id}.participant`,
      }),
    );
    await reconcile(next);
    expect(
      (await list({ object: `${id}.deal`, recordId: d.id })).map((p) => [p.personId, p.role]),
    ).toEqual([
      [a.id, "champion"],
      [b.id, "other"],
    ]);
    // Installed again, it carries nothing more: the object is already retired.
    const again = await plan(next);
    expect(again.changes.filter((c) => c.kind === "carry_parties")).toEqual([]);
  });
});
