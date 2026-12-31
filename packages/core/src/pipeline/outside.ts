// Calls from outside the org and from devices (ADR 0402, ADR 0412, ADR 0781): the short path of
// the invocation pipeline (pipeline.ts) for a customer, the public and a device.

import type { CrmDb } from "@composable-os/db";
import { checkGrant } from "@composable-os/sdk";
import type { Compilable, CompiledQuery } from "kysely";
import { embeddingQueueStatement, SELF_ENQUEUEING } from "../ai/embedding.ts";
import { allowsAudience, OUTSIDE_RISK_CLASSES } from "../audiences.ts";
import { eventOriginOf, recordEventMessages } from "../automations/events.ts";
import type { AutomationQueueMessage } from "../automations/types.ts";
import { clientState } from "../client-scope.ts";
import { contentGenerationWrites } from "../content/cache.ts";
import { loadCustomerSignIn } from "../customers/accounts.ts";
import { checkOutsideRateLimit } from "../customers/limits.ts";
import { type DeviceCall, resolveDeviceCall } from "../devices/caller.ts";
import { diffRecords } from "../diff.ts";
import {
  type AllowanceRefusalDetails,
  allowanceMessage,
  ConflictError,
  ForbiddenError,
  GateDeniedError,
  OperationError,
  toOperationError,
  UnknownOperationError,
  ValidationError,
} from "../errors.ts";
import { refreshSchemaRegistry } from "../extensions/schema.ts";
import { loadOpenTool } from "../extensions/tools.ts";
import { evaluateOutsideGate, type GateDecision } from "../gate.ts";
import { guessCounter, tellAdmins } from "../guesses.ts";
import { newId } from "../ids.ts";
import { tallyStatements } from "../journeys/measures.ts";
import { signalStatements } from "../journeys/signals.ts";
import { liveCallerOf, liveHandle } from "../live/read.ts";
import { errorForLog } from "../log.ts";
import {
  type AnyOperation,
  afterCommit,
  type HandlerContext,
  isAfterCommit,
  isHostTool,
  type OperationOutput,
  type RecordChange,
  runAfterCommit,
} from "../operation.ts";
import {
  type DeviceCaller,
  type DevicePrincipal,
  type Origin,
  type OutsideActor,
  type OutsidePrincipal,
  originSchema,
} from "../principals.ts";
import {
  addressBinding,
  addressCountKey,
  checkPublicLimit,
  countHit,
  guestHandle,
  type LimitedCaller,
  PUBLIC_LIMIT_DOWN_NOTICE,
  publicLimitOf,
  UNKNOWN_ADDRESS,
} from "../public-limits.ts";
import { resolveInputFilter } from "../relative.ts";
import { type MarkedChange, markStatements } from "../routine-mail/marks.ts";
import { orgReader, orgReaderFor } from "../visibility/index.ts";
import { recordAccess } from "../visibility/records.ts";
import {
  assertVisibleWrites,
  createVisible,
  deleteVisible,
  type SeamWriter,
  updateVisible,
} from "../visibility/writes.ts";
import {
  type AuditOutcome,
  auditChangeInserts,
  auditRedactions,
  defaultSummary,
  errorForAudit,
  laterOf,
  mergeReadAudit,
  readCountHour,
  redactInput,
} from "./audit.ts";
import {
  activityStatements,
  announcedTopics,
  isDealTaken,
  isLimitPassed,
  isMovedMeanwhile,
  markedChange,
  operationObject,
  timelineActivity,
} from "./batch.ts";
import type {
  AnyInvocationContext,
  DeviceInvocationContext,
  OutsideInvocationContext,
} from "./context.ts";
import { auditedDiff, isPrivateChange, PRIVATE_DIFF } from "./private-changes.ts";

/** The plain members of a host context, without its throwing getters. */
function pick(host: HandlerContext) {
  const { origin, now, auditId, db, floor, grantedPermissions, write, recordChange, postActivity } =
    host;
  return {
    operation: host.operation,
    origin,
    now,
    auditId,
    db,
    floor,
    grantedPermissions,
    write,
    recordChange,
    postActivity,
    afterCommit,
  };
}

