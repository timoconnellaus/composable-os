// AC1: the schema reconciler (ADR 0024). Plans are applied directly here; extension.install runs
// the same plans through the runtime (apps/runner/test).
import { env } from "cloudflare:workers";
import { CompiledQuery, sql } from "kysely";
import { beforeAll, describe, expect, it } from "vitest";
import { getObject } from "../src/fields/index.ts";
import {
  type ActingUser,
  applyPlan,
  invoke,
  invokeByName,
  refreshSchemaRegistry,
  titleWithSuffix,
} from "../src/index.ts";
import { displayNameSql } from "../src/records/display-name.ts";
import { orgReader } from "../src/visibility/index.ts";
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
    const search = await env.DB.prepare(
      "SELECT object_type FROM core_search_docs WHERE record_id = ?",
    )
      .bind(record.id)
      .first<{ object_type: string }>();
    expect(search?.object_type).toBe(`${id}.initiative`);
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
    expect(p.ddl).toContain(`CREATE TABLE x_${id}_organisation (id TEXT PRIMARY KEY NOT NULL)`);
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
    const stored = await env.DB.prepare(`SELECT gone FROM x_${id}_organisation WHERE id = ?`)
      .bind(org.id)
      .first<{ gone: string }>();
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
    const audit = await env.DB.prepare(
      "SELECT risk FROM core_audit WHERE operation = 'extension.dropHidden' AND outcome = 'ok' ORDER BY at DESC LIMIT 1",
    ).first<{ risk: string }>();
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
    const row = await env.DB.prepare(`SELECT ${b}__shout AS shout FROM rec_person WHERE id = ?`)
      .bind(person.id)
      .first<{ shout: string }>();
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
    const state = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM core_extension_fields WHERE extension_id = ?",
    )
      .bind(id)
      .first<{ n: number }>();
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

  it("puts its suffix after the name as a word of its own, and remakes a title glued before", async () => {
    // The Equipment pack's faults declare `suffix: "fault"`: a fault on the floor mats is
    // "Floor mats fault", never "Floor matsfault", made on create and by the reconciler alike.
    const id = extId("suffix");
    const item = {
      label: "Item",
      plural: "Items",
      titleField: "name",
      fields: { name: { type: "text" as const, label: "Name", required: true } },
    };
    const fault = {
      label: "Fault",
      plural: "Faults",
      titleField: "title",
      titleDefault: { from: ["item"], suffix: "fault" },
      fields: {
        title: { type: "text" as const, label: "Title" },
        item: { type: "relation" as const, label: "Item", to: `${id}.item` },
      },
    };
    await reconcile(manifest(id, { objects: { item, fault } }));
    const mats = await invoke(
      "record.create",
      { object: `${id}.item`, values: { name: "Floor mats" } },
      context(admin),
    );
    const made = await invoke(
      "record.create",
      { object: `${id}.fault`, values: { item: mats.id } },
      context(admin),
    );
    const titleOf = async (recordId: string) =>
      (await invoke("record.get", { object: `${id}.fault`, id: recordId }, context(admin))).title;
    expect(await titleOf(made.id)).toBe("Floor mats fault");
    // A title the host glued before is made again on the next reconcile; one a person wrote, and
    // one that only starts with the name, are kept.
    const table = `x_${id}_fault`;
    const glued = await invoke(
      "record.create",
      { object: `${id}.fault`, values: { item: mats.id } },
      context(admin),
    );
    const written = await invoke(
      "record.create",
      { object: `${id}.fault`, values: { item: mats.id, title: "Floor mats torn" } },
      context(admin),
    );
    await env.DB.prepare(`UPDATE ${table} SET title = 'Floor matsfault' WHERE id = ?`)
      .bind(glued.id)
      .run();
    await reconcile(manifest(id, { objects: { item, fault } }));
    expect(await titleOf(glued.id)).toBe("Floor mats fault");
    expect(await titleOf(written.id)).toBe("Floor mats torn");
    // A suffix written with its own space reads the same (the leads pack's " lead").
    expect(titleWithSuffix("Ada Lovelace", " lead")).toBe("Ada Lovelace lead");
    expect(titleWithSuffix("Floor mats", "fault")).toBe("Floor mats fault");
    expect(titleWithSuffix("Floor mats", undefined)).toBe("Floor mats");
  });
});
