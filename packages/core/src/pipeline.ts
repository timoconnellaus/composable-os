// The invocation pipeline (ADR 0016, ADR 0011, ADR 0017, ADR 0018, ADR 0022):
//
//   audience → validate input → actor + role (+ token scope) check → gate → handler → timeline → audit
//
// The handler's queued writes, the timeline activities and the audit rows commit together in one
// batch (one transaction). Refusals (role, actor, gate) and failures are audited separately.
// A gate `review` dry-runs the handler and queues a pending action instead (approvals/queue.ts);
// reads by an MCP session see its pending actions applied (approvals/simulation.ts).
//
// This file is the staff path, in the order its checks run. Its parts are in pipeline/: context.ts
// (what an adapter supplies), audit.ts (audit rows and read counts), batch.ts (what a write's batch
// carries on either path), dry-run.ts (the dry run and the simulated write) and outside.ts (calls
// by customers, the public and devices).

import { type CrmDb, databaseOf, jsonColumn, type ReviewSource } from "@composable-os/db";
import { checkGrant } from "@composable-os/sdk";
import type { Compilable, CompiledQuery } from "kysely";
import { ADJUDICATOR_PRINCIPAL } from "./adjudicator/review.ts";
import { embeddingQueueStatement, SELF_ENQUEUEING } from "./ai/embedding.ts";
import { matchesPreviewValue } from "./approvals/caps.ts";
import { isDryRunRefusal, notRunPlaceholder, runsInDryRun } from "./approvals/dry-run.ts";
import { prepareQueuedAction } from "./approvals/queue.ts";
import {
  isSimulatedRead,
  loadSessionOverlay,
  type Overlay,
  overlayRead,
} from "./approvals/simulation.ts";
import { isAssignmentConflict } from "./assignment/index.ts";
import { outsideSession } from "./assistant/grants.ts";
import { allowsAudience, fromPackCode, isOpenOutside } from "./audiences.ts";
import { eventOriginOf, isBulkOperation, recordEventMessages } from "./automations/events.ts";
import type { TestSimulation } from "./automations/simulate.ts";
import type { AutomationQueueMessage } from "./automations/types.ts";
import { isBuildOperation } from "./build/tools.ts";
import { checkCarriedClock } from "./carried-clock.ts";
import { inDatabaseScope } from "./client-scope.ts";
import { contentGenerationWrites } from "./content/cache.ts";
import { diffRecords } from "./diff.ts";
import {
  ConflictError,
  ForbiddenError,
  GateDeniedError,
  NeedsOwnApprovalError,
  OperationError,
  PendingApprovalError,
  RunsOnApprovalError,
  toOperationError,
  UnknownOperationError,
  ValidationError,
} from "./errors.ts";
import { refreshSchemaRegistry } from "./extensions/schema.ts";
import { getObject } from "./fields/index.ts";
import { evaluateGate, type GateDecision, type GateResult } from "./gate.ts";
import { findProvisionalIds, newId } from "./ids.ts";
import { tallyStatements } from "./journeys/measures.ts";
import { signalStatements } from "./journeys/signals.ts";
import { liveCallerOf, liveHandle } from "./live/read.ts";
import { errorForLog } from "./log.ts";
import { onlyOwnNeeds } from "./needs/write.ts";
import {
  type AnyOperation,
  type ApplyingApproval,
  afterCommit,
  type ExtensionCaller,
  type HandlerContext,
  isAfterCommit,
  type NestedInvocation,
  type OperationOutput,
  personsTool,
  type RecordChange,
  runAfterCommit,
} from "./operation.ts";
import { holdRoleLooksAfter, type LooksAfterLimit } from "./pack-role-looks-after.ts";
import { holdRoleMine, type MineLimit } from "./pack-role-mine.ts";
import { holdRoleToday, type TodayLimits } from "./pack-role-today.ts";
import { holdRoleWrites, type WritesLimit } from "./pack-role-writes.ts";
import {
  type HeldPackRole,
  loadStaffRights,
  PACK_ROLE_TOOL_READS,
  roleLimitsFor,
  roleLooksAfterFor,
  roleMineFor,
  roleWritesFor,
  type StaffRights,
  staffMayCall,
  staffRightsReach,
} from "./pack-roles.ts";
import {
  auditAlone,
  auditChangeInserts,
  auditInsert,
  countRead,
  defaultSummary,
  isAudited,
  mergeReadAudit,
} from "./pipeline/audit.ts";
import {
  activityStatements,
  announcedTopics,
  isDealTaken,
  isLimitPassed,
  isMovedMeanwhile,
  markedChange,
  operationObject,
  timelineActivity,
} from "./pipeline/batch.ts";
import type {
  AnyInvocationContext,
  AppliedPreview,
  InvocationContext,
} from "./pipeline/context.ts";
import {
  type DrySink,
  dryRunChanges,
  dryRunContext,
  dryRunHandler,
  pendingApprovalNotice,
  readOnlyContext,
  runsOnApprovalNote,
  simulateWrite,
} from "./pipeline/dry-run.ts";
import { invokeOutside, isOutside, READ_AGAIN_TRIES } from "./pipeline/outside.ts";
import { auditedDiff, isPrivateChange, PRIVATE_DIFF } from "./pipeline/private-changes.ts";
import { ACTORS, staffPrincipal } from "./principals.ts";
import { BUILD_OFF_MESSAGE, productHasBuild } from "./product.ts";
import { touchesPersonApproves } from "./records/person-approves.ts";
import { ALWAYS_REVIEWED_PUBLISHERS } from "./records/publish.ts";
import { resolveInputFilter } from "./relative.ts";
import { type MarkedChange, markStatements, type Standing } from "./routine-mail/marks.ts";
import { loadApprovalPolicy } from "./settings.ts";
import { joinsUnit, needsApprovalInUnit, notInUnit } from "./unit-operations.ts";
import { assertWorksThere } from "./user-locations.ts";
import { SYSTEM_USER } from "./users.ts";
import { recordAccess } from "./visibility/records.ts";

export { readCountHour, redactInput } from "./pipeline/audit.ts";
export { operationObject } from "./pipeline/batch.ts";
export type {
  AnyInvocationContext,
  AppliedPreview,
  BatchOutcome,
  CommitEvent,
  DeviceInvocationContext,
  InBatch,
  InvocationContext,
  OutsideInvocationContext,
  QueuedEvent,
} from "./pipeline/context.ts";

/** The installed extension whose principal is `userId`, with its declared permissions. */
async function loadExtensionCaller(db: CrmDb, userId: string): Promise<ExtensionCaller | null> {
  const row = await db.query
    .selectFrom("core_extensions")
    .select(["id", "manifest", "status"])
    .where("user_id", "=", userId)
    .executeTakeFirst();
  if (row?.status !== "active") return null;
  const manifest = jsonColumn<{ permissions: ExtensionCaller["permissions"] }>(row.manifest);
  return { id: row.id, permissions: manifest.permissions };
}

/** What an account with a pack role is told when the role does not allow a call. */
function packRoleRefusal(role: HeldPackRole, op: AnyOperation): ForbiddenError {
  return new ForbiddenError(`The ${role.label} role cannot ${op.name}`, {
    packRole: role.name,
    ...(op.packPermissions ? { permission: op.packPermissions.join(" or ") } : {}),
  });
}

/**
 * When applying an approved action: fails with ConflictError if a record the human approved a
 * change to has changed meanwhile (a previewed field's current value is not its preview `before`).
 */
