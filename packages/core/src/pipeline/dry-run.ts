// The pipeline's side of a dry run (pipeline.ts, approvals/dry-run.ts): the contexts a handler
// runs in when nothing may be written, the simulated write, and the notice of a pending approval.

import type { Compilable } from "kysely";
import {
  dryRunHosts,
  isDryRunRefusal,
  notRunPlaceholder,
  readOnlyCrm,
  runsInDryRun,
} from "../approvals/dry-run.ts";
import { type DryRunResult, prepareQueuedAction } from "../approvals/queue.ts";
import { LayeredOverlay, type Overlay, simulatedTitle } from "../approvals/simulation.ts";
import { createTestSimulation, type TestSimulation } from "../automations/simulate.ts";
import type { FieldDiff } from "../diff.ts";
import { PendingApprovalError, RunsOnApprovalError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { GateDecision, GateResult } from "../gate.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import {
  type AnyOperation,
  type HandlerContext,
  isAfterCommit,
  type NestedInvocation,
  type RecordChange,
} from "../operation.ts";
import type { Actor } from "../principals.ts";
import { recordAccess } from "../visibility/records.ts";
import type { InvocationContext } from "./context.ts";

/** What a dry run collects (approvals/dry-run.ts). */
export interface DrySink {
  changes: RecordChange[];
  /** A call the handler made would itself wait for review. */
  held: { operation: string } | null;
  /** What the dry run refused to touch (another runtime, a direct write). */
  refused: string[];
  /** Notes for the reviewer, from this dry run and the calls it simulated. */
  notes: string[];
}

/** The reviewer's note for a call that runs, at least in part, only once approved. */
export function runsOnApprovalNote(uses: readonly string[]): string {
  return (
    `Runs on approval: it uses ${[...new Set(uses)].join(", ")}, which a dry run does not ` +
    "touch, so what that part does is not shown here. Nothing has been done yet."
  );
}

/** What a handler would change, with its writes discarded (an agent grant's dry run). */
export async function dryRunChanges(
  op: AnyOperation,
  input: unknown,
  dryCtx: (sink: DrySink) => HandlerContext,
): Promise<RecordChange[]> {
  return (await dryRunHandler(op, input, dryCtx)).changes;
}

/**
 * Dry-runs a handler (ADR 0022): its output and what it would change, with nothing written, sent
 * or run for real (approvals/dry-run.ts). An extension tool that may write is not run at all. A
 * handler that reaches something a dry run cannot simulate is stopped there: the call is queued
 * with no preview and a note that it runs on approval (`refused`).
 */
export async function dryRunHandler(
  op: AnyOperation,
  input: unknown,
  dryCtx: (sink: DrySink) => HandlerContext,
): Promise<DryRunResult> {
  if (!runsInDryRun(op)) return { output: null, changes: [], notRun: true };
  const sink: DrySink = { changes: [], held: null, refused: [], notes: [] };
  let result: unknown;
  try {
    result = await op.handler(input, dryCtx(sink));
  } catch (error) {
    if (isDryRunRefusal(error)) {
      sink.refused.push(
        error instanceof RunsOnApprovalError ? error.uses : "the database (a direct write)",
      );
      return {
        output: null,
        changes: [],
        notes: [...sink.notes, runsOnApprovalNote(sink.refused)],
        refused: [...new Set(sink.refused)],
      };
    }
    // A call the handler makes would itself wait for review: the dry run ends there, and this
    // call is queued with what it would change so far. On approval it runs for real, and that
    // call goes through the gate again (approval.ts: this one then waits for it).
    if (sink.held && error instanceof PendingApprovalError) {
      return {
        output: null,
        changes: sink.changes,
        held: sink.held.operation,
        notes: [
          ...sink.notes,
          `It calls ${sink.held.operation}, which needs its own approval. While it does, ` +
            "approving this is refused and nothing of it is applied: ask for " +
            `${sink.held.operation} on its own, or reject this.`,
        ],
      };
    }
    throw error;
  }
  let output: unknown = null;
  if (!isAfterCommit(result)) {
    const checked = op.output.safeParse(result);
    output = checked.success ? checked.data : null;
  }
  // Refused but caught by the handler: the preview leaves that part out, and says so.
  const notes = sink.refused.length
    ? [...sink.notes, runsOnApprovalNote(sink.refused)]
    : sink.notes;
  return { output, changes: sink.changes, ...(notes.length ? { notes } : {}) };
}

/**
 * The context any simulated call's handler runs with (approvals/dry-run.ts): its database handle
 * and `pipeline.crm` are read-only and every other runtime answers reads only. A test-mode or
 * nested read gets this; a dry-run write gets `dryRunContext`, which builds on it.
 */
