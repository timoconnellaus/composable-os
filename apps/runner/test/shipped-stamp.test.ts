// A new cos-app isolate's check of the shipped extensions (issue #558): when the last install
// finished and nothing has changed since, `installShipped` is one read of the client's database
// and one check that the workspace holds the recorded commits, with no install (shipped-stamp.ts).
// The real runner, the real workspace (rows in the client's schema, stage 68 step 3) and Worker
// Loader, on a fresh database: a single-client deployment, whose packs are still installed on
// first use. Whether an install ran is read from the workspace's rows: every commit of shipped
// source moves its extension's revision, and the fast path writes none.
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { HOST_ONLY_META } from "@composable-os/db/postgres-transfer";
import { beforeAll, describe, expect, it } from "vitest";
import { SHIPPED_STAMP_KEY } from "../src/extensions/shipped-stamp.ts";
import Runner, { ClientRunner, extensionWorkspace } from "../src/runner.ts";
import { rawSql } from "./database.ts";
import { createAdmin } from "./helpers.ts";

/** This deployment with no Worker Loader: an install's checks fail. */
const withoutLoader = (): Env => {
  const refuse = () => {
    throw new Error("the Worker Loader was called");
  };
  return { ...env, LOADER: { get: refuse, load: refuse } as never };
};

/** The sum of the workspace's revisions: moved by every commit of shipped source. */
const revisions = async () =>
  Number(
    (
      await rawSql.first<{ n: number | string | null }>(
        "SELECT COALESCE(sum(revision), 0) AS n FROM core_extension_source",
      )
    )?.n ?? 0,
  );

/** Whether `run` committed to the workspace (the full install path ran). */
const committed = async (run: () => Promise<unknown>) => {
  const before = await revisions();
  await run().catch(() => {});
  return (await revisions()) > before;
};

const outcomes = (results: { id: string; outcome: string }[]) =>
  Object.fromEntries(results.map((r) => [r.id, r.outcome]));

const stamp = () => rawSql.first("SELECT value FROM core_meta WHERE key = ?", SHIPPED_STAMP_KEY);

beforeAll(async () => {
  await createAdmin();
});

describe("installShipped's record of the last install", () => {
  it("installs a single-client deployment's packs on first use, and records it", async () => {
    const results = await new ClientRunner(env, env).installShipped();
    expect(results.length).toBeGreaterThan(0);
    expect(results.some((r) => r.outcome === "installed")).toBe(true);
    expect(results.some((r) => r.outcome === "failed")).toBe(false);
    expect(await stamp()).not.toBeNull();
  });

  it("answers from one read once they are installed: no workspace commit, no install", async () => {
    const before = outcomes(await new ClientRunner(env, env).installShipped());
    let after: { id: string; outcome: string }[] = [];
    expect(
      await committed(async () => {
        after = await new ClientRunner(withoutLoader(), env).installShipped();
      }),
    ).toBe(false);
    expect(outcomes(after)).toEqual(before);
    expect(Object.values(before)).not.toContain("installed");
  });

  it("installs again when the extensions table changed since (an admin's rollback)", async () => {
    const results = await rawSql.all<{ id: string }>(
      "SELECT id FROM core_extensions WHERE source = 'shipped' ORDER BY id LIMIT 1",
    );
    const id = results[0]?.id as string;
    await rawSql.run("UPDATE core_extensions SET commit_oid = 'rolled-back' WHERE id = ?", id);
    // The record no longer matches: the full path runs, and commits to the workspace.
    expect(await committed(() => new ClientRunner(withoutLoader(), env).installShipped())).toBe(
      true,
    );
    const reinstalled = await new ClientRunner(env, env).installShipped();
    expect(outcomes(reinstalled)[id]).toBe("installed");
    // And recorded again.
    let again: { id: string; outcome: string }[] = [];
    expect(
      await committed(async () => {
        again = await new ClientRunner(withoutLoader(), env).installShipped();
      }),
    ).toBe(false);
    expect(outcomes(again)[id]).toBe("unchanged");
  });

  it("installs again when the list changed (another COS_PACKS)", async () => {
    const other = { ...withoutLoader(), COS_PACKS: "ticketing" };
    expect(await committed(() => new ClientRunner(other, env).installShipped())).toBe(true);
  });

  it("records nothing when an install failed, so the next one tries again", async () => {
    const results = await rawSql.all<{ id: string }>(
      "SELECT id FROM core_extensions WHERE source = 'shipped' ORDER BY id LIMIT 1",
    );
    const id = results[0]?.id as string;
    await rawSql.run("UPDATE core_extensions SET commit_oid = 'rolled-back' WHERE id = ?", id);
    // The pack's own install fails (no Worker Loader to check it with): no record is written.
    const failed = await new ClientRunner(withoutLoader(), env).installShipped();
    expect(outcomes(failed)[id]).toBe("failed");
    expect(await committed(() => new ClientRunner(withoutLoader(), env).installShipped())).toBe(
      true,
    );
    expect(outcomes(await new ClientRunner(env, env).installShipped())[id]).toBe("installed");
  });

  it("installs again where the workspace does not hold the recorded commits (review of #559 M1)", async () => {
    await new ClientRunner(env, env).installShipped();
    expect(await stamp()).not.toBeNull();
    // The workspace is the client's schema now, so a copied database carries its source; a
    // workspace whose shipped record is gone is one that does not hold it.
    await rawSql.run("UPDATE core_extension_source SET shipped_commit = NULL");
    expect(await committed(() => new ClientRunner(env, env).installShipped())).toBe(true);
    // Every shipped pack's code is there at its installed commit.
    const rows = await rawSql.all<{ id: string; commit_oid: string }>(
      "SELECT id, commit_oid FROM core_extensions WHERE source = 'shipped'",
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const files = await extensionWorkspace(env).files(row.id, row.commit_oid);
      expect(Object.keys(files).length, row.id).toBeGreaterThan(0);
    }
  });

  it("keeps an install going after its caller has gone (the runner's own waitUntil)", async () => {
    const ctx = createExecutionContext();
    const kept: Promise<unknown>[] = [];
    const waitUntil = ctx.waitUntil.bind(ctx);
    ctx.waitUntil = (work: Promise<unknown>) => {
      kept.push(work);
      waitUntil(work);
    };
    await new Runner(ctx, env).installShipped();
    expect(kept).toHaveLength(1);
    await waitOnExecutionContext(ctx);
  });

  it("is a record exports leave out and imports delete", () => {
    expect(HOST_ONLY_META).toContain(SHIPPED_STAMP_KEY);
  });
});