function assertUnchangedSincePreview(
  approval: Pick<ApplyingApproval, "preview">,
  changes: readonly RecordChange[],
): void {
  for (const change of changes) {
    if (change.action === "create" || !change.before) continue;
    const previewed = approval.preview.find(
      (p) => p.object === change.object && p.id === change.id,
    );
    if (!previewed) continue;
    for (const [field, values] of Object.entries(previewed.diff)) {
      if (!(field in change.before)) continue;
      if (!matchesPreviewValue(change.before[field], values.before)) {
        throw new ConflictError(
          `The ${change.object} ${change.id} changed after this was queued (${field}), so the ` +
            "approved change no longer matches what was reviewed",
          { object: change.object, id: change.id, field },
        );
      }
    }
  }
}

/** Provisional id → real id, matching the action's creates in order. */
function bindProvisional(
  approval: ApplyingApproval,
  changes: RecordChange[],
): Record<string, string> {
  const creates = changes.filter((c) => c.action === "create");
  const used = new Set<RecordChange>();
  const bindings: Record<string, string> = {};
  for (const p of approval.provisional) {
    const match = creates.find((c) => c.object === p.object && !used.has(c));
    if (!match) continue;
    used.add(match);
    bindings[p.id] = match.id;
  }
  return bindings;
}

/**
 * Runs one operation for one caller. Throws typed OperationErrors: ValidationError,
 * ForbiddenError, GateDeniedError, PendingApprovalError (queued for review), NotFoundError,
 * ConflictError.
 */
/** How many times a call is re-run when an assignment rule's round-robin state moved under it. */
const ASSIGNMENT_RETRIES = 5;

class AssignmentRetry extends Error {
  override name = "AssignmentRetry";
}

export function invokeOperation<O extends AnyOperation>(
  op: O,
  rawInput: unknown,
  ctx: AnyInvocationContext,
): Promise<OperationOutput<O>> {
  // In its database's client scope (stage 66 step 5, ADR 0617), when no entry set one: what the
  // operation keeps at module level is that client's. A single client: called as it is.
  return inDatabaseScope(databaseOf(ctx.db), () => invokeInScope(op, rawInput, ctx));
}

async function invokeInScope<O extends AnyOperation>(
  op: O,
  rawInput: unknown,
  ctx: AnyInvocationContext,
): Promise<OperationOutput<O>> {
  // A call for a customer or the public takes its own short path: no role, no queue, no
  // staff capabilities (invokeOutside below). Which path is decided by the context's shape,
  // set by the adapter from the session it verified, never by anything in the input.
  // No unit is opened for a customer or a device (ADR 2601), so none of their calls joins one.
  if (isOutside(ctx) && ctx.db.unit) throw notInUnit(op.name);
  if (isOutside(ctx)) return invokeOutside(op, rawInput, ctx);
  if ((ctx as { principal?: unknown }).principal !== undefined || !ctx.user) {
    throw new OperationError("internal", "An invocation is for staff or for a principal, not both");
  }
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await invokeOnce(op, rawInput, ctx, attempt);
    } catch (error) {
      if (!(error instanceof AssignmentRetry)) throw error;
    }
  }
}

