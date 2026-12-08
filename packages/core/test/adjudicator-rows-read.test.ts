// Rows read and statements written by the policy adjudicator (cost audit, ADR 0204) with many
// pending actions and verdicts on file: off costs one settings row and no writes; a judgement, the
// sweep, the agreement view and the inbox's verdicts walk indexes, never whole tables.
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  adjudicatePendingAction,
  coreRegistry,
  invoke,
  type ModelRunner,
  newId,
  PendingApprovalError,
  runAdjudicatorSweep,
} from "../src/index.ts";
import { meterDatabase, type RawStatement, rawSql } from "./database.ts";
import { context, createUser } from "./helpers.ts";

const PENDING = 400;

/** What each path runs, measured on both databases (statements, not rows: ADR 0204's cost audit). */
const STATEMENTS = { off: 1, judgement: 6, sweepOfFive: 27, agreement: 4, inbox: 7 };

/** The handle the adjudicator is given, counting its statements (and D1's rows read). */
const meter = meterDatabase();
const db = meter.db;
/** Statements that wrote since the meter's reset. */
const writes = () =>
  meter.log.filter((s) => /^\s*(insert|update|delete|replace)/i.test(s.sql)).length;
/** D1's rows read since the reset; the budget holds on D1 only, until the switch. */
const rowsReadBelow = (n: number) => {
  if (meter.rowsRead !== null) expect(meter.rowsRead).toBeLessThan(n);
};

const reviewer: ModelRunner = {
  run: async () => ({
    text: JSON.stringify({ verdict: "escalate", confidence: 0.5, reason: "Unsure." }),
    model: "fake",
  }),
};
const deps = { db, models: reviewer, resolveOperation: (n: string) => coreRegistry.get(n) };

let admin: ActingUser;
let member: ActingUser;
let fresh: { actionId: string; changeSetId: string };

async function setMode(mode: "off" | "shadow") {
  await rawSql.run(
    "INSERT INTO core_settings (key, value, updated_at) VALUES ('adjudicator', ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
    JSON.stringify({ mode, threshold: 0.8, enabledAt: null }),
    new Date().toISOString(),
  );
}

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  await invoke("adjudicator.setPolicy", { text: "Escalate everything." }, context(admin));
  const now = new Date().toISOString();
  const old = new Date(Date.now() - 3_600_000).toISOString();
  const expires = new Date(Date.now() + 86_400_000).toISOString();
  const set = newId("changeSet");
  await rawSql.run(
    "INSERT INTO core_change_set (id, user_id, actor, origin, created_at, updated_at) VALUES (?, ?, 'mcp', '{}', ?, ?)",
    set,
    member.id,
    now,
    now,
  );
  // Many pending actions, half of them already judged, plus decided history.
  const statements: RawStatement[] = [];
  for (let i = 0; i < PENDING; i++) {
    const id = newId("pendingAction");
    const status = i % 4 === 0 ? "applied" : "pending";
    statements.push(
      rawSql.statement(
        `INSERT INTO core_pending_action (id, change_set_id, operation, risk, input, reason, actor,
          user_id, origin, preview, simulated, status, created_at, expires_at, review_source, decided_by)
         VALUES (?, ?, 'person.create', 'write', '{}', 'r', 'mcp', ?, '{}', '[]', '{}', ?, ?, ?, 'policy', ?)`,
        id,
        set,
        member.id,
        status,
        old,
        expires,
        status === "applied" ? admin.id : null,
      ),
    );
    if (i % 2 === 0) {
      statements.push(
        rawSql.statement(
          `INSERT INTO core_adjudication (id, action_id, judged_at, mode, verdict, confidence, reason,
            outcome, threshold, audit_id) VALUES (?, ?, ?, 'shadow', 'approve', 0.9, 'r', 'recorded', 0.8, 'aud_x')`,
          newId("adjudication"),
          id,
          i % 8 === 0 ? old : "2026-01-01T00:00:00.000Z",
        ),
      );
    }
  }
  for (let i = 0; i < statements.length; i += 100) {
    await rawSql.batch(statements.slice(i, i + 100));
  }
  // One real queued action.
  await rawSql.run(
    "UPDATE core_settings SET value = ? WHERE key = 'approval_policy'",
    JSON.stringify({ preset: "cautious" }),
  );
  const error = await invoke(
    "person.create",
    { displayName: "Metered" },
    context(member, { actor: "mcp", origin: { surface: "mcp", sessionId: "cap_metered" } }),
  ).catch((e: unknown) => e);
  if (!(error instanceof PendingApprovalError)) throw new Error("expected a pending action");
  fresh = { actionId: error.pending.actionId, changeSetId: error.pending.changeSetId };
}, 120_000);

describe("rows read by the policy adjudicator", () => {
  it("off: one settings row, no writes, no model call", async () => {
    await setMode("off");
    meter.reset();
    expect(await adjudicatePendingAction(deps, fresh.actionId)).toMatchObject({ why: "off" });
    expect(meter.statements).toBe(STATEMENTS.off);
    rowsReadBelow(2);
    expect(writes()).toBe(0);
    meter.reset();
    expect((await runAdjudicatorSweep(deps)).judged).toBe(0);
    expect(meter.statements).toBe(STATEMENTS.off);
    rowsReadBelow(2);
  });

  it("a judgement reads the action, its set and verdict by key", async () => {
    await setMode("shadow");
    meter.reset();
    expect(await adjudicatePendingAction(deps, fresh.actionId)).toMatchObject({
      status: "judged",
    });
    expect(meter.statements).toBeLessThanOrEqual(STATEMENTS.judgement);
    if (meter.rowsRead !== null) expect(meter.rowsRead).toBeGreaterThan(0);
    rowsReadBelow(40);
    // One batch: the verdict and its audit row.
    expect(writes()).toBe(2);
  });

  it("the sweep walks pending actions by index, bounded by its limit", async () => {
    await setMode("shadow");
    meter.reset();
    const out = await runAdjudicatorSweep(deps, { limit: 5 });
    expect(out.judged).toBe(5);
    // Its own reads and five judgements, not one statement per pending action.
    expect(meter.statements).toBeLessThanOrEqual(STATEMENTS.sweepOfFive);
    // The candidate query reads at most the pending rows and their verdict index entries.
    rowsReadBelow(PENDING * 2 + 5 * 40);
  });

  it("the agreement view reads the period's verdicts by index", async () => {
    meter.reset();
    await invoke("adjudicator.agreement", { days: 7 }, { ...context(admin), db });
    expect(meter.statements).toBeLessThanOrEqual(STATEMENTS.agreement);
    // Recent verdicts only (about PENDING / 8 seeded plus the ones judged above), not the table.
    rowsReadBelow((PENDING / 8) * 2 + 100);
  });

  it("the inbox reads verdicts by action id", async () => {
    meter.reset();
    const out = await invoke(
      "approval.get",
      { changeSetId: fresh.changeSetId },
      { ...context(member), db },
    );
    expect(out.actions[0]?.adjudication).not.toBeNull();
    expect(meter.statements).toBeLessThanOrEqual(STATEMENTS.inbox);
    rowsReadBelow(50);
  });
});
