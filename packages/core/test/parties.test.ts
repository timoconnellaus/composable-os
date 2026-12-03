// Stage 89 step 5 (ADR 1141): parties, a core record on any object. party.add, party.remove and
// party.list on an object that declares `parties: { roles }`, with its own permissions; the person
// page's list across objects; merge, erase and the Trash carrying them; and the data step that
// moves a retired object's records onto them (Deals' participants).
import { env } from "cloudflare:workers";
import deals from "@composable-os/pack-deals";
import { type ExtensionManifest, toManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invoke, operationObject } from "../src/index.ts";
import { coreRegistry } from "../src/invoke.ts";
import { extId, manifest, plan, reconcile } from "./extension-helpers.ts";
import { context, createUser, refusal, unique } from "./helpers.ts";

let admin: ActingUser;
let member: ActingUser;
let viewer: ActingUser;
let ext: string;
let JOB: string;
let NOTE: string;

const ROLES = [
  { value: "agency", label: "Agency" },
  { value: "landlord", label: "Landlord" },
  { value: "tenant", label: "Tenant" },
];

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  viewer = await createUser("viewer");
  ext = extId("pty");
  JOB = `${ext}.job`;
  NOTE = `${ext}.memo`;
  await reconcile(
    manifest(ext, {
      objects: {
        job: {
          label: "Job",
          plural: "Jobs",
          titleField: "title",
          fields: { title: { type: "text", label: "Title", required: true } },
          parties: { roles: ROLES },
        },
        memo: {
          label: "Memo",
          plural: "Memos",
          titleField: "title",
          fields: { title: { type: "text", label: "Title", required: true } },
          parties: { roles: [{ value: "author", label: "Author" }] },
        },
        plain: {
          label: "Plain",
          plural: "Plains",
          titleField: "title",
          fields: { title: { type: "text", label: "Title", required: true } },
        },
      },
    }),
  );
});

const person = async (name = "P ") =>
  (await invoke("person.create", { displayName: unique(name) }, context(member))) as {
    id: string;
  };
const organisation = async () =>
  (await invoke("organisation.create", { name: unique("Org ") }, context(member))) as {
    id: string;
  };
const record = async (object = JOB) =>
  (await invoke(
    "record.create",
    { object, values: { title: unique("Rec ") } },
    context(member),
  )) as { id: string; title: string };
const add = (
  object: string,
  id: string,
  who: { object: "person" | "organisation"; id: string },
  role: string,
  user = member,
  note?: string,
) => invoke("party.add", { object, id, who, role, ...(note ? { note } : {}) }, context(user));
const list = (object: string, id: string, user = member) =>
  invoke("party.list", { object, id }, context(user));
const rows = async (where: string, ...binds: string[]) =>
  (
    await env.DB.prepare(`SELECT * FROM core_party WHERE ${where} ORDER BY created_at, id`)
      .bind(...binds)
      .all<Record<string, string | null>>()
  ).results;

