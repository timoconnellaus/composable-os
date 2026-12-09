// s89-5 (stage 89 step 5, ADR 1141): parties, a core record on any object. The owner's
// examples, as tests against the real Postgres: core_party, party.add / party.remove / party.list on an
// object that declares `parties: { roles }` with that object's own permissions, every record a
// person or organisation is on across objects, the Trash, merge and erase carrying parties, and
// Deals' participants carried onto parties when the pack upgrades (dry run counted first).
import { tableColumns } from "@composable-os/db";
import deals from "@composable-os/pack-deals";
import { type ExtensionManifest, toManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invoke } from "../src/index.ts";
import { db, rawSql } from "./database.ts";
import { extId, manifest, plan, reconcile } from "./extension-helpers.ts";
import dealsBefore from "./fixtures/s89-5-deals-before.json";
import { context, createUser, refusal, unique } from "./helpers.ts";

// `invoke` is typed by the registry; these operations are new, so call them loosely.
// biome-ignore lint/suspicious/noExplicitAny: operations added by the build under test
const run = invoke as unknown as (name: string, input: unknown, ctx: unknown) => Promise<any>;

let admin: ActingUser;
let member: ActingUser;
let viewer: ActingUser;
let ext: string;
let JOB: string;
let MEMO: string;
let PLAIN: string;

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  viewer = await createUser("viewer");
  ext = extId("pty");
  JOB = `${ext}.job`;
  MEMO = `${ext}.memo`;
  PLAIN = `${ext}.plain`;
  const title = { title: { type: "text", label: "Title", required: true } };
  await reconcile(
    manifest(ext, {
      objects: {
        job: {
          label: "Job",
          plural: "Jobs",
          titleField: "title",
          fields: title,
          parties: {
            roles: [
              { value: "agency", label: "Agency" },
              { value: "landlord", label: "Landlord" },
              { value: "tenant", label: "Tenant" },
            ],
          },
        },
        memo: {
          label: "Memo",
          plural: "Memos",
          titleField: "title",
          fields: title,
          parties: { roles: [{ value: "author", label: "Author" }] },
        },
        plain: { label: "Plain", plural: "Plains", titleField: "title", fields: title },
      },
    } as never),
  );
});

const person = async () =>
  (await run("person.create", { displayName: unique("Pat ") }, context(member))) as { id: string };
const organisation = async () =>
  (await run("organisation.create", { name: unique("Acme ") }, context(member))) as { id: string };
const record = async (object = JOB) =>
  (await run("record.create", { object, values: { title: unique("Rec ") } }, context(member))) as {
    id: string;
    title: string;
  };
type Who = { object: "person" | "organisation"; id: string };
const add = (object: string, id: string, who: Who, role: string, user = member, note?: string) =>
  run(
    "party.add",
    {
      object,
      recordId: id,
      ...(who.object === "person" ? { personId: who.id } : { organisationId: who.id }),
      role,
      ...(note ? { note } : {}),
    },
    context(user),
  );
type PartyItem = {
  id: string;
  object: string;
  recordId: string;
  personId: string | null;
  organisationId: string | null;
  role: string;
  note: string | null;
};
/** A record's parties (`object` + `id`), or everything a person or organisation is on. */
const list = async (object: string, id: string, user = member) => {
  const input =
    object === "person"
      ? { personId: id }
      : object === "organisation"
        ? { organisationId: id }
        : { object, recordId: id };
  const { items } = (await run("party.list", input, context(user))) as { items: PartyItem[] };
  return {
    items: items.map((p) => ({
      ...p,
      who: p.personId
        ? { object: "person", id: p.personId }
        : { object: "organisation", id: p.organisationId as string },
    })),
  };
};
const remove = (object: string, recordId: string, partyId: string | undefined, user = member) =>
  run("party.remove", { id: partyId, object, recordId }, context(user));
const on = async (object: string, id: string) =>
  (await list(object, id)).items.map((p) => `${p.who.object}:${p.who.id}:${p.role}`).sort();