export function readOnlyContext(
  handlerCtx: HandlerContext,
  refused: (uses: string) => void,
): HandlerContext {
  const crm = readOnlyCrm(handlerCtx.pipeline.crm);
  const db = crm.query;
  return {
    ...handlerCtx,
    ...dryRunHosts(handlerCtx, refused),
    db,
    records: recordAccess({ db, principal: handlerCtx.principal }),
    pipeline: { ...handlerCtx.pipeline, crm },
    // Nothing gathered for a commit that never happens.
    beforeCommit: undefined,
  };
}

/**
 * The context a handler is dry-run with (approvals/dry-run.ts). On top of `readOnlyContext`: its
 * writes, changes and posts are collected or discarded, and the operations it runs through
 * `pipeline.invoke` are simulated (test mode's path) over their own overlay layered on this dry
 * run's, so a nested call is neither committed nor queued and nothing it would do leaks into the
 * session's overlay. What they would change joins this dry run's preview.
 */
export function dryRunContext(
  handlerCtx: HandlerContext,
  overlay: Overlay,
  sink: DrySink,
  invokeNested: (
    name: string,
    input: unknown,
    nested: NestedInvocation,
    simulate: TestSimulation,
  ) => Promise<unknown>,
  simulate: TestSimulation | undefined,
): HandlerContext {
  const base = readOnlyContext(handlerCtx, (uses) => sink.refused.push(uses));
  const nestedSimulation: TestSimulation = simulate ?? {
    ...createTestSimulation(),
    overlay: new LayeredOverlay(overlay),
    dryRun: true,
    collect: (changes) => sink.changes.push(...changes),
    notes: sink.notes,
  };
  return {
    ...base,
    write: () => {},
    recordChange: (change) => {
      sink.changes.push(change);
    },
    ...(base.recordHostChange
      ? {
          recordHostChange: (change: RecordChange) => {
            sink.changes.push(change);
          },
        }
      : {}),
    postActivity: () => newId("activity"),
    simulation: overlay,
    pipeline: {
      ...base.pipeline,
      invoke: async (name, input, nested) => {
        try {
          return await invokeNested(name, input, nested, nestedSimulation);
        } catch (error) {
          // Only this dry run's own simulation: in test mode a pending call is the run's answer.
          if (!simulate && error instanceof PendingApprovalError) {
            sink.held = { operation: error.pending.operation };
          }
          throw error;
        }
      },
    },
  };
}

/** One line on why the gate decided what it did, for test-mode reports. */
function gateReason(gate: GateResult, op: AnyOperation, actor: Actor, bulkSize: number): string {
  const what = `${op.risk}${bulkSize > 1 ? ` of ${bulkSize} records` : ""}`;
  const floor = gate.floorDecision ? `; the deployment floor says ${gate.floorDecision}` : "";
  return `${gate.preset} policy: ${actor} ${what} → ${gate.policyDecision}${floor}`;
}

/** The title a create or change would give its record, from the overlay or the diff. */
function writeTitle(
  object: string,
  record: { object: string; id: string; record: Record<string, unknown> | null } | undefined,
  diff: FieldDiff,
): string | null {
  if (record?.record) {
    const title = simulatedTitle({ ...record, state: "live", actionId: "", changeSetId: "" });
    if (title) return title;
  }
  const titleField = getObject(object)?.titleField;
  const value =
    (titleField ? diff[titleField]?.after : undefined) ??
    diff.title?.after ??
    diff.name?.after ??
    diff.displayName?.after ??
    diff.subject?.after;
  return typeof value === "string" ? value : null;
}

/**
 * Test mode (ADR 0133): records the gate's decision, dry-runs the handler as the approval queue
 * does, adds the simulated records to the run's overlay and returns the simulated output (or
 * throws PendingApprovalError when the gate would queue it). Nothing is written.
 */
