// Installing shipped extensions at boot (ADR 0025): one that fails before another it depends on is
// installed gets a second try, and the admins are told only when that fails too.
import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type ExtensionHost,
  installShippedExtensions,
  invokeByName,
} from "../src/index.ts";
import { context, createUser, db } from "./helpers.ts";

let admin: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
});

/** Notices to the admin about `id`. */
async function notices(id: string): Promise<string[]> {
  const { results } = await env.DB.prepare(
    "SELECT title FROM core_notifications WHERE user_id = ? AND title LIKE ?",
  )
    .bind(admin.id, `%${id}%`)
    .all<{ title: string }>();
  return results.map((r) => r.title);
}

/** Notices to the admin about `id` by dedupe key (the title names no id, COS-62). */
async function noticeBodies(id: string): Promise<string[]> {
  const { results } = await env.DB.prepare(
    "SELECT body FROM core_notifications WHERE user_id = ? AND dedupe_key LIKE ?",
  )
    .bind(admin.id, `shipped-install-failed:${id}:%`)
    .all<{ body: string }>();
  return results.map((r) => r.body);
}

describe("shipped extensions at boot", () => {
  it("tells no one of a first try that fails when the second succeeds", async () => {
    const id = "shpretry";
    const now = new Date().toISOString();
    await env.DB.prepare(
      "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', '{}', ?, ?, ?)",
    )
      .bind(id, admin.id, now, now)
      .run();
    let tries = 0;
    const host = {
      shipped: async () => [{ id, optional: false }],
      commitShipped: async () => {
        tries += 1;
        if (tries === 1) throw new Error("waits for the extension it depends on");
        return { commit: "c1", changed: false };
      },
    } as unknown as ExtensionHost;
    expect(await installShippedExtensions({ db, host })).toEqual([{ id, outcome: "unchanged" }]);
    expect(tries).toBe(2);
    expect(await notices(id)).toEqual([]);
  });

  it("tells the admins once when both tries fail", async () => {
    const id = "shpfails";
    const host = {
      shipped: async () => [{ id, optional: false }],
      commitShipped: async () => {
        throw new Error("these records do not fit");
      },
    } as unknown as ExtensionHost;
    expect(await installShippedExtensions({ db, host })).toEqual([
      expect.objectContaining({ id, outcome: "failed" }),
    ]);
    expect(await notices(id)).toEqual([]);
    expect(await noticeBodies(id)).toHaveLength(1);
  });

  it("names the extension by its label, never its id, keeping the dedupe key (COS-62)", async () => {
    const id = "gym-classes-cos62";
    const host = {
      shipped: async () => [{ id, label: "Classes", optional: false }],
      commitShipped: async () => {
        throw new Error("these records do not fit");
      },
    } as unknown as ExtensionHost;
    await installShippedExtensions({ db, host });
    await installShippedExtensions({ db, host });
    const { results } = await env.DB.prepare(
      "SELECT title, body, dedupe_key FROM core_notifications WHERE user_id = ? AND dedupe_key = ?",
    )
      .bind(admin.id, `shipped-install-failed:${id}:unknown`)
      .all<{ title: string; body: string; dedupe_key: string }>();
    expect(results.map((r) => r.title)).toEqual(["The Classes extension could not be upgraded"]);
    expect(results[0]?.title).not.toContain(id);
  });

  it("says 'An extension' when it has no label, and names it in the body (COS-62)", async () => {
    const id = "shpnolabel";
    const host = {
      shipped: async () => [{ id, optional: false }],
      commitShipped: async () => {
        throw new Error("these records do not fit");
      },
    } as unknown as ExtensionHost;
    await installShippedExtensions({ db, host });
    const { results } = await env.DB.prepare(
      "SELECT title, body FROM core_notifications WHERE user_id = ? AND dedupe_key = ?",
    )
      .bind(admin.id, `shipped-install-failed:${id}:unknown`)
      .all<{ title: string; body: string }>();
    expect(results.map((r) => r.title)).toEqual(["An extension could not be upgraded"]);
    const body = results[0]?.body ?? "";
    expect(body.indexOf(id)).toBeGreaterThanOrEqual(0);
    expect(body.indexOf(id)).toBeLessThan(body.indexOf("It keeps running"));
  });

  it("updates a retired pack where it is installed and installs it nowhere else (stage 81 step 4)", async () => {
    const [kept, gone] = ["shpretkept", "shpretgone"];
    const now = new Date().toISOString();
    await env.DB.prepare(
      "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', '{}', ?, ?, ?)",
    )
      .bind(kept, admin.id, now, now)
      .run();
    const asked: string[] = [];
    const host = {
      shipped: async () => [
        { id: kept, retired: true },
        { id: gone, retired: true },
      ],
      commitShipped: async (id: string) => {
        asked.push(id);
        return { commit: "c1", changed: false };
      },
    } as unknown as ExtensionHost;
    expect(await installShippedExtensions({ db, host })).toEqual([
      { id: kept, outcome: "unchanged" },
      { id: gone, outcome: "retired" },
    ]);
    // The one not installed is never committed or installed.
    expect(asked).toEqual([kept]);
  });

  it("never offers an admin a retired pack the client does not have, nor installs it (stage 81 step 4)", async () => {
    const host = {
      shipped: async () => [
        { id: "shpoffered", version: "1.0.0", optional: true },
        { id: "shpretnot", version: "1.0.0", retired: true },
      ],
      listWorkspace: async () => [],
      commitShipped: async () => {
        throw new Error("never committed");
      },
    } as unknown as ExtensionHost;
    // The rows the tests above made by hand carry no real manifest, which the list would refuse.
    await env.DB.prepare("DELETE FROM core_extensions WHERE id LIKE 'shp%'").run();
    const ctx = context(admin, { extensionHost: host });
    const listed = (await invokeByName("extension.list", {}, ctx)) as {
      available: { id: string }[];
    };
    expect(listed.available.map((a) => a.id)).toEqual(["shpoffered"]);
    await expect(
      invokeByName("extension.install", { id: "shpretnot", shipped: true }, ctx),
    ).rejects.toThrow(/shpretnot/);
  });
});