/** core_party's rows that name `value` in any column (whatever the columns are called). */
const partyRows = async (value: string) =>
  (await rawSql.all<Record<string, unknown>>("SELECT * FROM core_party")).filter((row) =>
    Object.values(row).includes(value),
  );

describe("core_party (migration 1830)", () => {
  it("given the migrations, then core_party holds the record, a person or an organisation, a role, a note and who added it", async () => {
    const cols = await tableColumns(db, "core_party");
    expect(cols.length).toBeGreaterThan(0);
    for (const part of [/record/, /person/, /organisation/, /role/, /note/, /added|by/]) {
      expect(
        cols.some((c) => part.test(c)),
        `a column for ${part}`,
      ).toBe(true);
    }
  });
});

describe("party.add, party.remove, party.list", () => {
  it("given a job that declares agency, landlord and tenant, when a member puts a tenant and an agency on it with a note, then the job lists both in their roles", async () => {
    const job = await record();
    const tenant = await person();
    const agency = await organisation();
    await add(JOB, job.id, { object: "person", id: tenant.id }, "tenant", member, "Has the keys");
    await add(JOB, job.id, { object: "organisation", id: agency.id }, "agency");
    const items = (await list(JOB, job.id)).items;
    expect(items.map((p) => `${p.who.object}:${p.who.id}:${p.role}`).sort()).toEqual(
      [`person:${tenant.id}:tenant`, `organisation:${agency.id}:agency`].sort(),
    );
    expect(items.find((p) => p.role === "tenant")?.note).toBe("Has the keys");
    // The row records who added it.
    const [row] = await partyRows(tenant.id);
    expect(Object.values(row ?? {})).toContain(member.id);
  });

  it("given someone already on a job as tenant, when they are added as tenant again, then they are on it once; as landlord too, then twice in two roles", async () => {
    const job = await record();
    const p = await person();
    await add(JOB, job.id, { object: "person", id: p.id }, "tenant");
    await add(JOB, job.id, { object: "person", id: p.id }, "tenant").catch((e) => e);
    expect(await on(JOB, job.id)).toEqual([`person:${p.id}:tenant`]);
    await add(JOB, job.id, { object: "person", id: p.id }, "landlord");
    expect(await on(JOB, job.id)).toEqual([`person:${p.id}:landlord`, `person:${p.id}:tenant`]);
  });

  it("given a party on a job, when a member removes it, then the job no longer lists it and the person is unchanged; removing it again is not found", async () => {
    const job = await record();
    const p = await person();
    await add(JOB, job.id, { object: "person", id: p.id }, "tenant");
    const [party] = (await list(JOB, job.id)).items;
    await remove(JOB, job.id, party?.id);
    expect((await list(JOB, job.id)).items).toEqual([]);
    expect(await run("person.get", { id: p.id }, context(member))).toMatchObject({ id: p.id });
    expect(await refusal(remove(JOB, job.id, party?.id))).toMatchObject({ code: "not_found" });
  });

  it("given a job, when a role it does not declare is used (plumber, or the memo's author), then it is refused and nothing is written", async () => {
    const job = await record();
    const p = await person();
    expect(
      await refusal(add(JOB, job.id, { object: "person", id: p.id }, "plumber")),
    ).toMatchObject({ code: "invalid_input" });
    expect(await refusal(add(JOB, job.id, { object: "person", id: p.id }, "author"))).toMatchObject(
      {
        code: "invalid_input",
      },
    );
    expect(await partyRows(job.id)).toEqual([]);
  });

  it("given an object that declares no parties, when someone is added to or listed on its record, then it is refused", async () => {
    const plain = await record(PLAIN);
    const p = await person();
    expect(
      await refusal(add(PLAIN, plain.id, { object: "person", id: p.id }, "tenant")),
    ).toMatchObject({ code: "invalid_input" });
    expect(await refusal(list(PLAIN, plain.id))).toMatchObject({ code: "invalid_input" });
    expect(await partyRows(plain.id)).toEqual([]);
  });

  it("given a record or a person that is not there, when a party is added, then it is not found", async () => {
    const job = await record();
    const p = await person();
    expect(
      await refusal(add(JOB, "rec_nothere", { object: "person", id: p.id }, "tenant")),
    ).toMatchObject({ code: "not_found" });
    expect(
      await refusal(add(JOB, job.id, { object: "person", id: "per_nothere" }, "tenant")),
    ).toMatchObject({ code: "not_found" });
  });

  it("given a viewer, who may read jobs but not change them, then they may list a job's parties but not add or remove one", async () => {
    const job = await record();
    const p = await person();
    expect(
      await refusal(add(JOB, job.id, { object: "person", id: p.id }, "tenant", viewer)),
    ).toMatchObject({ code: "forbidden" });
    await add(JOB, job.id, { object: "person", id: p.id }, "tenant");
    const items = (await list(JOB, job.id, viewer)).items;
    expect(items.map((i) => i.who.id)).toEqual([p.id]);
    expect(await refusal(remove(JOB, job.id, items[0]?.id, viewer))).toMatchObject({
      code: "forbidden",
    });
    expect(await on(JOB, job.id)).toEqual([`person:${p.id}:tenant`]);
  });

  it("given a person on a job and on a memo, and an organisation on the job, when their records are listed, then each lists every record they are on, across objects, and as what", async () => {
    const p = await person();
    const org = await organisation();
    const job = await record();
    const memo = await record(MEMO);
    await add(JOB, job.id, { object: "person", id: p.id }, "tenant");
    await add(MEMO, memo.id, { object: "person", id: p.id }, "author");
    await add(JOB, job.id, { object: "organisation", id: org.id }, "agency");
    const theirs = (await list("person", p.id, viewer)).items;
    expect(theirs.map((i) => `${i.object}:${i.recordId}:${i.role}`).sort()).toEqual(
      [`${JOB}:${job.id}:tenant`, `${MEMO}:${memo.id}:author`].sort(),
    );
    const its = (await list("organisation", org.id)).items;
    expect(its.map((i) => `${i.object}:${i.recordId}:${i.role}`)).toEqual([
      `${JOB}:${job.id}:agency`,
    ]);
  });
});