export function isOutside(
  ctx: AnyInvocationContext,
): ctx is OutsideInvocationContext | DeviceInvocationContext {
  const c = ctx as { principal?: unknown; user?: unknown; actor?: unknown };
  if (c.principal === undefined) return false;
  // Fail closed on a context that claims both: it is never treated as staff.
  if (c.user !== undefined || c.actor !== undefined) {
    throw new OperationError("internal", "An invocation is for staff or for a principal, not both");
  }
  return true;
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The principal as a plain, frozen value of a known kind, or a refusal. */
function outsidePrincipal(value: unknown): OutsidePrincipal | DeviceCaller {
  const p = (value ?? {}) as {
    kind?: unknown;
    customerId?: unknown;
    practitionerId?: unknown;
    personId?: unknown;
  };
  if (p.kind === "public") return Object.freeze({ kind: "public" });
  // Which device is the pipeline's to say, from the credential (ADR 0781): nothing else is read.
  if (p.kind === "device") return Object.freeze({ kind: "device" });
  if (
    p.kind === "customer" &&
    typeof p.customerId === "string" &&
    typeof p.personId === "string" &&
    ID.test(p.customerId) &&
    ID.test(p.personId)
  ) {
    return Object.freeze({ kind: "customer", customerId: p.customerId, personId: p.personId });
  }
  // A practitioner (ADR 0581): their account and their own Person, nothing else. Only these two
  // members are read, so a value that also says `customerId` is still only a practitioner.
  if (
    p.kind === "practitioner" &&
    typeof p.practitionerId === "string" &&
    typeof p.personId === "string" &&
    ID.test(p.practitionerId) &&
    ID.test(p.personId)
  ) {
    return Object.freeze({
      kind: "practitioner",
      practitionerId: p.practitionerId,
      personId: p.personId,
    });
  }
  throw new OperationError("internal", "Not a customer, practitioner or public principal");
}

/**
 * What a caller outside the org is told when something fails. An error an operation raised on
 * purpose goes out as it is. Anything else (a database error, a bug) goes out with its code and
 * nothing more: no SQL, no column or constraint names.
 */
/**
 * An allowance refusal as a customer is told it (stage 32b, ADR 0493), whether the host or the
 * database refused: the reason in words, and for no uses left the period's numbers, which are of
 * their own holder; never which record refused (a holder not theirs is someone else's), and never
 * a field name beyond the one they wrote.
 */
function outsideAllowance(error: OperationError): OperationError | null {
  const details = error.details as Partial<AllowanceRefusalDetails> & {
    field?: unknown;
    forAdult?: unknown;
  };
  if (details?.rule !== "allowance") return null;
  const reason = details.reason;
  if (!reason) {
    // A rule of the write itself (a holder that cannot be changed under a use, a missing time).
    return new ValidationError(error.message, {
      rule: "allowance",
      ...(typeof details.field === "string" ? { field: details.field } : {}),
    });
  }
  const safe: AllowanceRefusalDetails = {
    rule: "allowance",
    reason,
    ...(reason === "no_uses_left" || reason === "spent_meanwhile"
      ? { period: details.period, uses: details.uses, used: details.used }
      : {}),
    // Their own pass by its title, and what is on sale to anyone that would pay (ADR 2423).
    ...(details.title ? { title: details.title } : {}),
    ...(details.covers ? { covers: details.covers } : {}),
    // The place a child's booking asks of the adult with them (stage 167): the caller's own.
    ...(details.forAdult ? { forAdult: details.forAdult } : {}),
    // What is on sale to them that does work there (ADR 2281), read as they would read it.
    ...(reason === "not_at_location" && details.plans ? { plans: details.plans } : {}),
  };
  return error.code === "conflict"
    ? new ConflictError(allowanceMessage(safe), safe)
    : new ValidationError(allowanceMessage(safe), safe);
}

function outsideError(error: unknown): OperationError {
  const internal = () => new OperationError("internal", "Internal error");
  const allowance = outsideAllowance(
    error instanceof OperationError ? error : toOperationError(error),
  );
  if (allowance) return allowance;
  if (error instanceof OperationError) {
    // Even one the host raised itself: an internal error's words are for the log, not the caller.
    if (error.code !== "internal" && error.code !== "invalid_output") return error;
    console.error("outside call failed", error.message);
    return internal();
  }
  const typed = toOperationError(error);
  // Sold out (stage 26, a claim the database refused as an order commits): the buyer is told
  // there are not enough places, and no more than that (ADR 0433 decides what numbers to show).
  if (
    typed.code === "invalid_input" &&
    (typed.details as { rule?: unknown })?.rule === "capacity"
  ) {
    return new ValidationError("There are not enough places left", { rule: "capacity" });
  }
  // Sold out (stage 37, ADR 0680): the same, for a thing in stock. No numbers (the object's
  // `show` decides what outsiders are told, through stock.get).
  if (typed.code === "invalid_input" && (typed.details as { rule?: unknown })?.rule === "stock") {
    return new ValidationError("There are not enough in stock", { rule: "stock" });
  }
  // A discount given while the buyer's payment page was being opened (migration 0951, ADR 0690):
  // their own checkout, so they are told to pay again for the new price, and no more than that.
  if (
    typed.code === "conflict" &&
    (typed.details as { rule?: unknown })?.rule === "price_changed"
  ) {
    return typed;
  }
  // A free trial another start took a moment before (migration 0531, ADR 0489): the caller's own
  // start, so they are told to start again (which gives them that page), and no more than that.
  if (typed.code === "conflict" && (typed.details as { rule?: unknown })?.rule === "trial_held") {
    return typed;
  }
  // Their own credit, used for something else a moment before (migration 2350, ADR 2150): told to
  // look again, and no more than that.
  if (typed.code === "conflict" && (typed.details as { rule?: unknown })?.rule === "credit_short") {
    return typed;
  }
  // Their own second order for something sold once per Person, started at the same moment
  // (migration 0581, ADR 0512): told it is held, and no more than that.
  if (
    typed.code === "conflict" &&
    (typed.details as { rule?: unknown })?.rule === "once_per_person"
  ) {
    return typed;
  }
  // A discount's last use taken by another order a moment before (migration 0953, ADR 0693): the
  // one answer a code that does not apply gets, whatever the reason.
  if (
    typed.code === "invalid_input" &&
    (typed.details as { rule?: unknown })?.rule === "code_not_valid"
  ) {
    return typed;
  }
  // An automatic price's last use taken twice in a row at the same moment: told to start again.
  if (typed.code === "conflict" && (typed.details as { rule?: unknown })?.rule === "deal_taken") {
    return typed;
  }
  // A limit on how much they book, passed each time it was read again: their own bookings.
  const limitRule = (typed.details as { rule?: unknown })?.rule;
  if (typed.code === "conflict" && String(limitRule ?? "").startsWith("limit_")) return typed;
  // The same for a continuation offer's page (migration 0532, ADR 0491): the caller's own offer.
  const offerRule = (typed.details as { rule?: unknown })?.rule;
  if (typed.code === "conflict" && (offerRule === "offer_held" || offerRule === "offer_changed")) {
    return typed;
  }
  // A guardian's write whose link ended before it committed (migration 0650's guard, ADR 0540):
  // the Person is not there for them, as the seam would have said a moment later.
  if (typed.code === "not_found") return typed;
  // A class a booking was for cancelled while it was being made (migration 0670), and a class
  // carrying as many unpaid holds as it may (migration 0690, ADR 0560): what the caller is told
  // is the class's own state, or "try again shortly", the same whatever the cause.
  if (typed.code === "conflict" && (typed.details as { rule?: unknown })?.rule === "state_closed") {
    return typed;
  }
  if (typed.code === "rate_limited") return typed;
  // Their own address change, closed by another of their calls (or staff) meanwhile (migration
  // 0990, ADR 0712): told so, and no more than that.
  if (
    typed.code === "conflict" &&
    (typed.details as { rule?: unknown })?.rule === "email_change_closed"
  ) {
    return typed;
  }
  // What must be agreed to changed while this was being planned (the `agreements` guard, stage
  // 44, ADR 0644): the caller looks again and is asked for what is due now. The counter is one
  // for the whole host, so this says nothing about any Person.
  if (
    typed.code === "conflict" &&
    (typed.details as { rule?: unknown })?.rule === "agreements_changed"
  ) {
    return typed;
  }
  // A member's own day or space for photos, used up by another of their uploads at the same moment
  // (migration 2300, ADR 2100): told so, as the check before it would have. The business's own
  // storage full: only that none can be added now.
  const reason = (typed.details as { reason?: unknown })?.reason;
  if (
    typed.code === "invalid_input" &&
    (typed.details as { rule?: unknown })?.rule === "member_file"
  ) {
    return typed;
  }
  if (typed.code === "invalid_input" && reason === "storage_full") {
    return new ValidationError("Photos can't be added right now. Let the staff know.", { reason });
  }
  // The time a customer booked, taken a moment before (migrations 0811, 1092, 1095 and 2380, ADR 0763):
  // the one answer a time that is not free gets, never whether it was the person or the room.
  if (
    typed.code === "conflict" &&
    ["double_booked", "room_taken", "room_full", "not_free_time"].includes(
      String((typed.details as { rule?: unknown })?.rule),
    )
  ) {
    return new ConflictError(
      "That time is not free. Nothing was changed: choose another free time.",
      { rule: "not_free_time" },
    );
  }
  // A desk claim that lost a race (ADR 0649): the tablet is told so, and nothing more.
  if (
    typed.code === "conflict" &&
    ["desk_code_taken", "device_code_taken"].includes(
      String((typed.details as { rule?: unknown })?.rule),
    )
  ) {
    return typed;
  }
  console.error("outside call failed", errorForLog(error));
  if (typed.code === "conflict")
    return new ConflictError("A record with that value already exists");
  if (typed.code === "invalid_input") return new ValidationError("A value is not allowed");
  if (typed.code === "plan_limit") return typed;
  return internal();
}

interface OutsideAudit {
  id: string;
  op: AnyOperation;
  actor: OutsideActor;
  /**
   * The customer account, the enrolled device (dev_…), the practitioner account (prc_…), or null
   * for the public.
   */
  subjectId: string | null;
  origin: Origin;
  input: unknown;
  at: string;
  gate: GateDecision;
  outcome: AuditOutcome;
  result?: unknown;
  error?: OperationError;
}

function outsideAuditInsert(db: CrmDb, row: OutsideAudit): Compilable {
  return db.query.insertInto("core_audit").values({
    id: row.id,
    at: row.at,
    operation: row.op.name,
    risk: row.op.risk,
    actor: row.actor,
    user_id: row.subjectId,
    origin: JSON.stringify(row.origin),
    input: JSON.stringify(redactInput(row.input, auditRedactions(row.op, row.input)) ?? null),
    result:
      row.result === undefined
        ? null
        : JSON.stringify(
            row.op.redactResult ? redactInput(row.result, row.op.redactResult) : row.result,
          ),
    gate_decision: row.gate,
    outcome: row.outcome,
    error: row.error ? JSON.stringify(errorForAudit(row.error)) : null,
    pending_action_id: null,
  });
}

/**
 * A device's call outside its role (ADR 0781), audited as that device's before it is refused, as
 * a pack role's refusal is. Its input is not kept: it was never looked at.
 */
async function auditDeviceRefusal(
  db: CrmDb,
  op: AnyOperation,
  origin: Origin | undefined,
  at: string,
  deviceId: string,
  error: OperationError,
): Promise<void> {
  try {
    await db.batch([
      outsideAuditInsert(db, {
        id: newId("audit"),
        op,
        actor: "device",
        subjectId: deviceId,
        origin: originSchema.parse(origin ?? { surface: "client" }),
        input: undefined,
        at,
        gate: "deny",
        outcome: "forbidden",
        error,
      }),
    ]);
  } catch (failure) {
    console.error("failed to write audit row", op.name, errorForLog(failure));
  }
}

/** Who a call is counted as per caller (public-limits.ts). */
function limitedCaller(principal: OutsidePrincipal | DevicePrincipal): LimitedCaller {
  if (principal.kind === "customer") return { kind: "customer", customerId: principal.customerId };
  if (principal.kind === "practitioner") {
    return { kind: "practitioner", practitionerId: principal.practitionerId };
  }
  return { kind: "public" };
}

const NOTICE_EVERY_MS = 60 * 60 * 1000;
// One client's each (stage 66 step 5, ADR 0617): the notice goes to that client's admins.
const downNotices = clientState(() => ({ at: 0 }));

/**
 * A count the rate limiting binding could not make (the call went through, ADR 0940): the admins
 * are told once a day, tried at most once an hour per isolate. Never fails the call.
 */
function limiterDown(ctx: OutsideInvocationContext | DeviceInvocationContext, now: string) {
  return (what: string) => {
    const at = Date.now();
    const notice = downNotices.get();
    if (at - notice.at < NOTICE_EVERY_MS) return;
    notice.at = at;
    void tellAdmins(
      ctx.db,
      "Rate limits are not working",
      `Calls from outside (${what} and others) could not be counted against the rate limits, so ` +
        "they are going through unlimited. A rate limiting binding (PUBLIC_*_RATE_LIMIT) is " +
        "missing from this deployment or failing: see the status page and docs/deploying.md, " +
        "Rate limits. Wrong promo codes are still counted.",
      `${PUBLIC_LIMIT_DOWN_NOTICE}${now.slice(0, 10)}`,
      now,
    );
  };
}

/** `ctx.guesses` for an operation that declares `publicLimit.guesses` (ADR 0940). */
function guessesFor(
  op: AnyOperation,
  ctx: OutsideInvocationContext | DeviceInvocationContext,
  principal: OutsidePrincipal | DevicePrincipal,
  rawInput: unknown,
  now: string,
): { guesses?: ReturnType<typeof guessCounter> } {
  const limit = publicLimitOf(op);
  if (!limit?.guesses) return {};
  return {
    guesses: guessCounter(
      ctx.db,
      {
        caller: limitedCaller(principal),
        address: ctx.clientAddress,
        order: guestHandle(limit.perCaller?.by, rawInput),
      },
      limit.guesses,
      now,
      { surge: ctx.publicLimits?.codeSurge, onDown: limiterDown(ctx, now) },
    ),
  };
}

/** `ctx.refused` (ADR 0940): one hit on the operation's per-address count, refused when over. */
function refusedCounter(
  op: AnyOperation,
  ctx: OutsideInvocationContext | DeviceInvocationContext,
  now: string,
): () => Promise<void> {
  return async () => {
    const limit = publicLimitOf(op);
    if (!limit || !ctx.publicLimits) return;
    const who = ctx.clientAddress ?? UNKNOWN_ADDRESS;
    await countHit(
      addressBinding(ctx.publicLimits, who, limit),
      addressCountKey(who, op),
      op.name,
      limiterDown(ctx, now),
    );
  };
}

/** How many more times an operation that reads again (`readAgain`) runs after losing a race. */
export const READ_AGAIN_TRIES = 3;

/**
 * Runs one operation for a customer or the public:
 *
 *   audience → validate → gate (allow or refuse) → handler → write check at the seam → audit
 *
 * What it leaves out is the point. There is no role check, because a customer has no role: the
 * audience is the permission, and the visibility seam decides which records. Nothing is queued
 * for review. The handler gets no staff user, no staff actor, no nested invocation, and none of
 * the model, integration or extension capabilities.
 *
 * Writes are audited with field diffs like any write. Successful reads are counted, not audited
 * row by row (ADR 0090). A read that fails writes nothing: anyone can cause one.
 */
export async function invokeOutside<O extends AnyOperation>(
  op: O,
  rawInput: unknown,
  ctx: OutsideInvocationContext | DeviceInvocationContext,
  /**
   * How many times it has run already and lost a race that is run again: priced again once after
   * an automatic discount's last use was taken (ADR 0693), or an operation's own `readAgain`.
   */
  retried = 0,
): Promise<OperationOutput<O>> {
  const given = outsidePrincipal(ctx.principal);
  const now = (ctx.clock?.() ?? new Date()).toISOString();
  // The same answer as a name that is not registered, before the input is looked at.
  if (!allowsAudience(op, given)) throw new UnknownOperationError(op.name);
  // Some operations exist for a customer only inside a tool they called (ADR 0414).
  if (op.toolOnly && !ctx.tool) throw new UnknownOperationError(op.name);
  if (given.kind === "device") {
    // A device calls only from the desk origin's own handler, and never from inside a tool: a
    // tool it started makes its own calls as the extension (ADR 0781).
    if (!ctx.desk?.request || op.deskOnly || ctx.tool) throw new UnknownOperationError(op.name);
  } else if (Boolean(op.deskOnly) !== Boolean(ctx.desk?.request) || (op.deskOnly && ctx.tool)) {
    // The desk origin's calls exist only for its own handler, and that handler reaches nothing
    // else (ADR 0649): a desk request on any other operation is told it does not exist.
    throw new UnknownOperationError(op.name);
  }
  // The pipeline's device check (ADR 0781): which enrolled device, from its credential, and
  // whether its device role reaches this operation, before the input is looked at. A refusal
  // outside its role is audited, as a pack role's is.
  let device: DeviceCall | null = null;
  if (given.kind === "device") {
    const call = await resolveDeviceCall(
      ctx.db.query,
      ctx.desk,
      ctx.desk?.request,
      op,
      now,
      rawInput,
    );
    if ("refused" in call) {
      await auditDeviceRefusal(ctx.db, op, ctx.origin, now, call.deviceId, call.refused);
      throw call.refused;
    }
    device = call;
  }
  const principal: OutsidePrincipal | DevicePrincipal = device
    ? device.principal
    : (given as OutsidePrincipal);
  // A call made by a pack's tool: what the tool may do comes from its installed manifest. A tool
  // that is not installed, not shipped or not open to this caller can make no call at all, and a
  // tool does not start another tool.
  const tool = ctx.tool
    ? await loadOpenTool(ctx.db.query, ctx.tool.extension, ctx.tool.tool)
    : null;
  if (ctx.tool && (!tool?.audiences.includes(principal.kind) || isHostTool(op))) {
    throw new UnknownOperationError(op.name);
  }
  // An operation kept to a person (`actors`, as on the staff path) is not a tool's to call for
  // its caller: a pack's tool is the extension acting (ending subscriptions, deleting an account).
  if (ctx.tool && op.actors && !op.actors.includes("extension")) {
    throw new ForbiddenError(`${op.name} is for a person, not a pack's tool`, {
      operation: op.name,
      rule: "actor",
      allowed: op.actors,
    });
  }
  // Counted once the call is one this caller may make at all, and before any work is done for it.
  // A tool's own calls are part of the one call that started the tool, and a run again after a race
  // (`retried`) of the call that lost it.
  if (!ctx.tool && !retried) await checkOutsideRateLimit(ctx.rateLimit, principal, op.name);
  // And on an operation open to the public (ADR 0940): per client address for floods (a
  // customer too; never an enrolled device, limited per device above and the desk origin per
  // address), and tightly per caller on what is costly or guessable. Inside a pack's tool only the
  // per-caller count. Priced again after a race (`retried`), it is not counted twice.
  if (principal.kind !== "device" && !retried) {
    await checkPublicLimit(
      ctx.publicLimits,
      ctx.clientAddress,
      op,
      limitedCaller(principal),
      rawInput,
      { inTool: Boolean(ctx.tool), onDown: limiterDown(ctx, now) },
    );
  }
  // An option only staff may pass is not the customer's or the public's to send (it is not in
  // their contract either).
  const staffKeys = (op.staffInput ?? []).filter(
    (key) =>
      rawInput !== null &&
      typeof rawInput === "object" &&
      (rawInput as Record<string, unknown>)[key] !== undefined,
  );
  if (staffKeys.length) {
    throw new ValidationError(
      `Invalid input for ${op.name}: ${staffKeys.join(", ")} is for staff`,
      {
        field: staffKeys[0],
        rule: "staff_input",
      },
    );
  }
  const parsed = op.input.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(`Invalid input for ${op.name}`, { issues: parsed.error.issues });
  }
  if (ctx.tool && tool) {
    // And only within the extension's own declared permissions, as for any of its calls.
    const grant = checkGrant(ctx.tool.extension, tool.permissions, {
      operation: op.name,
      risk: op.risk,
      object: operationObject(op, parsed.data),
    });
    if (!grant.ok) throw new ForbiddenError(grant.reason, { operation: op.name });
  }
  const actor: OutsideActor = principal.kind;
  // Mutable only by `anonymise` (ADR 0725): an anonymous form's submission names no account.
  let subjectId =
    principal.kind === "customer"
      ? principal.customerId
      : principal.kind === "device"
        ? principal.deviceId
        : principal.kind === "practitioner"
          ? principal.practitionerId
          : null;
  const origin = originSchema.parse(ctx.origin ?? { surface: "client" });
  // `{ $relative: "me" }` in a customer's filter is their own Person. A practitioner's own Person
  // is never one of their clients (ADR 0581), so for them it names no one.
  const me = principal.kind === "customer" ? principal.personId : "";
  const input: unknown = resolveInputFilter(op.name, parsed.data, me, now);
  await refreshSchemaRegistry(ctx.db.query);

  const isRead = op.risk === "read";
  const auditId = newId("audit");
  const base: Omit<OutsideAudit, "gate" | "outcome"> = {
    id: auditId,
    op,
    actor,
    subjectId,
    origin,
    input,
    at: now,
  };
  const auditAloneOutside = async (row: OutsideAudit): Promise<void> => {
    // Failed reads are not written down: a caller with no account could make any number.
    if (isRead) return;
    try {
      await ctx.db.batch([outsideAuditInsert(ctx.db, row)]);
    } catch (error) {
      console.error("failed to write audit row", op.name, errorForLog(error));
    }
  };

  // The gate allows or refuses (ADR 0402). The registry already refuses to load an operation
  // above the risk floor that is open to these callers; this holds even if one got through.
  const decision = evaluateOutsideGate(op.risk, ctx.floor);
  if (decision !== "auto" || !OUTSIDE_RISK_CLASSES.includes(op.risk) || op.alwaysReview) {
    const error = new GateDeniedError(`${op.name} is not available`);
    await auditAloneOutside({ ...base, gate: "deny", outcome: "denied", error });
    throw error;
  }

  const writes: (Compilable | CompiledQuery)[] = [];
  const changes: RecordChange[] = [];
  const activities: Compilable[] = [];
  const staffOnly = (what: string): never => {
    throw new OperationError(
      "internal",
      `${op.name} read ctx.${what}, which a call by a ${actor} caller does not have`,
    );
  };
  const reader = { db: ctx.db.query, principal };
  // What the host itself writes with, on the caller's behalf: the real database and write queue.
  // It is given to the seam's write helpers and to `hostInternal` operations, and to nothing else.
  const checkedBySeam = new Set<RecordChange>();
  // What a core bookkeeping operation, or the seam's own record code, records with
  // `recordHostChange` is the host's own change (ADR 0428): the seam does not judge it against the
  // caller's scope. What they record with `recordChange` is still checked in full. Never a tool's:
  // a tool starter gets neither, and what the tool's code then writes comes back through this path
  // as the caller's.
  const madeByHost = new Set<RecordChange>();
  const hostReader =
    principal.kind === "customer"
      ? orgReaderFor(ctx.db.query, principal.personId)
      : orgReader(ctx.db.query);
  let readAudit: Record<string, unknown> | null = null;
  const host: HandlerContext = {
    operation: op.name,
    get actor() {
      return staffOnly("actor");
    },
    get pipeline() {
      return staffOnly("pipeline");
    },
    // Record code stamps who wrote a row: the customer account, the practitioner account, or
    // `public`.
    user: { id: subjectId ?? "public", email: "", name: actor, role: "viewer" },
    // The host's own reads while it writes (the row before, a relation's target) are org-wide.
    // Of the private records (ADR 2030), the caller's own alone.
    principal: hostReader.principal,
    // Who the write is really for: the lifecycle engine names them as the mover (ADR 0426).
    onBehalfOf: principal,
    origin,
    now,
    auditId,
    db: ctx.db.query,
    floor: ctx.floor ?? {},
    grantedPermissions: [],
    records: recordAccess(hostReader),
    write: (...statements) => {
      writes.push(...statements);
    },
    recordChange: (change) => {
      changes.push(change);
    },
    postActivity: (activity) => {
      const id = newId("activity");
      activities.push(...activityStatements(ctx.db, { userId: null, actor }, now, id, activity));
      return id;
    },
    afterCommit,
  };
  const seam: SeamWriter = {
    reader,
    host,
    widened: tool?.widened,
    mark: (change) => {
      checkedBySeam.add(change);
    },
    markHost: (change) => {
      madeByHost.add(change);
    },
  };
  const records = recordAccess(reader, {
    create: (object, values, options) => createVisible(seam, object, values, options),
    update: (object, id, values, options) => updateVisible(seam, object, id, values, options),
    delete: (object, id) => deleteVisible(seam, object, id),
  });
  // The caller's own account's sign-in address: read for the verified principal, never for an
  // id from the input, so no handler can learn another account's.
  const signIn =
    principal.kind === "customer"
      ? () => loadCustomerSignIn(ctx.db.query, principal.customerId, principal.personId)
      : undefined;
  // What the operation's own handler gets. Unless the operation is `hostInternal` (core
  // bookkeeping that is not a record, ADR 0413) it has no database and no write queue: it reads
  // and writes records through `ctx.records`, so it cannot read past the seam or write unseen.
  const closed = (what: string): never => {
    throw new OperationError(
      "internal",
      `${op.name} used ctx.${what} on a call by a ${actor} caller: use ctx.records, or mark a ` +
        "core bookkeeping operation hostInternal",
    );
  };
  // Host code keeps the database: a core bookkeeping operation, and the operation the host
  // itself builds to start an extension tool (the tool's own code runs in the sandbox and calls
  // back through this same path).
  const hostTool = isHostTool(op);
  const hostInternal = (op.hostInternal === true && !op.name.startsWith("x.")) || hostTool;
  // Live topics (ADR 1030): what a live read names, as on a staff call, and who it names.
  const relayed: string[] = [];
  if (op.live && ctx.live) ctx.live.caller = liveCallerOf(principal, origin.sessionId);
  const live = liveHandle({ operation: op.name, live: op.live === true, read: ctx.live, relayed });
  const handlerCtx: HandlerContext = hostInternal
    ? {
        ...pick(host),
        live,
        ...(op.hostInternal === true && !op.name.startsWith("x.")
          ? {
              recordHostChange: (change: RecordChange) => {
                madeByHost.add(change);
                host.recordChange(change);
              },
            }
          : {}),
        ...(hostTool && ctx.extensionHost ? { extensionHost: ctx.extensionHost } : {}),
        ...(op.hostInternal === true && !op.name.startsWith("x.") && ctx.integrations
          ? { integrations: ctx.integrations }
          : {}),
        ...(op.hostInternal === true && !op.name.startsWith("x.") && ctx.desk
          ? { desk: ctx.desk }
          : {}),
        ...(op.hostInternal === true && !op.name.startsWith("x.") && ctx.personCodes
          ? { personCodes: ctx.personCodes }
          : {}),
        // A screen's pictures (issue #851): only for a device's call, never the public's.
        ...(op.hostInternal === true &&
        !op.name.startsWith("x.") &&
        principal.kind === "device" &&
        ctx.media
          ? { media: ctx.media }
          : {}),
        // Members' photos (ADR 2100): where they are kept, the bytes sent and what signs an
        // address, for their own operations only; and the row that says a private one was opened.
        ...(op.name.startsWith("photo.")
          ? {
              ...(ctx.media ? { media: ctx.media } : {}),
              ...(ctx.upload ? { upload: ctx.upload } : {}),
              ...(ctx.photoLinks ? { photoLinks: ctx.photoLinks } : {}),
              ...(isRead
                ? {
                    auditRead: (summary: Record<string, unknown>) => {
                      readAudit = mergeReadAudit(readAudit, summary);
                    },
                  }
                : {}),
            }
          : {}),
        // The pack tool whose run made this call (ADR 0414), from the runner.
        ...(ctx.tool ? { callingTool: { ...ctx.tool } } : {}),
        // A tool's run counts its calls against the caller's address too (ADR 0940).
        ...(hostTool && ctx.clientAddress ? { clientAddress: ctx.clientAddress } : {}),
        // A code check counts wrong codes per caller (ADR 0940, guesses.ts); once per call, not
        // again when priced again after a race.
        ...(op.hostInternal === true && !op.name.startsWith("x.") && ctx.publicLimits && !retried
          ? guessesFor(op, ctx, principal, rawInput, now)
          : {}),
        // An operation counting only refused calls per address (contact.stop's invalid tokens).
        ...(op.hostInternal === true && ctx.publicLimits && publicLimitOf(op)?.addressCounts
          ? { refused: refusedCounter(op, ctx, now) }
          : {}),
        // The public-write door's runtime, for its own operations only (ADR 0722).
        ...(op.name.startsWith("intake.") && ctx.intake ? { intake: ctx.intake } : {}),
        // The address lookup and who the call is counted as, for its own operations only (ADR 1690).
        ...(op.name.startsWith("address.") && ctx.addresses ? { addresses: ctx.addresses } : {}),
        ...(op.name.startsWith("address.") && ctx.clientAddress
          ? { clientAddress: ctx.clientAddress }
          : {}),
        // An anonymous form (ADR 0725): from now on nothing this call writes names the account.
        ...(principal.kind === "customer"
          ? {
              anonymise: () => {
                subjectId = null;
                base.subjectId = null;
                // A session is the account's too.
                delete (origin as { sessionId?: string }).sessionId;
              },
            }
          : {}),
        get actor() {
          return staffOnly("actor");
        },
        get user() {
          return staffOnly("user");
        },
        get pipeline() {
          return staffOnly("pipeline");
        },
        principal,
        records,
        signIn,
      }
    : {
        operation: op.name,
        get actor() {
          return staffOnly("actor");
        },
        get user() {
          return staffOnly("user");
        },
        get pipeline() {
          return staffOnly("pipeline");
        },
        get db() {
          return closed("db");
        },
        principal,
        origin,
        now,
        auditId,
        floor: ctx.floor ?? {},
        grantedPermissions: [],
        records,
        signIn,
        write: () => closed("write"),
        recordChange: () => closed("recordChange"),
        postActivity: () => closed("postActivity"),
        afterCommit,
        live,
      };

  const fail = async (error: unknown): Promise<never> => {
    const typed = outsideError(error);
    await auditAloneOutside({ ...base, gate: "auto", outcome: "error", error: typed });
    throw typed;
  };

  let result: unknown;
  try {
    result = await op.handler(input, handlerCtx);
    if (isRead && (writes.length || changes.length || activities.length)) {
      throw new OperationError("internal", `${op.name} is a read but queued writes`);
    }
    // The seam has the last word on every record the call would change.
    await assertVisibleWrites(reader, changes, checkedBySeam, madeByHost, (statement) => {
      writes.push(statement);
    });
  } catch (error) {
    // Moved a moment before, seen while it was still reading: as at the commit below.
    if (op.readAgain && retried < READ_AGAIN_TRIES && isMovedMeanwhile(error)) {
      return invokeOutside(op, rawInput, ctx, retried + 1);
    }
    return fail(error);
  }

  const deferred = isAfterCommit(result) ? result : null;
  let output: unknown;
  if (!deferred) {
    const checked = op.output.safeParse(result);
    if (!checked.success) return fail(new OperationError("invalid_output", "Internal error"));
    output = checked.data;
  }

  // What records a device's call on the device (last seen, a rotation): the call's own batch.
  const statements: (Compilable | CompiledQuery)[] = [...writes, ...(device?.statements ?? [])];
  const changeRows: { o: string; r: string; a: string; d: string }[] = [];
  const marked: MarkedChange[] = [];
  // A private record's change is audited without what it says, and nothing else hears of it.
  const open = changes.filter((change) => !isPrivateChange(change));
  for (const change of changes) {
    if (!open.includes(change)) {
      const d = JSON.stringify(PRIVATE_DIFF);
      changeRows.push({ o: change.object, r: change.id, a: change.action, d });
      continue;
    }
    const diff = change.diff ?? diffRecords(change.before, change.after);
    const timeline = timelineActivity(op.name, change, diff);
    if (timeline) host.postActivity(timeline);
    const d = JSON.stringify(auditedDiff(change.object, diff));
    changeRows.push({ o: change.object, r: change.id, a: change.action, d });
    marked.push(markedChange(change, diff));
  }
  // A customer's own writes are theirs; the public's, an unauthenticated buyer's (ADR 0590). A
  // practitioner's carry the public's standing, the weakest (ADR 0581): no customer's own say.
  if (!isRead && marked.length) {
    statements.push(
      ...(await markStatements(
        ctx.db.query,
        marked,
        principal.kind === "customer" ? "customer" : "public",
        subjectId,
        now,
      )),
      ...signalStatements({ db: ctx.db.query }, open, {
        standing: principal.kind === "customer" ? "customer" : "public",
        bulk: false,
        now,
      }),
      ...(await tallyStatements(ctx.db.query, open, { bulk: false, now })),
    );
  }
  statements.push(...activities);
  const embedding =
    isRead || SELF_ENQUEUEING.has(op.name) || (ctx.events && ctx.embedViaEvents)
      ? null
      : embeddingQueueStatement(ctx.db.query, open, now);
  if (embedding) statements.push(embedding);
  if (!isRead) statements.push(...contentGenerationWrites(open, now));

  if (!isRead) {
    const summary =
      op.auditSummary && !deferred
        ? op.auditSummary(output, input)
        : defaultSummary(output, changes);
    statements.push(
      outsideAuditInsert(ctx.db, { ...base, gate: "auto", outcome: "ok", result: summary ?? null }),
      ...auditChangeInserts(ctx.db, auditId, now, changeRows),
    );
  }

  if (readAudit) {
    // A private file opened by the person it belongs to (ADR 2100): its own row, ids only.
    statements.push(
      outsideAuditInsert(ctx.db, { ...base, gate: "auto", outcome: "ok", result: readAudit }),
    );
  }

  let events: AutomationQueueMessage[] = [];
  if (ctx.events && open.length) {
    const eventOrigin = eventOriginOf({
      actor,
      userId: subjectId ?? "",
      origin,
      operation: op.name,
      auditId,
      bulk: false,
    });
    events = recordEventMessages(auditId, now, eventOrigin, open);
    statements.push(...ctx.events.statements(ctx.db, events, now));
  }
  if (!isRead && ctx.inBatch) {
    statements.push(...ctx.inBatch({ kind: "applied", output, deferred: Boolean(deferred) }));
  }
  // Its live topics, a notice each in this batch, as on a staff call (stage 74).
  const topics = isRead ? [] : announcedTopics(open, relayed, false);
  if (topics.length && ctx.events?.announce) statements.push(...ctx.events.announce(topics));

  if (statements.length) {
    try {
      await ctx.db.batch(statements);
    } catch (error) {
      // An automatic discount's last use taken a moment before (ADR 0693): priced again once.
      if (isDealTaken(error) && !retried) return invokeOutside(op, rawInput, ctx, 1);
      // A record it moves was moved a moment before (ADR 1850): nothing was written, so it runs
      // again on what is there now.
      if (op.readAgain && retried < READ_AGAIN_TRIES && isMovedMeanwhile(error)) {
        return invokeOutside(op, rawInput, ctx, retried + 1);
      }
      // The caller's own other booking landed first: run again, the limit is refused in words.
      if (isLimitPassed(error) && retried < READ_AGAIN_TRIES) {
        return invokeOutside(op, rawInput, ctx, retried + 1);
      }
      // A race the database decided: the operation may read again and say what happened, as on
      // a staff call (stage 29: two first answers from one new address at once).
      if (op.explainFailure) {
        const explained = await op
          .explainFailure(toOperationError(error), input, handlerCtx)
          .catch(() => null);
        if (explained) return fail(explained);
      }
      return fail(error);
    }
  }
  if (isRead) await countOutsideRead(ctx.db, op, actor, subjectId, now);

  if (statements.length && ctx.onCommitted) {
    try {
      ctx.onCommitted({
        operation: op.name,
        changes: open.map(({ object, id, action }) => ({ object, id, action })),
        embeddingsQueued: Boolean(embedding),
        topics,
      });
    } catch (error) {
      console.error("post-commit hook failed", op.name, errorForLog(error));
    }
  }
  if (events.length) ctx.events?.committed?.(events);

  if (deferred) {
    let late: unknown;
    try {
      late = await runAfterCommit(deferred);
    } catch (error) {
      throw outsideError(error);
    }
    const checked = op.output.safeParse(late);
    if (!checked.success) throw new OperationError("invalid_output", "Internal error");
    output = checked.data;
  }
  return output as OperationOutput<O>;
}

/** Counts one successful read by a customer or the public (ADR 0090). Never throws. */
async function countOutsideRead(
  db: CrmDb,
  op: AnyOperation,
  actor: OutsideActor,
  subjectId: string | null,
  at: string,
): Promise<void> {
  try {
    await db.batch([
      db.query
        .insertInto("core_audit_read_counts")
        .values({
          hour: readCountHour(at),
          actor,
          user_id: subjectId ?? "",
          caller: "",
          operation: op.name,
          count: 1,
          simulated: 0,
          first_at: at,
          last_at: at,
        })
        .onConflict((oc) =>
          oc.columns(["hour", "actor", "user_id", "caller", "operation"]).doUpdateSet((eb) => ({
            count: eb("core_audit_read_counts.count", "+", 1),
            last_at: laterOf(),
          })),
        ),
    ]);
  } catch (error) {
    console.error("failed to count read", op.name, errorForLog(error));
  }
}
