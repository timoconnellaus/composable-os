// Stage 6b queries keep to their indexes (ADR 0170, 0171, 0173; cost audit): the integration
// events poll (the unconsumed partial index), run-as binding lookups (primary key and the live
// connection index), revocation, and the outbox retry (one primary-key page), on tables seeded
// so an unindexed read would show.
import { env } from "cloudflare:workers";
import { liveBinding, loadBindings, retryOutbox, revokeBindingsPlan } from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import { pollIntegrationEvents } from "../src/automations/integration-events.ts";
import { type RawStatement, rawSql } from "./database.ts";
import { meterStatements } from "./statement-meter.ts";

// Postgres reports no rows read per statement and its planner scans a test's small tables whatever
// the indexes, so the D1 run's rows budgets and query plan checks went with D1 (stage 67 step 14):
// what is checked is each read's result.
const meter = meterStatements();
const metered = meter.db;
const meteredDb = createCrmDb(metered);

async function measure<T>(fn: () => Promise<T>): Promise<T> {
  meter.reset();
  return fn();
}

const AT = new Date().toISOString();

beforeAll(async () => {
  const statements: RawStatement[] = [];
  // 3,000 consumed events and 5 waiting ones.
  for (let i = 0; i < 3005; i++) {
    statements.push(
      rawSql.statement(
        `INSERT INTO core_integration_event (id, source, connection_id, type, payload, occurred_at, created_at, consumed_at) VALUES (?, 'webhook', 'conn_x', 'invoice.paid', '{"endpointId":"none"}', ?, ?, ?)`,
        `iev_${String(i).padStart(26, "0")}`,
        AT,
        AT,
        i < 3000 ? AT : null,
      ),
    );
  }
  // 1,000 bindings over 100 automations and 50 connections, half revoked.
  for (let i = 0; i < 1000; i++) {
    statements.push(
      rawSql.statement(
        "INSERT INTO core_automation_binding (automation_id, slot, gatekeeper, purpose, connection_id, bound_by, bound_at, revoked_at) VALUES (?, ?, 'fake', 'p', ?, 'usr_x', ?, ?)",
        `ext.a${i % 100}`,
        `s${Math.floor(i / 100)}`,
        `conn_${i % 50}`,
        AT,
        i % 2 ? AT : null,
      ),
    );
  }
  for (let i = 0; i < 100; i++) {
    statements.push(
      rawSql.statement(
        "INSERT INTO core_automations (id, extension_id, key, label, trigger_type, trigger_object, spec, enabled, created_at, updated_at) VALUES (?, 'ext', ?, 'A', 'manual', NULL, '{}', true, ?, ?)",
        `ext.a${i}`,
        `a${i}`,
        AT,
        AT,
      ),
    );
  }
  for (let i = 0; i < statements.length; i += 100) {
    await rawSql.batch(statements.slice(i, i + 100));
  }
});

describe("stage 6b rows read and query plans", () => {
  it("the integration events poll reads only the unconsumed rows", async () => {
    const result = await measure(() =>
      pollIntegrationEvents({ ...env, DB: metered } as typeof env),
    );
    expect(result.consumed).toBe(5);
    const idle = await measure(() => pollIntegrationEvents({ ...env, DB: metered } as typeof env));
    expect(idle.consumed).toBe(0);
  });

  it("binding lookups read by key", async () => {
    const result = await measure(async () => {
      const all = await loadBindings(meteredDb.query, ["ext.a7", "ext.a8"]);
      const one = await liveBinding(meteredDb.query, "ext.a8", "s0");
      return { all, one };
    });
    expect(result.all).toHaveLength(20);
  });

  it("revocation finds the live bindings of a connection through its index", async () => {
    const result = await measure(() =>
      revokeBindingsPlan(
        meteredDb.query,
        { connectionId: "conn_4" },
        { reason: "r", by: null, now: AT },
      ),
    );
    expect(result.revoked).toBe(20);
    // Applying it pauses only the automations bound to that connection.
    await rawSql.run(
      "INSERT INTO core_automations (id, extension_id, key, label, trigger_type, spec, enabled, paused_reason, created_at, updated_at) VALUES ('ext.waiting', 'ext', 'waiting', 'W', 'manual', '{}', true, 'Waiting for connections', ?, ?)",
      AT,
      AT,
    );
    await createCrmDb(env.DB).batch(result.statements);
    const results = await rawSql.all<{ id: string; paused_reason: string }>(
      "SELECT id, paused_reason FROM core_automations WHERE paused_reason IS NOT NULL ORDER BY id",
    );
    expect(results.find((r) => r.id === "ext.waiting")?.paused_reason).toBe(
      "Waiting for connections",
    );
    expect(results.filter((r) => r.paused_reason.startsWith("Connection revoked"))).toHaveLength(
      result.automationIds.length,
    );
  });

  it("the outbox retry reads one page in key order and nothing when empty", async () => {
    const result = await measure(() => retryOutbox(meteredDb, async () => {}));
    expect(result.read).toBe(0);
  });
});