describe("party.add, party.remove and party.list", () => {
  it("puts people and organisations on a record in its declared roles, and takes one off", async () => {
    const job = await record();
    const tenant = await person("Tenant ");
    const agency = await organisation();
    const added = await add(
      JOB,
      job.id,
      { object: "person", id: tenant.id },
      "tenant",
      member,
      "Has the keys",
    );
    expect(added).toMatchObject({
      object: JOB,
      recordId: job.id,
      recordTitle: job.title,
      who: { object: "person", id: tenant.id },
      role: "tenant",
      roleLabel: "Tenant",
      note: "Has the keys",
      addedBy: member.id,
      created: true,
    });
    expect(added.id).toMatch(/^pty_/);
    await add(JOB, job.id, { object: "organisation", id: agency.id }, "agency");
    // Once per role: the same again returns the party already there.
    const again = await add(JOB, job.id, { object: "person", id: tenant.id }, "tenant");
    expect(again).toMatchObject({ id: added.id, created: false });
    // Someone may be on a record in two roles (the landlord lives there).
    await add(JOB, job.id, { object: "person", id: tenant.id }, "landlord");

    const on = await list(JOB, job.id, viewer);
    expect(on.items.map((p) => [p.who.object, p.who.id, p.role])).toEqual([
      ["person", tenant.id, "tenant"],
      ["organisation", agency.id, "agency"],
      ["person", tenant.id, "landlord"],
    ]);
    expect(on.items[1]?.who.name).toMatch(/^Org /);

    await invoke("party.remove", { object: JOB, id: job.id, partyId: added.id }, context(member));
    expect((await list(JOB, job.id)).items.map((p) => p.role)).toEqual(["agency", "landlord"]);
    expect(
      await refusal(
        invoke("party.remove", { object: JOB, id: job.id, partyId: added.id }, context(member)),
      ),
    ).toMatchObject({ code: "not_found" });
  });

  it("refuses a role the object does not declare, and an object that declares none", async () => {
    const job = await record();
    const p = await person();
    expect(
      await refusal(add(JOB, job.id, { object: "person", id: p.id }, "plumber")),
    ).toMatchObject({
      code: "invalid_input",
      details: { rule: "party_role", allowed: ["agency", "landlord", "tenant"] },
    });
    const plain = await record(`${ext}.plain`);
    expect(
      await refusal(add(`${ext}.plain`, plain.id, { object: "person", id: p.id }, "tenant")),
    ).toMatchObject({ code: "invalid_input", details: { rule: "no_parties" } });
    expect(await refusal(list(`${ext}.plain`, plain.id))).toMatchObject({ code: "invalid_input" });
    // A party on another object's role is refused too: roles are each object's own.
    expect(
      await refusal(add(NOTE, (await record(NOTE)).id, { object: "person", id: p.id }, "tenant")),
    ).toMatchObject({ details: { rule: "party_role" } });
    expect(await rows("record_id = ?", job.id)).toEqual([]);
  });

  it("needs the object's update permission to change parties and its read permission to list them", async () => {
    const job = await record();
    const p = await person();
    expect(
      await refusal(add(JOB, job.id, { object: "person", id: p.id }, "tenant", viewer)),
    ).toMatchObject({
      code: "forbidden",
    });
    await add(JOB, job.id, { object: "person", id: p.id }, "tenant");
    const [party] = (await list(JOB, job.id, viewer)).items;
    expect(
      await refusal(
        invoke(
          "party.remove",
          { object: JOB, id: job.id, partyId: party?.id ?? "" },
          context(viewer),
        ),
      ),
    ).toMatchObject({ code: "forbidden" });
    // The record's object is the call's object: an extension needs it in its permissions, as for
    // record.get and record.update.
    const op = coreRegistry.get("party.add");
    expect(op && operationObject(op, { object: JOB, id: job.id })).toBe(JOB);
    const listOp = coreRegistry.get("party.list");
    expect(listOp && operationObject(listOp, { object: "person", id: p.id })).toBe("person");
    // A record that is not there is not found.
    expect(
      await refusal(add(JOB, "rec_nothere", { object: "person", id: p.id }, "tenant")),
    ).toMatchObject({ code: "not_found" });
    expect(
      await refusal(add(JOB, job.id, { object: "person", id: "per_nothere" }, "tenant")),
    ).toMatchObject({ code: "not_found" });
  });

  it("lists every record a person or an organisation is on, across objects", async () => {
    const p = await person();
    const org = await organisation();
    const job = await record();
    const memo = await record(NOTE);
    await add(JOB, job.id, { object: "person", id: p.id }, "tenant");
    await add(NOTE, memo.id, { object: "person", id: p.id }, "author");
    await add(JOB, job.id, { object: "organisation", id: org.id }, "agency");
    const theirs = await list("person", p.id, viewer);
    expect(theirs.items.map((i) => [i.object, i.recordId, i.recordTitle, i.roleLabel])).toEqual([
      [NOTE, memo.id, memo.title, "Author"],
      [JOB, job.id, job.title, "Tenant"],
    ]);
    expect(theirs.more).toBe(false);
    expect((await list("organisation", org.id)).items.map((i) => [i.recordId, i.role])).toEqual([
      [job.id, "agency"],
    ]);
  });
});