describe("the Trash, merge and erase carry parties", () => {
  it("given a job with a tenant, when the job goes to the Trash and is restored, then the tenant is still on it", async () => {
    const job = await record();
    const p = await person();
    await add(JOB, job.id, { object: "person", id: p.id }, "tenant", member, "Gate code 1234");
    await run("record.delete", { object: JOB, id: job.id }, context(member));
    await run("record.restore", { object: JOB, id: job.id }, context(member));
    const items = (await list(JOB, job.id)).items;
    expect(items.map((i) => `${i.who.id}:${i.role}:${i.note}`)).toEqual([
      `${p.id}:tenant:Gate code 1234`,
    ]);
  });

  it("given a tenant on a job, when the person goes to the Trash and is restored, then they are on the job again", async () => {
    const job = await record();
    const p = await person();
    await add(JOB, job.id, { object: "person", id: p.id }, "tenant");
    await run("person.delete", { id: p.id }, context(member));
    await run("person.restore", { id: p.id }, context(member));
    expect(await on(JOB, job.id)).toEqual([`person:${p.id}:tenant`]);
  });

  it("given two people on a job (the survivor as tenant; the other as tenant and landlord), when they are merged, then the survivor is on it as tenant and landlord, once each, and the merged-away person is on nothing", async () => {
    const job = await record();
    const survivor = await person();
    const merged = await person();
    await add(JOB, job.id, { object: "person", id: survivor.id }, "tenant");
    await add(JOB, job.id, { object: "person", id: merged.id }, "tenant");
    await add(JOB, job.id, { object: "person", id: merged.id }, "landlord");
    await run("person.merge", { survivorId: survivor.id, mergedId: merged.id }, context(member));
    expect(await on(JOB, job.id)).toEqual([
      `person:${survivor.id}:landlord`,
      `person:${survivor.id}:tenant`,
    ]);
    expect(await partyRows(merged.id)).toEqual([]);
  });

  it("given an agency on a job, when it is merged into another organisation, then the survivor is the job's agency", async () => {
    const job = await record();
    const keep = await organisation();
    const gone = await organisation();
    await add(JOB, job.id, { object: "organisation", id: gone.id }, "agency");
    await run("organisation.merge", { survivorId: keep.id, mergedId: gone.id }, context(member));
    expect(await on(JOB, job.id)).toEqual([`organisation:${keep.id}:agency`]);
    expect(await partyRows(gone.id)).toEqual([]);
  });

  it("given a person and an organisation on a job, when an admin erases each, then their parties go with them and the job's other parties stay", async () => {
    const job = await record();
    const erased = await person();
    const other = await person();
    const org = await organisation();
    await add(JOB, job.id, { object: "person", id: erased.id }, "tenant");
    await add(JOB, job.id, { object: "person", id: other.id }, "landlord");
    await add(JOB, job.id, { object: "organisation", id: org.id }, "agency");
    await run("person.erase", { id: erased.id }, context(admin));
    await run("organisation.erase", { id: org.id }, context(admin));
    expect(await partyRows(erased.id)).toEqual([]);
    expect(await partyRows(org.id)).toEqual([]);
    expect(await on(JOB, job.id)).toEqual([`person:${other.id}:landlord`]);
  });
});

