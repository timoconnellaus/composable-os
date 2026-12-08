// A second client's database (stage 67 step 5, ./second-database.ts): its own tables and rows on
// both runs, a database of its own for a client scope, and empty when asked.
import { catalogue, databaseOf } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invoke, newId } from "../src/index.ts";
import { db, rawSql, secondDatabase } from "./database.ts";
import { context, createUser, unique } from "./helpers.ts";

const other = secondDatabase("other-client");
let admin: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
  await other.ready();
});

describe("secondDatabase", () => {
  it("is one database per name, made ready once", async () => {
    expect(secondDatabase("other-client")).toBe(other);
    expect(other.ready()).toBe(other.ready());
    expect(other.database).toBe(databaseOf(other.db));
    expect(other.database).not.toBe(databaseOf(db));
  });

  it("keeps its rows apart from the run's own database", async () => {
    const key = unique("second");
    const now = new Date().toISOString();
    await other.rawSql.run(
      "INSERT INTO core_settings (key, value, updated_at) VALUES (?, ?, ?)",
      key,
      JSON.stringify("theirs"),
      now,
    );
    expect(await other.rawSql.first("SELECT key FROM core_settings WHERE key = ?", key)).toEqual({
      key,
    });
    expect(await rawSql.first("SELECT key FROM core_settings WHERE key = ?", key)).toBeNull();
  });

  it("runs operations on its own handle", async () => {
    const id = newId("user");
    const now = new Date().toISOString();
    await other.rawSql.run(
      "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at) VALUES (?, 'Other admin', ?, true, ?, ?)",
      id,
      `${unique("other")}@example.com`,
      now,
      now,
    );
    await other.rawSql.run("UPDATE core_user SET role = 'admin' WHERE id = ?", id);
    const theirs: ActingUser = { ...admin, id };
    const name = unique("Other");
    await invoke("person.create", { displayName: name }, context(theirs, { db: other.db }));
    const count = async (raw: typeof rawSql) =>
      Number(
        (
          await raw.first<{ n: number }>(
            "SELECT count(*) AS n FROM core_person WHERE display_name = ?",
            name,
          )
        )?.n,
      );
    expect(await count(other.rawSql)).toBe(1);
    expect(await count(rawSql)).toBe(0);
  });

  it("is left with no tables when asked to be empty", async () => {
    const copy = secondDatabase("draft-copy", { empty: true });
    await copy.ready();
    const tables = (await catalogue(copy.db, ["table"])).filter((t) => t.name.startsWith("core_"));
    expect(tables).toEqual([]);
  });
});