describe("the Trash, merge and erase", () => {
  it("keeps a record's parties while it is in the Trash and has them back when restored", async () => {
    const job = await record();
    const p = await person();
    await add(JOB, job.id, { object: "person", id: p.id }, "tenant");
    await invoke("record.delete", { object: JOB, id: job.id }, context(member));
    expect(await refusal(list(JOB, job.id))).toMatchObject({ code: "not_found" });
    expect((await list("person", p.id)).items).toEqual([]);
    expect(await rows("record_id = ?", job.id)).toHaveLength(1);
    await invoke("record.restore", { object: JOB, id: job.id }, context(member));
    expect((await list(JOB, job.id)).items.map((i) => i.who.id)).toEqual([p.id]);
  });

  it("keeps a person's parties while they are in the Trash, and the purge takes them with them", async () => {
    const job = await record();
    const p = await person();
    await add(JOB, job.id, { object: "person", id: p.id }, "tenant");
    await invoke("person.delete", { id: p.id }, context(member));
    expect((await list(JOB, job.id)).items).toEqual([]);
    await invoke("person.restore", { id: p.id }, context(member));
    expect((await list(JOB, job.id)).items.map((i) => i.who.id)).toEqual([p.id]);
    await invoke("person.delete", { id: p.id }, context(member));
    await env.DB.prepare(
      "UPDATE core_person SET deleted_at = '2000-01-01T00:00:00.000Z' WHERE id = ?",
    )
      .bind(p.id)
      .run();
    await invoke(
      "trash.purge",
      { limit: 100 },
      {
        ...context(admin),
        actor: "automation",
        origin: { surface: "system", automationId: "trash.purge" },
      },
    );
    expect(await rows("person_id = ?", p.id)).toEqual([]);
  });

  it("moves a merged person's and organisation's parties to the survivor, once", async () => {
    const job = await record();
    const survivor = await person();
    const merged = await person();
    await add(JOB, job.id, { object: "person", id: survivor.id }, "tenant");
    await add(JOB, job.id, { object: "person", id: merged.id }, "tenant");
    await add(JOB, job.id, { object: "person", id: merged.id }, "landlord");
    await invoke("person.merge", { survivorId: survivor.id, mergedId: merged.id }, context(member));
    expect((await list(JOB, job.id)).items.map((i) => [i.who.id, i.role])).toEqual([
      [survivor.id, "tenant"],
      [survivor.id, "landlord"],
    ]);
    expect(await rows("person_id = ?", merged.id)).toEqual([]);

    const keep = await organisation();
    const gone = await organisation();
    await add(JOB, job.id, { object: "organisation", id: gone.id }, "agency");
    await invoke("organisation.merge", { survivorId: keep.id, mergedId: gone.id }, context(member));
    expect((await list("organisation", keep.id)).items.map((i) => i.recordId)).toEqual([job.id]);
  });

  it("erases a person's parties with them, and their name from a note on someone else's", async () => {
    const job = await record();
    const subject = await person("Zebulon ");
    const other = await person();
    const subjectRow = (await invoke("person.get", { id: subject.id }, context(member))) as {
      displayName: string;
    };
    await add(JOB, job.id, { object: "person", id: subject.id }, "tenant");
    await add(
      JOB,
      job.id,
      { object: "person", id: other.id },
      "landlord",
      member,
      `Call ${subject.id} first`,
    );
    await invoke("person.erase", { id: subject.id }, context(admin));
    expect(await rows("person_id = ?", subject.id)).toEqual([]);
    const [kept] = await rows("person_id = ?", other.id);
    expect(kept).toMatchObject({ role: "landlord", note: null });
    expect(subjectRow.displayName).toMatch(/^Zebulon /);
  });
});

