import { CompiledQuery, sql } from "kysely";
import { beforeAll, describe, expect, it } from "vitest";
import { getObject } from "../src/fields/index.ts";
import {
  type ActingUser,
  applyPlan,
  invoke,
  invokeByName,
  refreshSchemaRegistry,
} from "../src/index.ts";
import { displayNameSql } from "../src/records/display-name.ts";
import { orgReader } from "../src/visibility/index.ts";
import { rawSql } from "./database.ts";
import { columns, exists, extId, manifest, plan, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";

let admin: ActingUser;
beforeAll(async () => {
  admin = await createUser("admin");
});

const projectObject = {
  label: "Project",
  plural: "Projects",
  titleField: "name",
  fields: {
    name: { type: "text" as const, label: "Name", required: true },
    budget: { type: "number" as const, label: "Budget" },
  },
};

describe("reconciler: objects", () => {
  it("adds an object: table, view, registry and records", async () => {
    const id = extId("obj");
    const p = await reconcile(manifest(id, { objects: { project: projectObject } }));
    expect(p.changes).toContainEqual({ kind: "create_object", object: `${id}.project` });
    expect(p.ddl.some((d) => d.startsWith(`CREATE TABLE x_${id}_project`))).toBe(true);
    expect(await columns(`x_${id}_project`)).toEqual(
      expect.arrayContaining(["id", "created_at", "deleted_at", "name", "budget"]),
    );
    expect(await exists(`rec_x_${id}_project`)).toBe(true);

    const created = await invoke(
      "record.create",
      { object: `${id}.project`, values: { name: "Apollo", budget: 100 } },
      context(admin),
    );
    expect(created).toMatchObject({ title: "Apollo", values: { name: "Apollo", budget: 100 } });
    const page = await invoke("record.list", { object: `${id}.project` }, context(admin));
    expect(page.items.map((r) => r.id)).toEqual([created.id]);
  });

  it("never touches core_* tables", async () => {
    const id = extId("core");
    const p = await plan(
      manifest(id, {
        objects: { project: projectObject },
        fields: { organisation: { tier: { type: "text", label: "Tier" } } },
      }),
    );
    for (const ddl of p.ddl) {
      expect(ddl).not.toMatch(/(CREATE|ALTER|DROP) TABLE (IF EXISTS )?core_/);
    }
  });

  it("hides a removed object, keeps its records, and restores it when declared again", async () => {
    const id = extId("hide");
    await reconcile(manifest(id, { objects: { project: projectObject } }));
    const record = await invoke(
      "record.create",
      { object: `${id}.project`, values: { name: "Kept" } },
      context(admin),
    );
    const hidden = await reconcile(manifest(id, {}));
    expect(hidden.changes).toContainEqual(
      expect.objectContaining({ kind: "hide_object", object: `${id}.project` }),
    );
    expect(await exists(`rec_x_${id}_project`)).toBe(false);
    expect(await exists(`x_${id}_project`)).toBe(true);
    await reconcile(manifest(id, { objects: { project: projectObject } }));
    const back = await invoke(
      "record.get",
      { object: `${id}.project`, id: record.id },
      context(admin),
    );
    expect(back.values.name).toBe("Kept");
  });

  it("renames an object with renamedFrom, keeping records, tags and search", async () => {
    const id = extId("ren");
    await reconcile(manifest(id, { objects: { project: projectObject } }));
    const record = await invoke(
      "record.create",
      { object: `${id}.project`, values: { name: unique("Zephyr") } },
      context(admin),
    );
    const p = await reconcile(
      manifest(id, { objects: { initiative: { ...projectObject, renamedFrom: "project" } } }),
    );
    expect(p.changes).toContainEqual(
      expect.objectContaining({ kind: "rename_object", object: `${id}.initiative` }),
    );
    expect(await exists(`x_${id}_project`)).toBe(false);
    const got = await invoke(
      "record.get",
      { object: `${id}.initiative`, id: record.id },
      context(admin),
    );
    expect(got.title).toBe(record.title);
    const search = await rawSql.first<{ object_type: string }>(
      "SELECT object_type FROM core_search_docs WHERE record_id = ?",
      record.id,
    );
    expect(search?.object_type).toBe(`${id}.initiative`);
  });

  it("renames an object and the relation naming it in one change (stage 78 step 3)", async () => {
    // Bookings' coach became its staff member: the object, and the field on a class naming it.
    const id = extId("staff");
    const person = {
      label: "Coach",
      plural: "Coaches",
      titleField: "name",
      fields: { name: { type: "text" as const, label: "Name", required: true } },
    };
    const klass = (field: Record<string, unknown>) => ({
      label: "Class",
      plural: "Classes",
      titleField: "title",
      fields: { title: { type: "text" as const, label: "Title", required: true }, ...field },
    });
    await reconcile(
      manifest(id, {
        objects: {
          coach: person,
          class: klass({ coach: { type: "relation", label: "Coach", to: `${id}.coach` } }),
        },
      }),
    );
    const coach = await invoke(
      "record.create",
      { object: `${id}.coach`, values: { name: unique("Robin") } },
      context(admin),
    );
    const k = await invoke(
      "record.create",
      { object: `${id}.class`, values: { title: "Strength", coach: coach.id } },
      context(admin),
    );
    const p = await reconcile(
      manifest(id, {
        objects: {
          staffmember: { ...person, renamedFrom: "coach" },
          class: klass({
            staffMember: {
              type: "relation",
              label: "Coach",
              to: `${id}.staffmember`,
              renamedFrom: "coach",
            },
          }),
        },
      }),
    );
    expect(p.issues ?? []).toEqual([]);
    expect(p.changes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "rename_object", object: `${id}.staffmember` }),
        expect.objectContaining({ kind: "rename_field", field: "staffMember" }),
      ]),
    );
    const got = await invoke("record.get", { object: `${id}.class`, id: k.id }, context(admin));
    expect(got.values.staffMember).toBe(coach.id);
    const profile = await invoke(
      "record.get",
      { object: `${id}.staffmember`, id: coach.id },
      context(admin),
    );
    expect(profile.title).toBe(coach.title);
  });
});

