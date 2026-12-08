// The first upgrade that gives a host its Workflows (COS-18): runs queued before the host had them,
// plain or deferred over the runs-per-minute rail, are expired at the next minute tick before the
// deferred drain can start any; a run queued after is untouched and runs; search is re-indexed
// once (the published-text index and every embedding); the tick after does nothing.
import { env } from "cloudflare:workers";
import {
  type AutomationDefinition,
  EMBEDDING_BACKFILL_SETTING,
  loadEnabledAutomations,
  memoryRateLimit,
  PUBLISHED_TEXT_SETTING,
  type RunCandidate,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { DEFERRED_REASON, startRuns } from "../src/automations/dispatch.ts";
import {
  NO_WORKFLOWS_REASON,
  WORKFLOWS_CREATED_SETTING,
} from "../src/automations/first-workflows.ts";
import { minuteTick } from "../src/index.ts";
import { createAdmin, db, install } from "./helpers.ts";

const EXT = "firstflows";
const FILES = {
  "index.ts": `import { defineAutomation, defineExtension } from "@composable-os/sdk";
export default defineExtension({
  id: "${EXT}",
  version: "1.0.0",
  contractVersion: 1,
  label: "First Workflows (fixture)",
  objects: { thing: { label: "Thing", plural: "Things", titleField: "name", fields: { name: { type: "text", label: "Name" } } } },
  permissions: { read: [], write: [], operations: [], modules: ["ops"] },
  automations: {
    flow: defineAutomation({
      label: "Flow",
      description: "Does nothing: a run to count.",
      trigger: { type: "manual", object: "${EXT}.thing", label: "Flow" },
      steps: [{ name: "only" }],
      async run(event, step) {
        return step.do("only", () => 1);
      },
    }),
  },
});
`,
};

const MINUTE = 60_000;
const refuseAll = { ...env, AUTOMATION_RATE_LIMIT: memoryRateLimit(0) };
const allowAll = { ...env, AUTOMATION_RATE_LIMIT: memoryRateLimit(100_000) };
let automation: AutomationDefinition;

/** `count` deferred runs (over a rail that refuses everything), started at `at`. */
async function deferred(count: number, tag: string, at: string): Promise<string[]> {
  const candidates: RunCandidate[] = Array.from({ length: count }, (_, i) => ({
    automation,
    idempotencyKey: `${tag}:${i}`,
  }));
  const out = await startRuns(refuseAll, candidates, {
    depth: 0,
    chain: [],
    rootEventId: tag,
    eventId: tag,
    at,
  });
  expect(out.deferred).toBe(count);
  await setStarted(out.deferredRunIds, at);
  return out.deferredRunIds;
}

/** A run left `queued` with no Workflow instance (its createBatch threw, the batch dead-lettered). */
async function stranded(tag: string, at: string): Promise<string> {
  const id = `arn_${tag}`;
  await env.DB.prepare(
    "INSERT INTO core_automation_runs (id, automation_id, extension_id, workflow_id, trigger, status, depth, started_at, updated_at) VALUES (?, ?, ?, ?, ?, 'queued', 1, ?, ?)",
  )
    .bind(
      id,
      automation.id,
      EXT,
      `wf_${tag}`,
      JSON.stringify({ type: "manual", eventId: tag }),
      at,
      at,
    )
    .run();
  return id;
}

async function setStarted(ids: string[], at: string) {
  for (const id of ids) {
    await env.DB.prepare("UPDATE core_automation_runs SET started_at = ? WHERE id = ?")
      .bind(at, id)
      .run();
  }
}

async function runsOf(ids: string[]) {
  const out: { status: string; status_reason: string | null }[] = [];
  for (const id of ids) {
    const row = await env.DB.prepare(
      "SELECT status, status_reason FROM core_automation_runs WHERE id = ?",
    )
      .bind(id)
      .first<{ status: string; status_reason: string | null }>();
    if (row) out.push(row);
  }
  return out;
}

async function setting(key: string) {
  const row = await env.DB.prepare("SELECT value FROM core_settings WHERE key = ?")
    .bind(key)
    .first<{ value: string }>();
  return row?.value;
}

beforeAll(async () => {
  const admin = await createAdmin();
  await install(admin, EXT, FILES);
  const found = (await loadEnabledAutomations(db.query, ["manual"])).find(
    (a) => a.id === `${EXT}.flow`,
  );
  if (!found) throw new Error("fixture automation not installed");
  automation = found;
}, 120_000);

describe("the first upgrade with Workflows (COS-18)", () => {
  it("expires every run queued before, plain and deferred; one queued after runs; once", async () => {
    const now = Date.now();
    const old = new Date(now - 60 * MINUTE).toISOString();
    const created = new Date(now - 10 * MINUTE).toISOString();
    const after = new Date(now - 5 * MINUTE).toISOString();
    const plain = [await stranded("old1", old), await stranded("old2", old)];
    const held = await deferred(3, "olddeferred", old);
    const later = await deferred(1, "newdeferred", after);
    // The deploy wrote this just before it created the host's Workflows.
    await env.DB.prepare(
      "INSERT INTO core_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    )
      .bind(WORKFLOWS_CREATED_SETTING, JSON.stringify(created), created)
      .run();
    await env.DB.prepare(
      "INSERT INTO core_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    )
      .bind(PUBLISHED_TEXT_SETTING, "{}", created)
      .run();

    // The tick's deferred drain comes after the expiry: of the deferred runs only the later starts.
    const tick = await minuteTick(allowAll as typeof env, new Date(now + 2 * MINUTE));
    expect(tick.firstWorkflows).toEqual({ expired: 5 });
    expect(tick.deferredRuns?.started).toBe(1);
    for (const run of await runsOf([...plain, ...held])) {
      expect(run).toEqual({ status: "expired", status_reason: NO_WORKFLOWS_REASON });
    }
    const [newer] = await runsOf(later);
    expect(newer?.status).not.toBe("expired");
    expect(newer?.status_reason).not.toBe(DEFERRED_REASON);

    // One full search re-index: the published-text index made again, every embedding queued.
    expect(await setting(PUBLISHED_TEXT_SETTING)).not.toBe("{}");
    expect(JSON.parse((await setting(EMBEDDING_BACKFILL_SETTING)) ?? "{}")).toMatchObject({
      full: true,
    });
    expect(await setting(WORKFLOWS_CREATED_SETTING)).toBeUndefined();

    // The next tick: nothing more is expired, and the re-index is not started again.
    await env.DB.prepare("UPDATE core_settings SET value = ? WHERE key = ?")
      .bind(JSON.stringify({ after: 99, done: true }), EMBEDDING_BACKFILL_SETTING)
      .run();
    const queuedLater = await stranded("afterupgrade", new Date(now + 3 * MINUTE).toISOString());
    const next = await minuteTick(allowAll as typeof env, new Date(now + 4 * MINUTE));
    expect(next.firstWorkflows).toBeNull();
    expect((await runsOf([queuedLater]))[0]?.status).toBe("queued");
    expect(JSON.parse((await setting(EMBEDDING_BACKFILL_SETTING)) ?? "{}")).toEqual({
      after: 99,
      done: true,
    });
  });
});