export async function simulateWrite(
  op: AnyOperation,
  rawInput: unknown,
  input: unknown,
  ctx: InvocationContext,
  dryCtx: (overlay: Overlay, sink: DrySink) => HandlerContext,
  info: { now: string; bulkSize: number; decision: GateDecision; reason: GateResult },
): Promise<unknown> {
  const sim = ctx.simulate as TestSimulation;
  const review = info.decision === "review" && !ctx.approval;
  sim.gates.push({
    operation: op.name,
    gate: info.decision,
    bulkSize: info.bulkSize,
    reason: gateReason(info.reason, op, ctx.actor, info.bulkSize),
  });
  const overlay = sim.overlay;
  let dry: DryRunResult | undefined;
  const queued = await prepareQueuedAction({
    op,
    rawInput,
    input,
    db: ctx.db,
    actor: ctx.actor,
    user: ctx.user,
    origin: ctx.origin,
    grantedPermissions: ctx.grantedPermissions,
    reason: ctx.reason,
    bulkSize: info.bulkSize,
    now: info.now,
    expiryDays: ctx.approvalExpiryDays,
    overlay,
    dryRun: async () => {
      dry = await dryRunHandler(op, input, (sink) => dryCtx(overlay, sink));
      if (sim.dryRun) {
        // A call a dry-run handler made: what cannot be simulated stops the outer dry run too,
        // and what it would change joins the outer preview.
        if (dry.notRun) throw new RunsOnApprovalError(`the extension tool ${op.name}`);
        if (dry.refused) throw new RunsOnApprovalError(dry.refused.join(", "));
        sim.collect?.(dry.changes);
        if (dry.notes) sim.notes?.push(...dry.notes);
      }
      return dry;
    },
  });
  overlay.add(queued.actionId, queued.pending.changeSetId, queued.records);
  for (const p of queued.preview) {
    sim.writes.push({
      object: p.object,
      id: p.id,
      action: p.action,
      title: writeTitle(
        p.object,
        queued.records.find((r) => r.object === p.object && r.id === p.id),
        p.diff,
      ),
      operation: op.name,
    });
  }
  if (op.name === "notification.send") {
    const out = (queued.pending.simulated ?? {}) as { userIds?: unknown };
    const userIds = Array.isArray(out.userIds) ? out.userIds.map(String) : [];
    const names = userIds.length
      ? await ctx.db.query
          .selectFrom("core_user")
          .select(["id", "name"])
          .where("id", "in", userIds)
          .execute()
      : [];
    const sent = input as { title?: string; type?: string };
    sim.notifications.push({
      to: userIds,
      toNames: userIds.map((id) => names.find((n) => n.id === id)?.name ?? id),
      type: sent.type ?? (ctx.actor === "automation" ? "automation.message" : "system.message"),
      title: String(sent.title ?? ""),
    });
  }
  if (review) {
    throw new PendingApprovalError({
      ...queued.pending,
      message: `${sim.dryRun ? "Dry run" : "Test mode"}: ${op.name} would wait for approval (${gateReason(info.reason, op, ctx.actor, info.bulkSize)}). Nothing was queued.`,
    });
  }
  // Test mode cannot run this (an extension tool that may write, or a call that reaches another
  // runtime): the report says so, and the step gets a placeholder it can read instead of null.
  const ran = dry as DryRunResult | undefined;
  if (ran?.notRun || ran?.refused) {
    const note = ran.notRun
      ? `${op.name} was not run in test mode: it is an extension tool, and it would run for real.`
      : `${op.name} was not run in test mode: it uses ${ran.refused?.join(", ")}, and it would run for real.`;
    sim.notRun?.push({ operation: op.name, note });
    return notRunPlaceholder(op.name, note);
  }
  return queued.pending.simulated;
}

/**
 * The `approval.pending` notice for a change set a non-human actor just opened (ADR 0130): its
 * user for MCP and the assistant, the admins for automations and extensions. Committed with the
 * pending action; a failure to plan it never blocks the queueing.
 */
export async function pendingApprovalNotice(
  ctx: InvocationContext,
  changeSetId: string,
  now: string,
): Promise<Compilable[]> {
  const toAdmins = ctx.actor === "automation" || ctx.actor === "extension";
  const who =
    ctx.actor === "automation"
      ? `The automation ${ctx.origin.automationId ?? ""}`.trim()
      : ctx.actor === "extension"
        ? `The extension ${ctx.extension?.id ?? ctx.origin.extensionId ?? ""}`.trim()
        : (ctx.origin.clientName ?? "An AI agent");
  try {
    const plan = await notifyStatements(
      ctx.db.query,
      {
        to: toAdmins ? [{ role: "admin" }] : [{ userId: ctx.user.id }],
        type: "approval.pending",
        title: `${who} is waiting for your approval`,
        body: "Review the changes in the Approvals inbox.",
        link: { kind: "approval", changeSetId },
        dedupeKey: `approval:${changeSetId}`,
        source: {
          actor: ctx.actor,
          userId: ctx.user.id,
          ...(ctx.origin.automationId ? { automationId: ctx.origin.automationId } : {}),
          ...(ctx.origin.runId ? { runId: ctx.origin.runId } : {}),
        },
      },
      now,
    );
    return plan.statements;
  } catch (error) {
    console.error("pending approval notice failed", error);
    return [];
  }
}