describe("reconciler: fields on core objects", () => {
  it("adds fields to organisation in a side table joined into rec_organisation", async () => {
    const id = extId("side");
    const p = await reconcile(
      manifest(id, {
        fields: {
          organisation: {
            tier: { type: "select", label: "Tier", options: [{ value: "gold", label: "Gold" }] },
            score: { type: "number", label: "Score" },
          },
        },
      }),
    );
    // The table's id column, in either database's DDL (Postgres's has the id's collation).
    expect(p.ddl).toContain(
      `CREATE TABLE x_${id}_organisation (id text COLLATE "C" PRIMARY KEY NOT NULL)`,
    );
    expect(await columns(`x_${id}_organisation`)).toEqual(["id", "tier", "score"]);
    expect(await columns("rec_organisation")).toEqual(
      expect.arrayContaining(["name", `${id}__tier`, `${id}__score`]),
    );

    const org = await invoke("organisation.create", { name: unique("Side Co") }, context(admin));
    const updated = await invoke(
      "record.update",
      {
        object: "organisation",
        id: org.id,
        values: { [`${id}.tier`]: "gold", [`${id}.score`]: 7 },
      },
      context(admin),
    );
    expect(updated.values).toMatchObject({ [`${id}.tier`]: "gold", [`${id}.score`]: 7 });

    // Filter the core list by the extension field.
    const list = await invoke(
      "organisation.list",
      { filter: { field: `${id}.score`, op: "gte", value: 5 } },
      context(admin),
    );
    expect(list.items.map((o) => o.id)).toEqual([org.id]);

    // Core fields still come from organisation.update.
    await expect(
      invoke(
        "record.update",
        { object: "organisation", id: org.id, values: { name: "x" } },
        context(admin),
      ),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("renames a field with renamedFrom and keeps its data", async () => {
    const id = extId("rf");
    await reconcile(
      manifest(id, { fields: { organisation: { score: { type: "number", label: "Score" } } } }),
    );
    const org = await invoke("organisation.create", { name: unique("Rename Co") }, context(admin));
    await invoke(
      "record.update",
      { object: "organisation", id: org.id, values: { [`${id}.score`]: 42 } },
      context(admin),
    );
    const p = await reconcile(
      manifest(id, {
        fields: {
          organisation: { rating: { type: "number", label: "Rating", renamedFrom: "score" } },
        },
      }),
    );
    expect(p.changes).toContainEqual(
      expect.objectContaining({ kind: "rename_field", field: `${id}.rating`, from: `${id}.score` }),
    );
    expect(p.ddl).toContain(`ALTER TABLE x_${id}_organisation RENAME COLUMN score TO rating`);
    const got = await invoke("record.get", { object: "organisation", id: org.id }, context(admin));
    expect(got.values[`${id}.rating`]).toBe(42);
    expect(got.values).not.toHaveProperty(`${id}.score`);
  });

  it("without renamedFrom, a missing field is hidden (not dropped) and a new one added", async () => {
    const id = extId("norf");
    await reconcile(
      manifest(id, { fields: { organisation: { score: { type: "number", label: "S" } } } }),
    );
    const p = await reconcile(
      manifest(id, { fields: { organisation: { rating: { type: "number", label: "R" } } } }),
    );
    expect(p.changes.map((c) => c.kind).sort()).toEqual(["add_field", "hide_field"]);
    expect(await columns(`x_${id}_organisation`)).toEqual(["id", "score", "rating"]);
  });

  it("hides a removed field, keeps its data 30 days, then drops it only on request", async () => {
    const id = extId("drop");
    await reconcile(
      manifest(id, {
        fields: {
          organisation: {
            keep: { type: "text", label: "Keep" },
            gone: { type: "text", label: "Gone" },
          },
        },
      }),
    );
    const org = await invoke("organisation.create", { name: unique("Drop Co") }, context(admin));
    await invoke(
      "record.update",
      { object: "organisation", id: org.id, values: { [`${id}.gone`]: "precious" } },
      context(admin),
    );
    const hidden = await reconcile(
      manifest(id, { fields: { organisation: { keep: { type: "text", label: "Keep" } } } }),
    );
    expect(hidden.changes).toContainEqual(
      expect.objectContaining({ kind: "hide_field", field: `${id}.gone` }),
    );
    expect(await columns("rec_organisation")).not.toContain(`${id}__gone`);
    const stored = await rawSql.first<{ gone: string }>(
      `SELECT gone FROM x_${id}_organisation WHERE id = ?`,
      org.id,
    );
    expect(stored?.gone).toBe("precious");

    // Too early: nothing is dropped.
    const early = (await invokeByName("extension.dropHidden", { id }, context(admin))) as {
      changes: unknown[];
    };
    expect(early.changes).toEqual([]);
    expect(await columns(`x_${id}_organisation`)).toContain("gone");

    // After 30 days, an explicit destructive call drops it (and is audited).
    const later = new Date(Date.now() + 31 * 86_400_000);
    const dropped = (await invokeByName(
      "extension.dropHidden",
      { id },
      context(admin, { clock: () => later }),
    )) as { changes: { kind: string; field?: string }[] };
    expect(dropped.changes).toEqual([
      { kind: "drop_field", object: "organisation", field: `${id}.gone` },
    ]);
    expect(await columns(`x_${id}_organisation`)).toEqual(["id", "keep"]);
    const audit = await rawSql.first<{ risk: string }>(
      "SELECT risk FROM core_audit WHERE operation = 'extension.dropHidden' AND outcome = 'ok' ORDER BY at DESC LIMIT 1",
    );
    expect(audit?.risk).toBe("destructive");
  });

  it("dropHidden asked for by an MCP client always waits for a person", async () => {
    await expect(
      invokeByName("extension.dropHidden", { id: "whatever" }, context(admin, { actor: "mcp" })),
    ).rejects.toMatchObject({ code: "pending_approval" });
  });
});

describe("reconciler: type changes", () => {
  it("accepts a lossless change (number → currency, text → longText)", async () => {
    const id = extId("ll");
    await reconcile(
      manifest(id, {
        fields: {
          organisation: {
            amount: { type: "number", label: "Amount" },
            notes: { type: "text", label: "Notes" },
          },
        },
      }),
    );
    const p = await reconcile(
      manifest(id, {
        fields: {
          organisation: {
            amount: { type: "currency", label: "Amount", currency: "EUR" },
            notes: { type: "longText", label: "Notes" },
          },
        },
      }),
    );
    expect(p.issues).toEqual([]);
    expect(p.changes).toContainEqual(
      expect.objectContaining({
        kind: "change_type",
        field: `${id}.amount`,
        detail: "number → currency",
      }),
    );
  });

  it("refuses a lossy change with a suggestion", async () => {
    const id = extId("lossy");
    await reconcile(
      manifest(id, { fields: { organisation: { code: { type: "text", label: "Code" } } } }),
    );
    const p = await plan(
      manifest(id, { fields: { organisation: { code: { type: "number", label: "Code" } } } }),
    );
    expect(p.issues).toEqual([
      expect.objectContaining({
        code: "lossy_type_change",
        path: "fields.organisation.code.type",
        suggestion: expect.stringContaining("Add a new number field"),
      }),
    ]);
    await expect(applyPlan((s) => db.batch(s), p)).rejects.toThrow(/issues/);
  });
});

describe("reconciler: views", () => {
  it("regenerates rec_* views with every extension's columns and formulas", async () => {
    const a = extId("va");
    const b = extId("vb");
    await reconcile(
      manifest(a, { fields: { person: { nickname: { type: "text", label: "Nick" } } } }),
    );
    await reconcile(
      manifest(b, {
        fields: {
          person: {
            vip: { type: "boolean", label: "VIP" },
            shout: { type: "formula", label: "Shout", expression: "upper(displayName)" },
          },
        },
      }),
    );
    const cols = await columns("rec_person");
    expect(cols).toEqual(
      expect.arrayContaining(["display_name", `${a}__nickname`, `${b}__vip`, `${b}__shout`]),
    );
    const person = await invoke(
      "person.create",
      { givenName: "Ada", familyName: "Byron" },
      context(admin),
    );
    const row = await rawSql.first<{ shout: string }>(
      `SELECT ${b}__shout AS shout FROM rec_person WHERE id = ?`,
      person.id,
    );
    expect(row?.shout).toBe("ADA BYRON");
    // Stage-1 queries over rec_person still work unchanged.
    const list = await invoke("person.list", { limit: 5 }, context(admin));
    expect(list.items.length).toBeGreaterThan(0);
    // query.sql can read the new columns but never the base views.
    const sqlResult = await invoke(
      "query.sql",
      { sql: `SELECT id, ${b}__shout FROM rec_person WHERE id = ?`, params: [person.id] },
      context(admin),
    );
    expect(sqlResult.rows).toHaveLength(1);
    await expect(
      invoke("query.sql", { sql: "SELECT * FROM core_base_people" }, context(admin)),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("reconciler: atomic apply", () => {
  it("rolls back fully when a statement fails", async () => {
    const id = extId("atom");
    const p = await plan(
      manifest(id, {
        objects: { project: projectObject },
        fields: { organisation: { flag: { type: "boolean", label: "Flag" } } },
      }),
    );
    const viewsBefore = await columns("rec_organisation");
    const failing = {
      ...p,
      statements: [...p.statements, CompiledQuery.raw("SELECT * FROM no_such_table")],
    };
    await expect(applyPlan((s) => db.batch(s), failing)).rejects.toThrow();
    expect(await exists(`x_${id}_project`)).toBe(false);
    expect(await exists(`x_${id}_organisation`)).toBe(false);
    expect(await exists(`rec_x_${id}_project`)).toBe(false);
    expect(await columns("rec_organisation")).toEqual(viewsBefore);
    const state = await rawSql.first<{ n: number }>(
      "SELECT COUNT(*) AS n FROM core_extension_fields WHERE extension_id = ?",
      id,
    );
    expect(state?.n).toBe(0);
    await refreshSchemaRegistry(db.query);
    await expect(
      invoke("record.list", { object: `${id}.project` }, context(admin)),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("reconciler: titleDefault fills untitled records (ADR 0246, amended 2026-11-30)", () => {
  it("names live records left untitled after their relation, and never changes a written title", async () => {
    const id = extId("title");
    const course = {
      label: "Course",
      plural: "Courses",
      titleField: "name",
      fields: { name: { type: "text" as const, label: "Name", required: true } },
    };
    const before = {
      label: "Seat",
      plural: "Seats",
      titleField: "code",
      fields: {
        code: { type: "text" as const, label: "Code" },
        course: { type: "relation" as const, label: "Course", to: `${id}.course` },
        holder: { type: "relation" as const, label: "Holder", to: "person" },
      },
    };
    const after = {
      ...before,
      titleField: "title",
      titleDefault: { from: ["course", "holder"] },
      fields: { title: { type: "text" as const, label: "Name" }, ...before.fields },
    };
    await reconcile(manifest(id, { objects: { course, seat: before } }));
    const handstands = await invoke(
      "record.create",
      { object: `${id}.course`, values: { name: "Handstands" } },
      context(admin),
    );
    const name = unique("Sam");
    const person = (await invokeByName("person.create", { givenName: name }, context(admin))) as {
      id: string;
    };
    const seat = async (values: Record<string, unknown>) =>
      (await invoke("record.create", { object: `${id}.seat`, values }, context(admin))).id;
    const fromCourse = await seat({ code: "X1", course: handstands.id });
    const fromPerson = await seat({ code: "X2", holder: person.id });
    const orphan = await seat({ code: "X3" });
    // The title moves to a new field: named after the course, else the holder.
    await reconcile(manifest(id, { objects: { course, seat: after } }));
    const titleOf = async (recordId: string) =>
      (await invoke("record.get", { object: `${id}.seat`, id: recordId }, context(admin))).title;
    expect(await titleOf(fromCourse)).toBe("Handstands");
    expect(await titleOf(fromPerson)).toBe(name);
    expect(await titleOf(orphan)).toBeNull();
    // Where the host names a record to a person (search, summaries, the digest), one with no
    // title and nothing to be named after reads as its object's label, never "(untitled)".
    await refreshSchemaRegistry(db.query);
    const object = getObject(`${id}.seat`);
    if (!object) throw new Error("no seat object");
    const named = await sql<{ id: string; name: string }>`
      SELECT id, ${displayNameSql(orgReader(db.query), object, object.source)} AS name FROM ${sql.table(object.source)}
    `.execute(db.query);
    expect(Object.fromEntries(named.rows.map((r) => [r.id, r.name]))).toEqual({
      [fromCourse]: "Handstands",
      [fromPerson]: name,
      [orphan]: "Seat",
    });
    // A title someone wrote is kept on the next reconcile.
    await invoke(
      "record.update",
      { object: `${id}.seat`, id: fromCourse, values: { title: "Front row" } },
      context(admin),
    );
    await reconcile(manifest(id, { objects: { course, seat: after } }));
    expect(await titleOf(fromCourse)).toBe("Front row");
  });
});

describe("reconciler: a field the host numbers (ADR 1870)", () => {
  const numbered = (numbering?: { prefix?: string; from?: number }) => ({
    ...projectObject,
    fields: {
      ...projectObject.fields,
      ...(numbering
        ? {
            number: {
              type: "text" as const,
              label: "Number",
              readOnly: true,
              numbered: numbering,
            },
          }
        : {}),
    },
  });
  const make = (id: string, values: Record<string, unknown>) =>
    invoke("record.create", { object: `${id}.project`, values }, context(admin));

  it("gives each new record the next number, and refuses one that is given", async () => {
    const id = extId("num");
    await reconcile(manifest(id, { objects: { project: numbered({ prefix: "P-", from: 70 }) } }));
    const made = [await make(id, { name: "One" }), await make(id, { name: "Two" })];
    expect(made.map((r) => r.values.number)).toEqual(["P-70", "P-71"]);
    await expect(make(id, { name: "Three", number: "P-9" })).rejects.toThrow(/set by the host/);
    const [one] = made;
    await expect(
      invoke(
        "record.update",
        { object: `${id}.project`, id: one?.id as string, values: { number: "P-9" } },
        context(admin),
      ),
    ).rejects.toThrow(/set by the host/);
  });

  it("numbers the records already there when the field is added, then goes on from them", async () => {
    const id = extId("numadd");
    await reconcile(manifest(id, { objects: { project: numbered() } }));
    const before = await Promise.all(["A", "B", "C"].map((name) => make(id, { name })));
    await reconcile(manifest(id, { objects: { project: numbered({ prefix: "P-" }) } }));
    const page = await invoke("record.list", { object: `${id}.project` }, context(admin));
    expect(page.items).toHaveLength(before.length);
    expect(page.items.map((r) => r.values.number).sort()).toEqual(["P-1001", "P-1002", "P-1003"]);
    expect((await make(id, { name: "D" })).values.number).toBe("P-1004");
  });

  it("refuses to change or take away the numbering of a field that is there", async () => {
    const id = extId("numfix");
    await reconcile(manifest(id, { objects: { project: numbered({ prefix: "P-" }) } }));
    const changed = await plan(manifest(id, { objects: { project: numbered({ prefix: "Q-" }) } }));
    expect(changed.issues.map((i) => i.path)).toEqual([expect.stringMatching(/number\.numbered$/)]);
  });

  it("refuses to number a field of another type that is there", async () => {
    const id = extId("numtype");
    const select = {
      type: "select" as const,
      label: "Number",
      options: [{ value: "a", label: "A" }],
    };
    await reconcile(
      manifest(id, {
        objects: {
          project: { ...projectObject, fields: { ...projectObject.fields, number: select } },
        },
      }),
    );
    const changed = await plan(manifest(id, { objects: { project: numbered({ prefix: "P-" }) } }));
    expect(changed.issues.map((i) => i.path)).toEqual([expect.stringMatching(/number\.numbered$/)]);
  });

  it("goes on from the last number when the object or the field is renamed, the old name free", async () => {
    const id = extId("numname");
    await reconcile(manifest(id, { objects: { project: numbered({ prefix: "P-" }) } }));
    await make(id, { name: "One" });
    const { number, ...rest } = numbered({ prefix: "P-" }).fields as Record<string, object>;
    const renamed = {
      ...projectObject,
      renamedFrom: "project",
      fields: { ...rest, code: { ...number, renamedFrom: "number" } },
    };
    await reconcile(
      manifest(id, {
        objects: { job: renamed as never, project: numbered({ prefix: "N-", from: 5 }) },
      }),
    );
    const job = await invoke(
      "record.create",
      { object: `${id}.job`, values: { name: "Two" } },
      context(admin),
    );
    expect(job.values.code).toBe("P-1002");
    expect((await make(id, { name: "New" })).values.number).toBe("N-5");
  });
});