describe("the data step: a retired object's records become parties", () => {
  const v1 = (id: string) =>
    manifest(id, {
      objects: {
        deal: {
          label: "Deal",
          plural: "Deals",
          titleField: "title",
          fields: { title: { type: "text", label: "Title", required: true } },
        },
        participant: {
          label: "Participant",
          plural: "Participants",
          titleField: "role",
          fields: {
            role: {
              type: "select",
              label: "Role",
              required: true,
              options: [
                { value: "champion", label: "Champion" },
                { value: "other", label: "Other" },
              ],
            },
            deal: { type: "relation", label: "Deal", to: `${id}.deal`, required: true },
            person: { type: "relation", label: "Person", to: "person", required: true },
            note: { type: "text", label: "Note" },
          },
        },
      },
    });
  const v2 = (id: string, roles = ["champion", "other"]) =>
    manifest(id, {
      objects: {
        deal: {
          label: "Deal",
          plural: "Deals",
          titleField: "title",
          fields: { title: { type: "text", label: "Title", required: true } },
          parties: {
            roles: roles.map((value) => ({ value, label: value })),
            movedFrom: {
              object: "participant",
              record: "deal",
              party: "person",
              role: "role",
              note: "note",
            },
          },
        },
      },
    });

  it("counts them in the dry run, moves every live one keeping its deal, person, role and note, and only once", async () => {
    const id = extId("mv");
    await reconcile(v1(id));
    const deals = [await record(`${id}.deal`), await record(`${id}.deal`)];
    const people = [await person(), await person(), await person()];
    const made: { deal: string; person: string; role: string; note: string | null; id: string }[] =
      [];
    for (const [i, [deal, who, role, note]] of (
      [
        [0, 0, "champion", "Signs the cheques"],
        [0, 1, "other", null],
        [1, 1, "champion", null],
        [1, 2, "other", "Met at the expo"],
      ] as const
    ).entries()) {
      const dealId = deals[deal]?.id ?? "";
      const personId = people[who]?.id ?? "";
      const p = (await invoke(
        "record.create",
        {
          object: `${id}.participant`,
          values: { deal: dealId, person: personId, role, ...(note ? { note } : {}) },
        },
        context(member),
      )) as { id: string };
      made.push({ deal: dealId, person: personId, role, note, id: p.id });
      void i;
    }
    // One in the Trash does not move.
    const trashed = (await invoke(
      "record.create",
      {
        object: `${id}.participant`,
        values: { deal: deals[0]?.id, person: people[2]?.id, role: "other" },
      },
      context(member),
    )) as { id: string };
    await invoke("record.delete", { object: `${id}.participant`, id: trashed.id }, context(member));

    const dry = await plan(v2(id));
    expect(dry.issues).toEqual([]);
    expect(dry.changes).toContainEqual({
      kind: "move_parties",
      object: `${id}.deal`,
      from: `${id}.participant`,
      detail: `4 records move from ${id}.participant onto ${id}.deal's parties`,
    });
    expect(await rows("object_type = ?", `${id}.deal`)).toEqual([]);

    await reconcile(v2(id));
    const moved = await rows("object_type = ?", `${id}.deal`);
    expect(
      moved.map((r) => ({
        id: r.id,
        deal: r.record_id,
        person: r.person_id,
        role: r.role,
        note: r.note,
      })),
    ).toEqual(
      expect.arrayContaining(
        made.map((m) => ({
          id: `pty_${m.id.slice(m.id.indexOf("_") + 1)}`,
          deal: m.deal,
          person: m.person,
          role: m.role,
          note: m.note,
        })),
      ),
    );
    expect(moved).toHaveLength(made.length);
    expect(moved.every((r) => r.added_by === member.id)).toBe(true);
    expect((await list(`${id}.deal`, deals[1]?.id ?? "")).items.map((i) => i.roleLabel)).toEqual([
      "champion",
      "other",
    ]);
    // Retired: its records stay hidden with it; a later upgrade moves nothing again.
    const later = await plan(v2(id));
    expect(later.changes.filter((c) => c.kind === "move_parties")).toEqual([]);
  });

  it("stops the plan when a record's role is one the object does not declare", async () => {
    const id = extId("mv");
    await reconcile(v1(id));
    const deal = await record(`${id}.deal`);
    const p = await person();
    await invoke(
      "record.create",
      { object: `${id}.participant`, values: { deal: deal.id, person: p.id, role: "other" } },
      context(member),
    );
    const refused = await plan(v2(id, ["champion"]));
    expect(refused.issues).toContainEqual(
      expect.objectContaining({
        code: "parties_move",
        message: expect.stringMatching(/^1 of .* have a role .* does not declare/),
      }),
    );
  });

  it("moves the Deals pack's participants onto its deals' parties: every deal, person, role and note", async () => {
    // Deals as it is now, and as it was: with its participant object, before parties.
    const now = toManifest(deals);
    const before = structuredClone(now) as ExtensionManifest;
    const current = before.objects.deal;
    if (!current) throw new Error("Deals declares its deal");
    const { parties: _parties, ...deal } = current;
    before.objects = {
      ...before.objects,
      deal,
      participant: {
        label: "Deal participant",
        plural: "Deal participants",
        titleField: "role",
        navigation: "none",
        fields: {
          role: {
            type: "select",
            label: "Role",
            required: true,
            options: (now.objects.deal?.parties?.roles ?? []).map((r) => ({ ...r })),
          },
          deal: { type: "relation", label: "Deal", to: "deals.deal", required: true },
          person: { type: "relation", label: "Person", to: "person", required: true },
          note: { type: "text", label: "Note" },
        },
      },
    };
    await reconcile(before);
    const stamp = new Date().toISOString();
    await env.DB.prepare(
      "INSERT OR IGNORE INTO core_user (id, name, email, email_verified, created_at, updated_at, role, kind) VALUES ('extension:deals', 'Deals', 'deals@extensions.crm.invalid', 0, ?, ?, 'member', 'extension')",
    )
      .bind(stamp, stamp)
      .run();
    await env.DB.prepare(
      "INSERT OR REPLACE INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES ('deals', 'shipped', 'active', ?, 'test', ?, 'extension:deals', ?, ?)",
    )
      .bind(before.version, JSON.stringify(before), stamp, stamp)
      .run();
    const made: { deal: string; person: string; role: string; note: string | null }[] = [];
    for (const [role, note] of [
      ["decisionMaker", "Signs"],
      ["champion", null],
      ["influencer", null],
      ["user", "Uses it daily"],
      ["other", null],
    ] as const) {
      const d = (await invoke(
        "record.create",
        { object: "deals.deal", values: { name: unique("Deal ") } },
        context(member),
      )) as { id: string };
      const p = await person();
      await invoke(
        "record.create",
        {
          object: "deals.participant",
          values: { deal: d.id, person: p.id, role, ...(note ? { note } : {}) },
        },
        context(member),
      );
      made.push({ deal: d.id, person: p.id, role, note });
    }
    const dry = await plan(now);
    expect(dry.issues).toEqual([]);
    expect(dry.changes).toContainEqual(
      expect.objectContaining({
        kind: "move_parties",
        object: "deals.deal",
        from: "deals.participant",
      }),
    );
    expect(dry.changes.find((c) => c.kind === "move_parties")?.detail).toMatch(/^5 records move/);
    await reconcile(now);
    const moved = await rows("object_type = 'deals.deal'");
    expect(
      moved.map((r) => ({ deal: r.record_id, person: r.person_id, role: r.role, note: r.note })),
    ).toEqual(expect.arrayContaining(made));
    expect(moved).toHaveLength(made.length);
    for (const m of made) {
      const [p] = (await list("deals.deal", m.deal)).items;
      expect(p).toMatchObject({ who: { id: m.person }, role: m.role });
    }
  });
});
