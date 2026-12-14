// An install of the shipped extensions cut off part way (issue #558): Cloudflare cancels an
// install that outlives its request (waitUntil's 30 s), so a client with many packs may need more
// than one try. Each extension's install commits on its own, so the next try leaves the ones
// already done as they are and installs the rest; no record is written until one finishes.
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { shippedExtensions } from "../src/extensions/shipped-list.ts";
import { SHIPPED_STAMP_KEY } from "../src/extensions/shipped-stamp.ts";
import { ClientRunner } from "../src/runner.ts";
import { rawSql } from "./database.ts";
import { createAdmin } from "./helpers.ts";

/**
 * This deployment, with the workspace's commit of `id` never answering: a cut-off. The workspace is
 * rows of the client's schema (stage 68 step 3); a commit starts with the batch that claims its
 * extension (`core_extension_source`), which here never returns for `id`.
 */
function cutOffAt(id: string): Env {
  const db = env.DB;
  const batch: typeof db.batch = (statements) => {
    const first = statements[0] as { sql?: string; parameters?: readonly unknown[] } | undefined;
    if (first?.sql?.includes("core_extension_source") && first.parameters?.[0] === id) {
      return new Promise(() => {});
    }
    return db.batch(statements);
  };
  return {
    ...env,
    DB: new Proxy(db, { get: (t, p) => (p === "batch" ? batch : Reflect.get(t, p)) }),
  };
}

const installed = async () =>
  (
    await rawSql.all<{
      id: string;
    }>("SELECT id FROM core_extensions WHERE source = 'shipped' ORDER BY id")
  ).map((r) => r.id);

beforeAll(async () => {
  await createAdmin();
});

describe("an install cut off part way", () => {
  it("is finished by the next try, which installs only what is left", async () => {
    const packs = (await shippedExtensions({ COS_PACKS: "*" })).filter((p) => !p.optional);
    expect(packs.length).toBeGreaterThanOrEqual(2);
    const [first, second] = packs.map((p) => p.id) as [string, string];
    // The first try installs the first pack, then never comes back from the second.
    void new ClientRunner(cutOffAt(second), env).installShipped();
    for (let i = 0; i < 200 && !(await installed()).includes(first); i += 1) {
      await new Promise((r) => setTimeout(r, 25));
    }
    expect(await installed()).toEqual([first]);
    expect(
      await rawSql.first("SELECT value FROM core_meta WHERE key = ?", SHIPPED_STAMP_KEY),
    ).toBeNull();
    // The next try: the first is left as it is, the rest installed, and the install recorded.
    const results = Object.fromEntries(
      (await new ClientRunner(env, env).installShipped()).map((r) => [r.id, r.outcome]),
    );
    expect(results[first]).toBe("unchanged");
    for (const id of packs.slice(1).map((p) => p.id)) expect(results[id]).toBe("installed");
    expect(
      await rawSql.first("SELECT value FROM core_meta WHERE key = ?", SHIPPED_STAMP_KEY),
    ).not.toBeNull();
  });
});
