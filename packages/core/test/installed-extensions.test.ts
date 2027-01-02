// A pack's manifest is kept between reads (src/extensions/installed.ts): read again the moment its
// row is written, whoever wrote it, and never what a write that was rolled back said.
import { openUnit } from "@composable-os/db/open-unit";
import { beforeAll, describe, expect, it } from "vitest";
import { installedExtensions } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { createUser, db } from "./helpers.ts";

const NOW = "2027-01-02T00:00:00.000Z";
const said = (label: string) => JSON.stringify({ id: "kept", version: "1.0.0", label });
// The commit, version and times stay as they are: only the row's own version can tell.
const write = "UPDATE core_extensions SET manifest = CAST(? AS json) WHERE id = 'kept'";
const label = async (from = db.query) =>
  (await installedExtensions(from, { id: "kept" }))[0]?.stored.label;

beforeAll(async () => {
  const admin = await createUser("admin");
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES ('kept', 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    said("first"),
    admin.id,
    NOW,
    NOW,
  );
});

describe("an installed extension's manifest", () => {
  it("is the same one until its row is written", async () => {
    const [one] = await installedExtensions(db.query, { id: "kept" });
    const [two] = await installedExtensions(db.query, { id: "kept" });
    expect(two?.stored).toBe(one?.stored);
    expect(Object.isFrozen(one?.stored)).toBe(true);
    await rawSql.run(write, said("second"));
    expect(await label()).toBe("second");
  });

  it("is never one that was rolled back", async () => {
    const before = await label();
    const unit = await openUnit(db, 5_000, (what, error) => {
      throw new Error(what, { cause: error });
    });
    for (const words of ["third", "fourth"]) {
      await unit.db.query
        .updateTable("core_extensions")
        .set({ manifest: said(words) })
        .where("id", "=", "kept")
        .execute();
      expect(await label(unit.db.query)).toBe(words);
    }
    await unit.undo("changed its mind");
    expect(await label()).toBe(before);
  });

  it("is never missing from an answer, however often another one's row is written", async () => {
    const others = Array.from({ length: 13 }, (_, n) => `other${n}`);
    for (const id of others) {
      await rawSql.run(
        "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) SELECT ?, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at FROM core_extensions WHERE id = 'kept'",
        id,
      );
    }
    const everyone = [...others, "kept"].sort();
    const all = async () => (await installedExtensions(db.query, {})).map((one) => one.id).sort();
    expect(await all()).toEqual(everyone);
    let count = 0;
    for (const times of [44, 45, 46, 47, 48, 70]) {
      for (let n = 0; n < times; n++) {
        await rawSql.run("UPDATE core_extensions SET failure_count = ? WHERE id = 'kept'", ++count);
        await installedExtensions(db.query, { id: "kept" });
      }
      // The write that nobody has read yet, and then everyone read at once.
      await rawSql.run("UPDATE core_extensions SET failure_count = ? WHERE id = 'kept'", ++count);
      expect(await all(), `after ${times}`).toEqual(everyone);
    }
    // Read by many at once while it is written.
    const answers = await Promise.all(
      Array.from({ length: 20 }, async (_, n) => {
        if (n % 4 === 0) {
          await rawSql.run("UPDATE core_extensions SET failure_count = ? WHERE id = 'kept'", n);
        }
        return all();
      }),
    );
    for (const answer of answers) expect(answer).toEqual(everyone);
  });

  it("is gone once it is removed", async () => {
    await rawSql.run("DELETE FROM core_extensions WHERE id = 'kept'");
    expect(await installedExtensions(db.query, { id: "kept" })).toEqual([]);
  });
});