async function invokeOnce<O extends AnyOperation>(
  op: O,
  rawInput: unknown,
  ctx: InvocationContext,
  attempt: number,
): Promise<OperationOutput<O>> {
  if (ctx.carriedAt !== undefined) {
    checkCarriedClock(ctx.carriedAt);
    // The audit row and anything this call posts keep the real time beside the carried one.
    ctx = {
      ...ctx,
      origin: { ...ctx.origin, carried: { at: ctx.carriedAt, realAt: new Date().toISOString() } },
    };
  } else if (ctx.origin.carried) {
    // Only the pipeline marks a call carried: a mark that came with no carried clock is dropped.
    const { carried: _dropped, ...origin } = ctx.origin;
    ctx = { ...ctx, origin };
  }
  const now = ctx.carriedAt ?? (ctx.clock?.() ?? new Date()).toISOString();
  // Audience first (ADR 0402, ADR 0411): a caller the operation is not open to gets the answer
  // an unknown name gets, before the input is looked at, so nothing tells them it exists.
  // The audit log holds any text as its actor since migration 0400: it is checked here instead.
  if (!(ACTORS as readonly string[]).includes(ctx.actor)) {
    throw new OperationError("internal", "Unknown actor");
  }
  if (!allowsAudience(op, staffPrincipal(ctx.user))) throw new UnknownOperationError(op.name);
  // In an open unit (ADR 2601), whoever asks: a handler's own nested calls are held to it too.
  if (ctx.db.unit && !joinsUnit(op.name)) {
    const error = notInUnit(op.name);
    await auditAlone({
      id: newId("audit"),
      op,
      ctx,
      input: rawInput,
      at: now,
      pendingActionId: ctx.approval?.actionId ?? null,
      gate: "deny",
      outcome: "forbidden",
      error,
    });
    throw error;
  }
  // A staff-only tool-only operation (ADR 0621) is reached only from a tool's run,
  // or an automation's where it says so. One open to
  // customers too is tool-only for them alone (ADR 0414): staff call it directly.
  if (op.toolOnly && !isOpenOutside(op) && !fromPackCode(op, ctx)) {
    throw new UnknownOperationError(op.name);
  }
  // Build is the product's to turn off (ADR 1420): then every `build.*` operation is refused here,
  // for every caller, before its input is looked at. Saved views and dashboards (view.*,
  // dashboard.*) are not Build's: a person and the Assistant call them as before.
  if (isBuildOperation(op.name) && !productHasBuild()) {
    throw new ForbiddenError(BUILD_OFF_MESSAGE, { rule: "product_build_off" });
  }
  const parsed = op.input.safeParse(rawInput);
  // A staff account with a pack role (ADR 0436) may call only what the role lists. Read from the
  // account on every call, not from what the adapter resolved (beside the registry's own read,
  // so it adds no round trip), and refused whatever the input: such an account learns nothing
  // about any other operation, not even whether its input was valid.
  // The same statement reads the permissions a human admin granted the account (ADR 0449).
  const [rights] = await Promise.all([
    ctx.user.id === SYSTEM_USER.id
      ? ({ packRole: null, grants: [] } as StaffRights)
      : loadStaffRights(ctx.db.query, ctx.user.id),
    // Extension objects and fields join the field registry (ADR 0023); cheap when unchanged.
    parsed.success ? refreshSchemaRegistry(ctx.db.query) : null,
  ]);
  const { packRole, grants } = rights;
  // The limit to today: the account's pack role's when the role is what allows this call (not a
  // pack permission granted to it, ADR 0600), or one a tool run carries for its caller.
  const roleToday: TodayLimits | undefined = roleLimitsFor(rights, op) ?? ctx.roleToday;
  // The day it holds to: a tool run's, carried from the call that started it; else this call's.
  const roleTodayAt = ctx.roleTodayAt ?? now;
  // The limit to the People the account looks after (ADR 0889), the same way.
  const roleLooksAfter: LooksAfterLimit | undefined =
    roleLooksAfterFor(rights, op, ctx.user.id) ?? ctx.roleLooksAfter;
  // And the reach through the records that name the account (ADR 0755), the same way.
  const roleMine: MineLimit | undefined = roleMineFor(rights, op, ctx.user.id) ?? ctx.roleMine;
  // And what the role makes or changes itself (ADR 1001), the same way.
  const roleWrites: WritesLimit | undefined =
    roleWritesFor(rights, op, ctx.user.id) ?? ctx.roleWrites;
  // What a pack's own tool may ask while it runs for the role, and the account itself may not.
  const toolAsks =
    packRole !== null &&
    ctx.actor === "extension" &&
    Boolean(ctx.extension?.tool) &&
    PACK_ROLE_TOOL_READS.includes(op.name);
  if (packRole && !toolAsks && !staffRightsReach(rights, op)) {
    const error = packRoleRefusal(packRole, op);
    const gate = evaluateGate(
      { actor: ctx.actor, risk: op.risk, bulkSize: 1 },
      await loadApprovalPolicy(ctx.db.query),
      ctx.floor,
    );
    await auditAlone({
      id: newId("audit"),
      op,
      ctx,
      input: rawInput,
      at: now,
      pendingActionId: ctx.approval?.actionId ?? null,
      gate: gate.decision,
      outcome: "forbidden",
      error,
    });
    throw error;
  }
  // A change to how the system is set up (an extension, a schema change) is made in the web admin,
  // never from a device session such as the company's app on a phone (stage 60 decision 8, ADR
  // 0872): neither by approving one (approval.approve's own check) nor by calling it directly.
  if (ctx.origin.staffDevice && (op.risk === "extension" || op.risk === "schema")) {
    const error = new ForbiddenError(`Do ${op.name} on a computer: it changes the setup`, {
      operation: op.name,
      reason: "review_on_computer",
    });
    await auditAlone({
      id: newId("audit"),
      op,
      ctx,
      input: rawInput,
      at: now,
      pendingActionId: ctx.approval?.actionId ?? null,
      gate: "deny",
      outcome: "forbidden",
      error,
    });
    throw error;
  }
  if (!parsed.success) {
    throw new ValidationError(`Invalid input for ${op.name}`, { issues: parsed.error.issues });
  }
  // Relative filter values ({ $relative: "me" }, "startOfMonth", …) resolve per call (ADR 0103).
  const input: unknown = resolveInputFilter(op.name, parsed.data, ctx.user.id, now);
  const audited = isAudited(op, ctx.actor);
  const auditId = newId("audit");
  const pendingActionId = ctx.approval?.actionId ?? null;
  const base = { id: auditId, op, ctx, input, at: now, pendingActionId } as const;

  // Gate first (pure, after one settings read) so refusals record what it would have decided.
  const policy = await loadApprovalPolicy(ctx.db.query);
  const bulkSize = op.bulkSize ? op.bulkSize(input) : 1;
  const gate: GateResult = evaluateGate(
    { actor: ctx.actor, risk: op.risk, bulkSize },
    policy,
    ctx.floor,
  );
  let decision: GateDecision = gate.decision;
  // Bookkeeping (opening a change set, revoking a token) is never queued; deny still applies.
  if (op.bookkeeping && decision === "review") decision = "auto";
  // The host's own system step (ADR 0520): never queued from the system origin; deny applies.
  if (op.hostStep && ctx.origin.surface === "system" && decision === "review") decision = "auto";
  // A person's own tool (`humanOnly` or `personApproves`, with a permission, ADR 0513) writing
  // its extension's records, run because a person called it or approved it (ADR 0699): the call
  // was already a person's act, so the policy does not queue its writes a second time (a batch of
  // codes stopped part way under `cautious`, its write left pending for codes nobody holds). The
  // deploy floor still applies, as does a deny; a tool an AI called runs only once approved.
  if (
    decision === "review" &&
    gate.floorDecision !== "review" &&
    personsOwnRun(ctx) &&
    (writtenByPersonsTool(ctx, input) || (await needsOwnByPersonsTool(ctx, op.name, input)))
  ) {
    decision = "auto";
  }
  // Some changes always wait for a person (extension installs and upgrades, ADR 0041).
  // A person's own fields and settings (a gym's booking rules, ADR 0507): anyone else's write of
  // one waits for a person, as an AI's publish does (ADR 0480).
  // An operation's own rule for when a call waits (a staff discount over the limit, ADR 0691).
  const forced =
    op.alwaysReview === true ||
    (Array.isArray(op.alwaysReview) && op.alwaysReview.includes(ctx.actor)) ||
    (!ctx.approval &&
      ALWAYS_REVIEWED_PUBLISHERS.includes(ctx.actor) &&
      !writtenByPersonsTool(ctx, input) &&
      !(await needsOwnByPersonsTool(ctx, op.name, input)) &&
      (await touchesPersonApproves(ctx.db.query, op.name, input))) ||
    (!ctx.approval &&
      decision === "auto" &&
      op.reviewWhen !== undefined &&
      (await op.reviewWhen(input, ctx.db.query, {
        // A pack's tool a person pressed asks for that person, whose own limit it is (ADR 2440).
        userId: (personsOwnRun(ctx) && ctx.extension?.tool?.calledBy?.account) || ctx.user.id,
        now,
      })));
  if (forced && decision === "auto" && !ctx.approval) decision = "review";
  // The builder (stage 87, ADR 1090): Publish is the review, so a change on the draft (its dry
  // run) and its replay on live by the person publishing are never queued. The deploy floor and a
  // deny still apply, and an AI's live call (no dry run) is judged as usual.
  if (
    decision === "review" &&
    ctx.origin.surface === "build" &&
    gate.floorDecision !== "review" &&
    (ctx.actor === "human" || ctx.simulate)
  ) {
    decision = "auto";
  }
  // Applied by the adjudicator, asked again: what a person approves may have joined the action
  // since it was queued (a family link on a merge, ADR 0540). Then it is a person's to apply.
  if (
    ctx.approval?.approvedBy === ADJUDICATOR_PRINCIPAL &&
    ALWAYS_REVIEWED_PUBLISHERS.includes(ctx.actor) &&
    (await touchesPersonApproves(ctx.db.query, op.name, input))
  ) {
    throw new ConflictError(
      "This now changes something only a person approves, so it waits for a person.",
      { rule: "person_approves" },
    );
  }
  // What routed it to review (ADR 0204): the adjudicator never approves floor or forced reviews.
  let reviewSource: ReviewSource = forced
    ? "always"
    : gate.floorDecision === "review"
      ? "floor"
      : gate.policyDecision === "review"
        ? "policy"
        : "dependency";
  // A write that refers to a record still pending creation can only be queued after it.
  const provisionalRefs = op.risk === "read" ? [] : findProvisionalIds(rawInput);
  // (Test mode reports what the gate decides: its provisional ids stand for real ones.)
  // (The builder's draft names its dry run's provisional ids, carried to live ones at Publish.)
  if (
    decision === "auto" &&
    provisionalRefs.length &&
    !ctx.approval &&
    !ctx.simulate &&
    ctx.origin.surface !== "build"
  ) {
    decision = "review";
  }

  if (op.actors && !op.actors.includes(ctx.actor)) {
    const error = new ForbiddenError(`${op.name} cannot be called by ${ctx.actor} actors`, {
      actor: ctx.actor,
      allowed: op.actors,
    });
    await auditAlone({ ...base, gate: decision, outcome: "forbidden", error });
    throw error;
  }
  let extensionCaller = ctx.extension;
  if (ctx.actor === "extension" || (ctx.actor === "automation" && ctx.extension)) {
    // The runtime passes the caller; an approved pending action re-run by an admin does not, so
    // it is loaded from the extension principal's installed manifest.
    const caller = ctx.extension ?? (await loadExtensionCaller(ctx.db, ctx.user.id));
    if (caller) extensionCaller = caller;
    const grant = caller
      ? checkGrant(caller.id, caller.permissions, {
          operation: op.name,
          risk: op.risk,
          object: operationObject(op, input),
        })
      : { ok: false as const, reason: "Extension calls need the calling extension" };
    if (!grant.ok) {
      const error = new ForbiddenError(grant.reason, {
        extension: caller?.id ?? null,
        operation: op.name,
      });
      await auditAlone({ ...base, gate: decision, outcome: "forbidden", error });
      throw error;
    }
  }
  // A pack role replaces what the account's own role grants (ADR 0436); pack permissions granted
  // to it add up with it (ADR 0600).
  if (!toolAsks && !staffMayCall(ctx.user, rights, op, input)) {
    const error = packRole
      ? packRoleRefusal(packRole, op)
      : op.packRestricted
        ? // A restricted tool (ADR 0625): admins hold it, anyone else by an admin's grant.
          new ForbiddenError(
            `${op.name} needs ${(op.packPermissions ?? []).join(" or ") || "an admin"}, which admins hold and an admin may grant`,
            {
              role: ctx.user.role,
              permission: (op.packPermissions ?? []).join(" or ") || op.permission,
              restricted: true,
            },
          )
        : new ForbiddenError(`Your role (${ctx.user.role}) cannot ${op.name}`, {
            role: ctx.user.role,
            permission: op.permission,
          });
    await auditAlone({ ...base, gate: decision, outcome: "forbidden", error });
    throw error;
  }
  if (ctx.grantedPermissions && !ctx.grantedPermissions.includes(op.permission)) {
    const error = new ForbiddenError(
      `This connection was not granted the scope ${op.name} needs (${op.permission}). ` +
        "Reconnect the app with a wider scope, if your role allows it.",
      { permission: op.permission, granted: ctx.grantedPermissions },
    );
    await auditAlone({ ...base, gate: decision, outcome: "forbidden", error });
    throw error;
  }
  if (decision === "deny") {
    const error = new GateDeniedError(`The approval policy does not allow ${op.name}`, gate);
    await auditAlone({ ...base, gate: "deny", outcome: "denied", error });
    throw error;
  }

  const writes: (Compilable | CompiledQuery)[] = [];
  // Work a handler's helpers asked to do once its writes are all queued (HandlerContext.beforeCommit).
  const beforeCommits: (() => Promise<void>)[] = [];
  const changes: RecordChange[] = [];
  const activities: Compilable[] = [];
  // Applying an approved action, or a call it makes (ADR 0022 amendment, 2026-11-22): every
  // change in the order it was made, this call's own and those its calls committed, for binding
  // the preview's provisional ids, which the dry run assigned in the same order.
  const applyingLog: RecordChange[] = [];
  const applyingFor =
    (ctx.approval || ctx.applying) && !ctx.simulate
      ? {
          preview: ctx.approval?.preview ?? ctx.applying?.preview ?? [],
          report: (made: readonly RecordChange[]) => {
            applyingLog.push(...made);
          },
        }
      : undefined;
  let preChecked = false;
  // A read that returned restricted text asks for its audit row (stage 56, ADR 0830).
  const readAudit: { summary: Record<string, unknown> | null } = { summary: null };
  // Live topics (ADR 1030): what a live read names, and what a tool's run committed elsewhere.
  const relayed: string[] = [];
  if (op.live && ctx.live)
    ctx.live.caller = liveCallerOf(staffPrincipal(ctx.user), ctx.live.session);
  const liveCtx: HandlerContext = {
    operation: op.name,
    actor: ctx.actor,
    user: ctx.user,
    principal: staffPrincipal(ctx.user, ctx),
    records: recordAccess({
      db: ctx.db.query,
      principal: staffPrincipal(ctx.user, ctx),
    }),
    origin: ctx.origin,
    now,
    ...(ctx.carriedAt ? { carriedAt: ctx.carriedAt } : {}),
    auditId,
    db: ctx.db.query,
    floor: ctx.floor ?? {},
    grantedPermissions: ctx.grantedPermissions,
    permissionGrants: packRole ? [] : grants,
    ...(ctx.followerBudget ? { followerBudget: ctx.followerBudget } : {}),
    ...(roleToday ? { roleToday, roleTodayAt } : {}),
    ...(roleLooksAfter ? { roleLooksAfter } : {}),
    ...(roleMine ? { roleMine } : {}),
    ...(roleWrites ? { roleWrites } : {}),
    ...(ctx.markStanding ? { markStanding: ctx.markStanding } : {}),
    ...(ctx.markGiven ? { markGiven: ctx.markGiven } : {}),
    reason: ctx.reason,
    ...(ctx.approval
      ? {
          approval: {
            actionId: ctx.approval.actionId,
            approvedBy: ctx.approval.approvedBy,
            preview: ctx.approval.preview,
          },
        }
      : {}),
    ...(op.risk === "read" && !ctx.simulate
      ? {
          auditRead: (summary: Record<string, unknown>) => {
            readAudit.summary = mergeReadAudit(readAudit.summary, summary);
          },
        }
      : {}),
    write: (...statements) => {
      writes.push(...statements);
    },
    beforeCommit: (fn) => {
      beforeCommits.push(fn);
    },
    recordChange: (change) => {
      changes.push(change);
      applyingLog.push(change);
    },
    postActivity: (activity) => {
      const id = newId("activity");
      activities.push(
        // The system user is not a core_user row (users.ts): its posts have no author (stage 25:
        // an order paid or expired by the host posts on the buyer's timeline).
        ...activityStatements(
          ctx.db,
          { userId: ctx.user.id === SYSTEM_USER.id ? null : ctx.user.id, actor: ctx.actor },
          now,
          id,
          activity,
          ctx.origin.carried?.realAt,
        ),
      );
      return id;
    },
    afterCommit,
    live: liveHandle({ operation: op.name, live: op.live === true, read: ctx.live, relayed }),
    ...(ctx.extensionHost ? { extensionHost: ctx.extensionHost } : {}),
    ...(ctx.integrations ? { integrations: ctx.integrations } : {}),
    ...(ctx.blobs ? { blobs: ctx.blobs } : {}),
    ...(ctx.media ? { media: ctx.media } : {}),
    ...(ctx.upload ? { upload: ctx.upload } : {}),
    ...(op.name.startsWith("photo.") && ctx.photoLinks ? { photoLinks: ctx.photoLinks } : {}),
    ...(extensionCaller ? { extension: extensionCaller } : {}),
    ...(ctx.models ? { models: ctx.models } : {}),
    ...(ctx.judge ? { judge: ctx.judge } : {}),
    ...(ctx.personsWords ? { personsWords: ctx.personsWords } : {}),
    ...(ctx.assistantTurn ? { assistantTurn: ctx.assistantTurn } : {}),
    ...(ctx.widgetCache ? { widgetCache: ctx.widgetCache } : {}),
    ...(ctx.updater ? { updater: ctx.updater } : {}),
    ...(ctx.vectors ? { vectors: ctx.vectors } : {}),
    ...(ctx.aiEnv ? { aiEnv: ctx.aiEnv } : {}),
    ...(ctx.events && !ctx.simulate ? { events: ctx.events } : {}),
    ...(ctx.automationHost ? { automationHost: ctx.automationHost } : {}),
    ...(ctx.buildPreview ? { buildPreview: ctx.buildPreview } : {}),
    ...(ctx.assistantThreads ? { assistantThreads: ctx.assistantThreads } : {}),
    ...(ctx.voice ? { voice: ctx.voice } : {}),
    ...(ctx.agentJobs ? { agentJobs: ctx.agentJobs } : {}),
    ...(ctx.hostMail ? { hostMail: ctx.hostMail } : {}),
    // A staff call is never the desk origin's own: only the secret and the origin go through.
    ...(ctx.desk ? { desk: { secret: ctx.desk.secret, origin: ctx.desk.origin } } : {}),
    ...((ctx.desk?.origin ?? ctx.deskOrigin)
      ? { deskOrigin: (ctx.desk?.origin ?? ctx.deskOrigin) as string }
      : {}),
    ...(ctx.personCodes ? { personCodes: ctx.personCodes } : {}),
    ...(ctx.intake ? { intake: ctx.intake } : {}),
    ...(op.name.startsWith("address.") && ctx.addresses ? { addresses: ctx.addresses } : {}),
    ...(ctx.guesses ? { guesses: ctx.guesses } : {}),
    pipeline: {
      crm: ctx.db,
      resolve: (name) => ctx.resolveOperation?.(name),
      invoke: async (name, nestedInput, nested) => {
        // An approved action is applied whole or not at all: before its first call commits,
        // the same dry run shows whether a call it makes would need its own approval.
        if (ctx.approval && !preChecked) {
          preChecked = true;
          await assertAppliesWhole();
        }
        // A handler may ask for a nested call to be simulated (the builder's dry run of its
        // draft, ADR 1090): it can only make the call do less. A simulated call stays simulated.
        return invokeNested(name, nestedInput, nested, ctx.simulate ?? nested.simulate);
      },
    },
  };
  // A simulated call (test mode, or one a dry-run handler made) reads with the dry run's
  // read-only database and guarded runtimes too (approvals/dry-run.ts); its writes are dry-run
  // with `dryRunCtx`, which builds on this.
  const simRefused: string[] = [];
  const handlerCtx: HandlerContext = ctx.simulate
    ? readOnlyContext(liveCtx, (uses) => simRefused.push(uses))
    : liveCtx;

  /**
   * A simulated read that reached something a simulation does not touch (a gatekeeper, a model):
   * it answers the not-run placeholder, and the test report (or the dry run's notes) say so,
   * rather than failing the automation step or the dry run.
   */
  function notRunRead(error: unknown): unknown {
    const sim = ctx.simulate as TestSimulation;
    const uses = error instanceof RunsOnApprovalError ? error.uses : "the database (a write)";
    const note = `${op.name} was not run in ${sim.dryRun ? "the dry run" : "test mode"}: it uses ${uses}, and it would run for real.`;
    if (sim.dryRun) sim.notes?.push(runsOnApprovalNote([uses]));
    else sim.notRun?.push({ operation: op.name, note });
    return notRunPlaceholder(op.name, note);
  }

  /** A simulated read that caught a refusal itself: answered, and the refusal still noted. */
  function noteCaughtRefusals(): void {
    const sim = ctx.simulate;
    if (!sim || !simRefused.length) return;
    if (sim.dryRun) sim.notes?.push(runsOnApprovalNote(simRefused));
    else {
      sim.notRun?.push({
        operation: op.name,
        note: `Part of ${op.name} was not run in test mode: it uses ${[...new Set(simRefused)].join(", ")}.`,
      });
    }
  }

  /**
   * Runs another operation through the full pipeline for a handler (`pipeline.invoke`). In a dry
   * run (`simulate` given) the nested call is simulated too, never committed or queued.
   */
  function invokeNested(
    name: string,
    nestedInput: unknown,
    nested: NestedInvocation,
    simulate: TestSimulation | undefined = ctx.simulate,
  ): Promise<unknown> {
    const target = ctx.resolveOperation?.(name);
    if (!target) throw new UnknownOperationError(name);
    // A carried clock (ADR 1060) is set by the demo job only, and kept by every call under it.
    if (
      nested.carriedAt !== undefined &&
      nested.carriedAt !== ctx.carriedAt &&
      op.name !== "demo.step"
    ) {
      throw new ForbiddenError("Only the demo job carries a clock", {
        rule: "carried_clock_setter",
      });
    }
    const carriedAt = nested.carriedAt ?? ctx.carriedAt;
    return invokeOperation(target, nestedInput, {
      db: ctx.db,
      ...(ctx.floor ? { floor: ctx.floor } : {}),
      ...(ctx.clock ? { clock: ctx.clock } : {}),
      ...(carriedAt ? { carriedAt } : {}),
      approvalExpiryDays: ctx.approvalExpiryDays,
      resolveOperation: ctx.resolveOperation,
      actor: nested.actor,
      user: nested.user,
      origin: nested.origin,
      grantedPermissions: nested.grantedPermissions,
      approval: nested.approval,
      reason: nested.reason,
      ...(ctx.extensionHost ? { extensionHost: ctx.extensionHost } : {}),
      ...(ctx.integrations ? { integrations: ctx.integrations } : {}),
      ...(ctx.blobs ? { blobs: ctx.blobs } : {}),
      ...(ctx.models ? { models: ctx.models } : {}),
      ...(ctx.judge ? { judge: ctx.judge } : {}),
      ...(ctx.widgetCache ? { widgetCache: ctx.widgetCache } : {}),
      ...(ctx.vectors ? { vectors: ctx.vectors } : {}),
      ...(ctx.aiEnv ? { aiEnv: ctx.aiEnv } : {}),
      ...(ctx.onCommitted ? { onCommitted: ctx.onCommitted } : {}),
      ...(ctx.onQueued ? { onQueued: ctx.onQueued } : {}),
      ...(ctx.embedViaEvents ? { embedViaEvents: true } : {}),
      ...(ctx.events ? { events: ctx.events } : {}),
      ...(ctx.automationHost ? { automationHost: ctx.automationHost } : {}),
      ...(ctx.buildPreview ? { buildPreview: ctx.buildPreview } : {}),
      ...(ctx.assistantThreads ? { assistantThreads: ctx.assistantThreads } : {}),
      ...(ctx.voice ? { voice: ctx.voice } : {}),
      ...(ctx.agentJobs ? { agentJobs: ctx.agentJobs } : {}),
      ...(ctx.personCodes ? { personCodes: ctx.personCodes } : {}),
      // Where a hand-over page is (ADR 0753), for a pack's tool starting one: the address only.
      ...((ctx.desk?.origin ?? ctx.deskOrigin)
        ? { deskOrigin: (ctx.desk?.origin ?? ctx.deskOrigin) as string }
        : {}),
      // An approved update or rollback is applied through here (approval.approve).
      ...(ctx.updater ? { updater: ctx.updater } : {}),
      // A call an approved action makes: checked against the reviewed preview, and its changes
      // reported back for binding provisional ids.
      ...(applyingFor && !simulate ? { applying: applyingFor } : {}),
      ...(simulate ? { simulate } : {}),
    });
  }

  /** The handler's context for a dry run (approvals/dry-run.ts): nothing it does is real. */
  const dryRunCtx = (overlay: Overlay, sink: DrySink): HandlerContext =>
    dryRunContext(handlerCtx, overlay, sink, invokeNested, ctx.simulate);

  /**
   * Applying an approved action whose handler makes calls (ADR 0022 amendment, 2026-11-22): the
   * dry run is run again, now, before any of its calls commits. If one would need its own
   * approval, nothing of the action is applied: it waits (approval.ts), rather than applying the
   * calls before that one and stopping there.
   */
  async function assertAppliesWhole(): Promise<void> {
    if (!runsInDryRun(op)) return;
    const overlay = await loadSessionOverlay(ctx.db.query, ctx.origin.sessionId, now);
    let held: string | undefined;
    try {
      held = (await dryRunHandler(op, input, (sink) => dryRunCtx(overlay, sink))).held;
    } catch {
      // The check could not tell (a dry run that fails): the real run decides, as before.
      return;
    }
    if (held) throw new NeedsOwnApprovalError(op.name, held);
  }

  const fail = async (error: unknown, gateDecision: GateDecision = "auto"): Promise<never> => {
    const typed = toOperationError(error);
    if (audited) await auditAlone({ ...base, gate: gateDecision, outcome: "error", error: typed });
    throw typed;
  };

  // A pack role limited to the People its holder looks after (ADR 0889): a record of someone
  // else's is not found and an operation it cannot check is refused, before anything runs (queued,
  // simulated or overlaid included); a list holds it in its own query (record.list).
  try {
    await holdRoleLooksAfter(ctx.db.query, roleLooksAfter, op.name, input);
    // And the reach through the records that name the account (ADR 0755), the same way.
    await holdRoleMine(ctx.db.query, roleMine, op.name, input, Date.parse(now), ctx.extension);
    // And what it makes or changes itself (ADR 1001).
    await holdRoleWrites(ctx.db.query, roleWrites, op.name, input);
  } catch (error) {
    return fail(error, decision);
  }

  // An agent's grant (ADR 0344). It can only tighten: `auto` stays what the gate said. The handler
  // is dry-run first, because whether a write fills a field or changes a value decides where it
  // goes; a write that changes nothing has nothing to route.
  const guard = ctx.approval || ctx.simulate ? undefined : ctx.grantGuard;
  let origin = ctx.origin;
  let guardRouted = false;
  if (guard && (op.risk === "read" || op.bookkeeping)) {
    // Neither can wait for review: bookkeeping is never queued, so it needs the grant as a read does.
    if (!guard.allowsRead(op)) {
      const error = new ForbiddenError(
        `${op.name} is not part of this agent's grant. Carry on without it, or say what you need in your report.`,
        { operation: op.name },
      );
      await auditAlone({ ...base, gate: decision, outcome: "forbidden", error });
      throw error;
    }
  } else if (guard) {
    let planned: RecordChange[] = [];
    if (op.risk !== "outbound" && !op.name.startsWith("x.") && guard.needsChanges(op)) {
      try {
        const overlay = await loadSessionOverlay(ctx.db.query, ctx.origin.sessionId, now);
        planned = await dryRunChanges(op, input, (sink) => dryRunCtx(overlay, sink));
      } catch (error) {
        return fail(error, decision);
      }
    }
    const route = await guard.route(op, planned, now, ctx.db.query);
    if (route === "auto") {
      guardRouted = true;
    } else {
      // A person looks at it: never the adjudicator.
      decision = "review";
      reviewSource = "always";
      if (route === "outside") {
        origin = { ...ctx.origin, sessionId: outsideSession(guard.jobId, newId("changeSet")) };
      }
    }
  }

  // An operation whose input is never stored (ADR 0923) is never queued: where it would wait for
  // approval, it is refused, saying why, and its input is kept nowhere (a pending action would
  // hold it whole). The audit row takes the operation's redactions.
  // Nor is a write of a private record a coach may make (`teamWrites`, ADR 2320): whoever approves
  // would read what only its customer and their coach may.
  const forNobodyElse =
    op.risk !== "read" &&
    getObject(operationObject(op, input) ?? "")?.customer?.teamWrites === true;
  if ((op.neverQueued || forNobodyElse) && decision === "review" && !ctx.approval) {
    const error = new GateDeniedError(
      `${op.name} would have to wait for approval here, and it cannot: a waiting call keeps its ` +
        "input, and this one's input is never kept. Ask an admin to let a " +
        "person run it without approval, or run it as a person whose calls do not wait.",
      { rule: "never_queued", operation: op.name, source: reviewSource },
    );
    await auditAlone({ ...base, gate: "review", outcome: "denied", error });
    throw error;
  }

  if (ctx.simulate && op.risk !== "read") {
    return simulateWrite(op, rawInput, input, ctx, dryRunCtx, {
      now,
      bulkSize,
      decision,
      reason: gate,
    }) as Promise<OperationOutput<O>>;
  }

  // A call the host makes as the system user from the system origin is never queued (COS-51, ADR
  // 0520 amendment of 2026-12-08): nobody could apply it (approving re-runs it as its user, and the
  // system user is no one's), so it would sit unseen. Host steps and bookkeeping never get here;
  // any other such call the gate would queue is refused, saying why, audited and logged.
  if (
    decision === "review" &&
    !ctx.approval &&
    ctx.origin.surface === "system" &&
    ctx.user.id === SYSTEM_USER.id
  ) {
    const error = new GateDeniedError(
      `${op.name} was refused: a system step cannot wait for review, because nobody could ` +
        "approve it. Make it a host step if it carries out what a person or a declaration " +
        "already set, or change the approval floor or policy that sends it to review.",
      { rule: "system_review", operation: op.name, source: reviewSource },
    );
    await auditAlone({ ...base, gate: "review", outcome: "denied", error });
    console.error(`system step refused: ${op.name} would wait for review`, {
      operation: op.name,
      source: reviewSource,
      origin: ctx.origin,
    });
    throw error;
  }

  // A unit is kept or undone whole, so no part of it can wait for a person (ADR 2601).
  if (decision === "review" && !ctx.approval && ctx.db.unit) {
    const error = needsApprovalInUnit(op.name, reviewSource);
    await auditAlone({ ...base, gate: "review", outcome: "denied", error });
    throw error;
  }

  if (decision === "review" && !ctx.approval) {
    let queued: Awaited<ReturnType<typeof prepareQueuedAction>>;
    let notices: Compilable[] = [];
    try {
      const overlay = await loadSessionOverlay(ctx.db.query, origin.sessionId, now);
      queued = await prepareQueuedAction({
        op,
        rawInput,
        input,
        db: ctx.db,
        actor: ctx.actor,
        user: ctx.user,
        origin,
        grantedPermissions: ctx.grantedPermissions,
        reason: ctx.reason,
        bulkSize,
        now,
        expiryDays: ctx.approvalExpiryDays,
        overlay,
        reviewSource,
        dryRun: () => dryRunHandler(op, input, (sink) => dryRunCtx(overlay, sink)),
      });
      if (queued.changeSetCreated && ctx.actor !== "human") {
        notices = await pendingApprovalNotice(ctx, queued.pending.changeSetId, now);
      }
    } catch (error) {
      return fail(error, "review");
    }
    try {
      await ctx.db.batch([
        ...queued.statements,
        ...notices,
        ...(op.risk !== "read" && ctx.inBatch
          ? ctx.inBatch({ kind: "queued", pending: queued.pending })
          : []),
        auditInsert(ctx.db, {
          ...base,
          pendingActionId: queued.actionId,
          gate: "review",
          outcome: "review",
          result: { pendingActionId: queued.actionId, changeSetId: queued.pending.changeSetId },
        }),
      ]);
    } catch (error) {
      return fail(error, "review");
    }
    if (ctx.onQueued) {
      try {
        ctx.onQueued(
          {
            actionId: queued.actionId,
            changeSetId: queued.pending.changeSetId,
            operation: op.name,
            reviewSource,
          },
          ctx,
        );
      } catch (error) {
        console.error("post-queue hook failed", op.name, errorForLog(error));
      }
    }
    throw new PendingApprovalError(queued.pending);
  }

  // Reads by an MCP session see its pending actions applied (ADR 0022); reads in test mode see
  // the run's simulated writes (ADR 0133).
  if (op.risk === "read" && (ctx.origin.sessionId || ctx.simulate) && isSimulatedRead(op.name)) {
    const overlay =
      ctx.simulate?.overlay ?? (await loadSessionOverlay(ctx.db.query, ctx.origin.sessionId, now));
    if (!overlay.empty) {
      let output: unknown;
      try {
        output = await overlayRead(op.name, input as Record<string, unknown>, overlay, async () => {
          const checked = op.output.safeParse(await op.handler(input, handlerCtx));
          if (!checked.success) {
            throw new OperationError("invalid_output", `${op.name} returned an invalid result`, {
              issues: checked.error.issues,
            });
          }
          return checked.data;
        });
      } catch (error) {
        if (ctx.simulate && isDryRunRefusal(error)) return notRunRead(error) as OperationOutput<O>;
        return fail(error);
      }
      noteCaughtRefusals();
      if (audited && !ctx.simulate) await countRead(op, ctx, now, true);
      return output as OperationOutput<O>;
    }
  }

  let result: unknown;
  try {
    // A pack role limited to today reaches only today's records of its objects (ADR 0553):
    // held before the operation runs, a list's in its own query.
    const limited = roleToday
      ? await holdRoleToday(ctx.db.query, roleToday, op.name, input, Date.parse(roleTodayAt))
      : input;
    result = await op.handler(limited as typeof input, handlerCtx);
    // What the handler's helpers gathered over the whole call (one notice per person, not one per
    // record a bulk write touched), queued last, in this same batch.
    for (let i = 0; i < beforeCommits.length; i++)
      await (beforeCommits[i] as () => Promise<void>)();
    // Nothing at a location its account doesn't work at (stage 186, ADR 2461).
    if (op.risk !== "read" && changes.length) await assertWorksThere(handlerCtx, changes);
  } catch (error) {
    if (ctx.simulate && op.risk === "read" && isDryRunRefusal(error)) {
      return notRunRead(error) as OperationOutput<O>;
    }
    return fail(error, decision);
  }
  if (op.risk === "read") noteCaughtRefusals();

  if (op.risk === "read" && (writes.length || changes.length || activities.length)) {
    return fail(new OperationError("internal", `${op.name} is a read but queued writes`));
  }

  let bindings: Record<string, string> = {};
  if (ctx.approval || ctx.applying) {
    // Its own changes against what the reviewer saw (a call it made checks its own, before it
    // commits). An approved action binds its provisional ids to every create in the order the
    // dry run made them: its own and those its calls made.
    try {
      assertUnchangedSincePreview(ctx.approval ?? (ctx.applying as AppliedPreview), changes);
    } catch (error) {
      return fail(error, decision);
    }
    if (ctx.approval) bindings = bindProvisional(ctx.approval, applyingLog);
  }

  const deferred = isAfterCommit(result) ? result : null;
  let output: unknown;
  if (!deferred) {
    const checked = op.output.safeParse(result);
    if (!checked.success) {
      return fail(
        new OperationError("invalid_output", `${op.name} returned an invalid result`, {
          issues: checked.error.issues,
        }),
      );
    }
    output = checked.data;
  }

  const statements: (Compilable | CompiledQuery)[] = [...writes];
  const changeRows: { o: string; r: string; a: string; d: string }[] = [];
  const marked: MarkedChange[] = [];
  // A private record's change is audited without what it says, and nothing else hears of it
  // (ADR 2030): one a coach made for somebody they look after (ADR 2320), or their answer to one
  // sent to them (ADR 2360).
  const open = changes.filter((change) => !isPrivateChange(change));
  for (const change of changes) {
    if (!open.includes(change)) {
      const d = JSON.stringify(PRIVATE_DIFF);
      changeRows.push({ o: change.object, r: change.id, a: change.action, d });
      continue;
    }
    const diff = change.diff ?? diffRecords(change.before, change.after);
    const assigned = change.assignment ? diff[change.assignment.field] : undefined;
    if (assigned && change.assignment) assigned.assignedBy = change.assignment.rule;
    const timeline = timelineActivity(op.name, change, diff);
    if (timeline) handlerCtx.postActivity(timeline);
    const d = JSON.stringify(auditedDiff(change.object, diff));
    changeRows.push({ o: change.object, r: change.id, a: change.action, d });
    marked.push(markedChange(change, diff));
  }
  // Who stands behind each value written (ADR 0590), in this batch: what routine mail reads.
  if (op.risk !== "read" && marked.length && !ctx.simulate) {
    // A bulk-write operation is bulk whatever its size: an import's last chunk of one record.
    const bulk = isBulkOperation(op.name, bulkSize) || op.risk === "bulk-write";
    statements.push(
      ...(await markStatements(
        ctx.db.query,
        marked,
        staffStanding(ctx),
        ctx.user.id,
        now,
        ctx.markGiven,
      )),
      // And the journey signals the write made (stage 53, ADR 0802), standing as its marks do.
      ...signalStatements({ db: ctx.db.query }, open, {
        standing: staffStanding(ctx),
        bulk,
        now,
      }),
      // And the tallies of its counted signals (stage 82, ADR 1020).
      ...(await tallyStatements(ctx.db.query, open, { bulk, now })),
    );
  }
  statements.push(...activities);
  // Records whose text changed must be re-embedded exactly once (ADR 0154 amendment): where the
  // stage 5 events consumer embeds (`embedViaEvents`), it does so from the record events this call
  // emits and no queue row is written; otherwise (no embed role, local dev, tests, scripts) they
  // are queued in this batch for the post-commit drain and the cron.
  // Operations that queue their own embeddings (erase, sync) decide exactly what to queue.
  const embedding =
    op.risk === "read" ||
    SELF_ENQUEUEING.has(op.name) ||
    (ctx.events && ctx.embedViaEvents && !ctx.simulate)
      ? null
      : embeddingQueueStatement(ctx.db.query, open, now);
  if (embedding) statements.push(embedding);
  // What the public reads of content moved on (stage 28, ADR 0442): a cached public read is
  // keyed by its object's generation, bumped here in the change's own batch.
  if (op.risk !== "read") statements.push(...contentGenerationWrites(open, now));

  const summary = readAudit.summary
    ? readAudit.summary
    : op.auditSummary && !deferred
      ? op.auditSummary(output, input)
      : defaultSummary(output, changes);
  // What was read stays read when an open unit is undone (ADR 2601), so its row does not go with it.
  const auditRows = (...rows: (Compilable | CompiledQuery)[]) => {
    if (op.risk === "read" && ctx.db.unit) ctx.db.unit.apart(rows);
    else statements.push(...rows);
  };
  if (readAudit.summary) {
    // A read of restricted text: its own row, a person's included, naming ids only.
    auditRows(
      auditInsert(ctx.db, { ...base, gate: decision, outcome: "ok", result: readAudit.summary }),
    );
  } else if (audited && op.risk === "read" && !op.auditReads) {
    // A successful non-human read: counted, not audited row by row (ADR 0090).
    if (!ctx.simulate) await countRead(op, ctx, now, false);
  } else if (audited) {
    auditRows(
      auditInsert(ctx.db, { ...base, gate: decision, outcome: "ok", result: summary ?? null }),
      ...auditChangeInserts(ctx.db, auditId, now, changeRows),
    );
  }
  if (ctx.approval) {
    // Applied: the pending action and its audit row commit with the change itself.
    statements.push(
      ctx.db.query
        .updateTable("core_pending_action")
        .set({
          status: "applied",
          status_reason: null,
          applied_audit_id: audited ? auditId : null,
          bindings: JSON.stringify(bindings),
          result: JSON.stringify(summary ?? null),
          decided_by: ctx.approval.approvedBy,
          decided_at: now,
        })
        .where("id", "=", ctx.approval.actionId)
        .where("status", "=", "pending"),
    );
  }

  // The record changes become automation events (ADR 0130), jobs in this same batch (stage 68
  // step 8): they exist if and only if the change commits, and the commit's notice wakes the worker.
  let events: AutomationQueueMessage[] = [];
  if (ctx.events && open.length) {
    const origin = eventOriginOf({
      actor: ctx.actor,
      userId: ctx.user.id,
      origin: ctx.origin,
      operation: op.name,
      auditId,
      bulk: isBulkOperation(op.name, bulkSize),
    });
    events = recordEventMessages(auditId, now, origin, open);
    statements.push(...ctx.events.statements(ctx.db, events, now));
  }
  if (op.risk !== "read" && ctx.inBatch) {
    statements.push(...ctx.inBatch({ kind: "applied", output, deferred: Boolean(deferred) }));
  }
  // The live topics it changed (stage 74, ADR 1310 decision 37): a notice each, in this batch, so
  // a socket hears of it only once it commits, from whichever process made it.
  const topics = op.risk === "read" ? [] : announcedTopics(open, relayed, Boolean(ctx.simulate));
  if (topics.length && ctx.events?.announce) statements.push(...ctx.events.announce(topics));

  if (statements.length) {
    try {
      await ctx.db.batch(statements);
    } catch (error) {
      // A round-robin assignment state moved under this call (ADR 0246): nothing was written,
      // so the call runs again from the start with fresh state.
      // (Never in an open unit: it holds the client's lock, so nothing moves, and it has ended.)
      if (isAssignmentConflict(error) && !ctx.db.unit && attempt < ASSIGNMENT_RETRIES) {
        throw new AssignmentRetry();
      }
      // An automatic discount's last use taken a moment before (ADR 0693): priced again once,
      // the order then goes through without it. Nothing of this attempt was written.
      if (isDealTaken(error) && !ctx.db.unit && attempt < 1) throw new AssignmentRetry();
      // A limit someone passed a moment before (ADR 2131): read again once, the refusal says which.
      if (isLimitPassed(error) && !ctx.db.unit && attempt < 1) throw new AssignmentRetry();
      // A row it judged was written a moment before (ADR 2481): it runs again on what is there now.
      if (op.readAgain && !ctx.db.unit && attempt < READ_AGAIN_TRIES && isMovedMeanwhile(error)) {
        throw new AssignmentRetry();
      }
      // A race the database decided: the operation may read again and say what happened.
      if (op.explainFailure) {
        const explained = await op
          .explainFailure(toOperationError(error), input, handlerCtx)
          .catch(() => null);
        if (explained) return fail(explained, decision);
      }
      return fail(error, decision);
    }
  }

  if (guardRouted) guard?.applied(changes);
  // Committed: a call an approved action made reports what it made, for that action's bindings.
  ctx.applying?.report(applyingLog);

  // In an open unit nothing is committed yet: what others are told waits until it is.
  const onceKept = (tell: () => void) => (ctx.db.unit ? ctx.db.unit.kept(tell) : tell());
  const { onCommitted } = ctx;
  if (statements.length && onCommitted) {
    onceKept(() => {
      try {
        onCommitted({
          operation: op.name,
          changes: open.map(({ object, id, action }) => ({ object, id, action })),
          embeddingsQueued: Boolean(embedding) || SELF_ENQUEUEING.has(op.name),
          topics,
        });
      } catch (error) {
        console.error("post-commit hook failed", op.name, errorForLog(error));
      }
    });
  }

  // Committed: the events' jobs with it.
  if (events.length) onceKept(() => ctx.events?.committed?.(events));

  if (deferred) {
    const checked = op.output.safeParse(await runAfterCommit(deferred));
    if (!checked.success) {
      throw new OperationError("invalid_output", `${op.name} returned an invalid result`, {
        issues: checked.error.issues,
      });
    }
    output = checked.data;
  }
  return output as OperationOutput<O>;
}