describe("Deals' participants are carried onto parties", () => {
  it("given Deals as installed today with five participants, when the upgraded Deals is planned, then the dry run counts five and writes nothing; when it is applied, every participant's deal, person, role and note is a party; a second upgrade moves nothing", async () => {
    const before = structuredClone(dealsBefore) as unknown as ExtensionManifest;
    const now = toManifest(deals);
    expect(before.objects.participant).toBeDefined();
    expect(now.objects.participant).toBeUndefined();

    // Deals as installed today (the participant object, no parties), as a host has it.
    await reconcile(before);
    const stamp = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role, kind) VALUES ('extension:deals', 'Deals', 'deals@extensions.crm.invalid', false, ?, ?, 'member', 'extension') ON CONFLICT DO NOTHING",
      stamp,
      stamp,
    );
    await rawSql.run(
      "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES ('deals', 'shipped', 'active', ?, 'test', ?, 'extension:deals', ?, ?) ON CONFLICT (id) DO UPDATE SET source = excluded.source, status = excluded.status, version = excluded.version, commit_oid = excluded.commit_oid, manifest = excluded.manifest, user_id = excluded.user_id, installed_at = excluded.installed_at, updated_at = excluded.updated_at",
      before.version,
      JSON.stringify(before),
      stamp,
      stamp,
    );

    const made: { deal: string; person: string; role: string; note: string | null }[] = [];
    for (const [role, note] of [
      ["decisionMaker", "Signs the cheques"],
      ["champion", null],
      ["influencer", null],
      ["user", "Uses it daily"],
      ["other", null],
    ] as const) {
      const deal = (await run(
        "record.create",
        { object: "deals.deal", values: { name: unique("Deal ") } },
        context(member),
      )) as { id: string };
      const p = await person();
      await run(
        "record.create",
        {
          object: "deals.participant",
          values: { deal: deal.id, person: p.id, role, ...(note ? { note } : {}) },
        },
        context(member),
      );
      made.push({ deal: deal.id, person: p.id, role, note });
    }

    // The dry run: counted, nothing written.
    const dry = await plan(now);
    expect(dry.issues).toEqual([]);
    const counted = dry.changes.filter((c) => JSON.stringify(c).includes("participant"));
    expect(counted.length, "the plan names the participants it moves").toBeGreaterThan(0);
    expect(JSON.stringify(counted)).toMatch(/\b5\b/);
    expect(await partyRows("deals.deal")).toEqual([]);

    // Applied: every participant survives as a party on its deal.
    await reconcile(now);
    for (const m of made) {
      const items = (await list("deals.deal", m.deal)).items;
      expect(items.map((i) => ({ who: i.who.id, role: i.role, note: i.note }))).toEqual([
        { who: m.person, role: m.role, note: m.note },
      ]);
    }
    const all = await partyRows("deals.deal");
    expect(all).toHaveLength(made.length);

    // A second upgrade moves nothing again.
    await reconcile(now);
    expect(await partyRows("deals.deal")).toHaveLength(made.length);
  });
});
