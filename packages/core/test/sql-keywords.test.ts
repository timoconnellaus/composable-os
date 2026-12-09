import { validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  columnName,
  invoke,
  POSTGRES_RESERVED_COLUMN_WORDS,
  RESERVED_COLUMN_WORDS,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";

/** Whether the database takes `column` bare in every place the platform writes a column name. */
async function takesBare(column: string, n: number): Promise<boolean> {
  const t = `kw_probe_${n}`;
  const steps = [
    `CREATE TABLE ${t} (id TEXT PRIMARY KEY, ${column} TEXT)`,
    `CREATE TABLE ${t}_b (id TEXT PRIMARY KEY)`,
    `ALTER TABLE ${t}_b ADD COLUMN ${column} TEXT`,
    `INSERT INTO ${t} (id, ${column}) VALUES ('a', 'x')`,
    `UPDATE ${t} SET ${column} = 'y' WHERE id = 'a'`,
    `INSERT INTO ${t} (id, ${column}) VALUES ('a', 'z') ON CONFLICT (id) DO UPDATE SET ${column} = excluded.${column}`,
    `CREATE VIEW ${t}_v AS SELECT b.id, b.${column} AS ${column} FROM ${t} b`,
    `CREATE INDEX ${t}_i ON ${t} (${column})`,
  ];
  try {
    // Postgres: every step in one unit (about 490 keywords), rolled back whole when one fails.
    await rawSql.batch(
      [...steps, `SELECT ${column} FROM ${t}_v WHERE ${column} = 'z' ORDER BY ${column}`].map(
        (step) => rawSql.statement(step),
      ),
    );
    return true;
  } catch {
    return false;
  }
}

describe("SQL keywords as field names", () => {
  it("the reserved list is exactly the keywords the database will not take bare, and their columns work", async () => {
    const keywords = (
      await rawSql.all<{ word: string }>("SELECT word FROM pg_get_keywords() ORDER BY word")
    ).map((row) => row.word);
    const refused: string[] = [];
    for (const [n, word] of keywords.entries()) {
      if (!(await takesBare(word, n))) refused.push(word);
    }
    const own = POSTGRES_RESERVED_COLUMN_WORDS;
    expect(refused.sort()).toEqual([...own].sort());
    for (const [n, word] of [...RESERVED_COLUMN_WORDS].entries()) {
      const field = word.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
      expect(columnName(field)).toBe(`${word}_`);
      expect(await takesBare(columnName(field), 1000 + n)).toBe(true);
    }
  }, 120_000);

  describe("record operations on fields named order, group, select and currentDate", () => {
    const ext = extId("kw");
    const object = `${ext}.thing`;
    let admin: ActingUser;

    beforeAll(async () => {
      admin = await createUser("admin");
      const m = manifest(ext, {
        objects: {
          thing: {
            label: "Thing",
            plural: "Things",
            titleField: "name",
            fields: {
              name: { type: "text", label: "Name", required: true },
              order: { type: "text", label: "Order" },
              group: { type: "number", label: "Group" },
              select: {
                type: "select",
                label: "Select",
                options: [
                  { value: "a", label: "A" },
                  { value: "b", label: "B" },
                ],
              },
              currentDate: { type: "date", label: "Current date" },
            },
            indexes: [["order"], ["group"]],
          },
        },
      });
      expect(validateManifest(m).issues).toEqual([]);
      await reconcile(m);
    });

    it("creates, reads, filters, sorts and updates", async () => {
      const created = await invoke(
        "record.create",
        {
          object,
          values: { name: "One", order: "ord_1", group: 2, select: "a", currentDate: "2026-01-02" },
        },
        context(admin),
      );
      await invoke(
        "record.create",
        { object, values: { name: "Two", order: "ord_2", group: 1, select: "b" } },
        context(admin),
      );
      const got = await invoke("record.get", { object, id: created.id }, context(admin));
      expect(got.values).toMatchObject({
        order: "ord_1",
        group: 2,
        select: "a",
        currentDate: "2026-01-02",
      });
      const filtered = (await invoke(
        "record.list",
        {
          object,
          filter: { and: [{ field: "order", op: "eq", value: "ord_1" }] },
          sort: { field: "group", direction: "desc" },
        },
        context(admin),
      )) as { items: { id: string }[] };
      expect(filtered.items.map((i) => i.id)).toEqual([created.id]);
      const sorted = (await invoke(
        "record.list",
        { object, sort: { field: "group", direction: "asc" } },
        context(admin),
      )) as { items: { values: Record<string, unknown> }[] };
      expect(sorted.items.map((i) => i.values.group)).toEqual([1, 2]);
      await invoke(
        "record.update",
        { object, id: created.id, values: { order: "ord_9", select: "b", group: null } },
        context(admin),
      );
      const updated = await invoke("record.get", { object, id: created.id }, context(admin));
      expect(updated.values).toMatchObject({ order: "ord_9", select: "b", group: null });
    });
  });
});