/**
 * Who stands behind a staff call's writes (ADR 0590): a person's own call, or an AI's or a tool's
 * a human approved; never one only the adjudicator approved (ADR 0204's principal), an AI's own,
 * or the host's (an automation, the system). A tool's and an automation's writes stand as the
 * runner says (`markStanding`): an AI's for an AI's call, an automation authored in the app, or a
 * run that used a model; otherwise the host's, with a person's own given values (`markGiven`).
 */
function staffStanding(ctx: InvocationContext): Standing {
  if (ctx.approval) return ctx.approval.approvedBy === "adjudicator" ? "ai" : "person";
  if (ctx.actor === "human") return "person";
  if (ctx.actor === "assistant" || ctx.actor === "mcp") return "ai";
  // A tool's caller's (the runner says), and an automation's: the host's only for a shipped pack's
  // own automation, an AI's for one authored in the app (ADR 0590, the third review).
  if (ctx.actor === "extension" || ctx.actor === "automation") return ctx.markStanding ?? "host";
  return "host";
}

/**
 * Whether a record write comes from a person's own tool of the record's extension (`humanOnly` or
 * `personApproves`, with a permission, ADR 0513): the tool's call was already a person's act, or
 * waited for a person, so the fields only a person changes are a person's here (ADR 0764: an
 * appointment's coach given to another by `reassignAppointment`).
 */
/**
 * Whether an extension call runs inside a tool a person called themselves, or one a person
 * approved (ADR 0552's `startedByApproval`): never an AI's or an automation's own run.
 */
function personsOwnRun(ctx: InvocationContext): boolean {
  if (ctx.actor !== "extension") return false;
  // A run that stands as an AI's (ADR 0590: it used a model, read outside text through a
  // gatekeeper, or is a runtime extension's, whose code an AI may have written) is never a
  // person's act, whoever called the tool (review of PR #479, S1).
  if (ctx.markStanding === "ai") return false;
  const tool = ctx.extension?.tool;
  if (tool?.calledBy?.actor === "human") return true;
  return tool?.startedByApproval === true && tool.startedBy !== ADJUDICATOR_PRINCIPAL;
}

function writtenByPersonsTool(ctx: { extension?: InvocationContext["extension"] }, input: unknown) {
  const object =
    typeof input === "object" && input !== null ? (input as { object?: unknown }).object : null;
  if (typeof object !== "string") return false;
  return personsTool(ctx, getObject(object)?.extension) !== null;
}

/**
 * Whether a person's own tool says that something of its extension's is needed for another pack's
 * record (ADR 2350), run because a person called or approved it: their act too. Only that; any other
 * field, and what the record needs besides, still wait for a person.
 */
async function needsOwnByPersonsTool(ctx: InvocationContext, operation: string, input: unknown) {
  if (operation !== "record.update" || !personsOwnRun(ctx)) return false;
  const caller = ctx.extension?.id;
  if (!caller || personsTool(ctx, caller) === null) return false;
  return onlyOwnNeeds(ctx.db.query, caller, input);
}
