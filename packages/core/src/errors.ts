// Typed errors every adapter (server functions now, MCP and host modules later) maps to its own
// wire format. `code` is stable and safe to show; `details` is JSON-serialisable.
// It imports only client-scope.ts, allowance/reasons.ts and the database's error normal form
// (@composable-os/db/errors), which import nothing.
import { type DatabaseFailure, databaseFailure } from "@composable-os/db/errors";
import { ALLOWANCE_REASON_WORDS, type AllowanceRefusalReason } from "./allowance/reasons.ts";
import { clientState } from "./client-scope.ts";

export type OperationErrorCode =
  | "unknown_operation"
  | "invalid_input"
  | "invalid_output"
  | "forbidden"
  | "denied"
  | "pending_approval"
  | "second_step_required"
  | "sign_in_again"
  | "rate_limited"
  | "plan_limit"
  | "not_found"
  | "conflict"
  | "config"
  | "timeout"
  | "extension_error"
  | "integration_error"
  | "runs_on_approval"
  // A gatekeeper call refused in a draft scope (stage 87 step 2, ADR 1091): nothing sends from a
  // draft, and the preview says "would have sent: …".
  | "would_have_sent"
  | "internal";

export class OperationError extends Error {
  override name = "OperationError";
  constructor(
    readonly code: OperationErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }

  toJSON(): SerializedOperationError {
    return {
      code: this.code,
      message: this.message,
      ...(this.details === undefined ? {} : { details: this.details }),
    };
  }
}

export interface SerializedOperationError {
  code: OperationErrorCode;
  message: string;
  details?: unknown;
}

export class UnknownOperationError extends OperationError {
  override name = "UnknownOperationError";
  constructor(name: string) {
    super("unknown_operation", `No operation named "${name}"`);
  }
}

export class ValidationError extends OperationError {
  override name = "ValidationError";
  constructor(message: string, details?: unknown) {
    super("invalid_input", message, details);
  }
}

/** The caller's role or actor type may not run this operation. */
export class ForbiddenError extends OperationError {
  override name = "ForbiddenError";
  constructor(message: string, details?: unknown) {
    super("forbidden", message, details);
  }
}

/** The approval gate refused the call (policy or floor). */
export class GateDeniedError extends OperationError {
  override name = "GateDeniedError";
  constructor(message: string, details?: unknown) {
    super("denied", message, details);
  }
}

/** What a queued call returns instead of its output (ADR 0022). */
export interface PendingApproval {
  status: "pending_approval";
  changeSetId: string;
  actionId: string;
  operation: string;
  /** Provisional ids of records the action would create (`per_pending_…`). */
  provisionalIds: string[];
  /** Earlier pending actions this one depends on. */
  dependsOn: string[];
  expiresAt: string;
  /** What the output would be once applied (ids are provisional), when it can be simulated. */
  simulated: unknown;
  message: string;
}

/**
 * The gate routed the call to review: it was recorded as a pending action in a change set and
 * has NOT been applied. Adapters that can show a pending result (MCP) catch this and return
 * `details` (a PendingApproval) as the call's result; typed callers see an error.
 */
export class PendingApprovalError extends OperationError {
  override name = "PendingApprovalError";
  readonly pending: PendingApproval;
  constructor(pending: PendingApproval) {
    super("pending_approval", pending.message, pending);
    this.pending = pending;
  }
}

/**
 * A dry run (approvals/dry-run.ts) reached something it cannot simulate: another runtime (the
 * automation host, the updater, a connected app, a model, mail…) or a direct database write.
 * Nothing was done. A queued call that meets it is queued with "runs on approval" instead of a
 * preview; a simulated read that meets it fails with this.
 */
export class RunsOnApprovalError extends OperationError {
  override name = "RunsOnApprovalError";
  constructor(readonly uses: string) {
    super(
      "runs_on_approval",
      `This uses ${uses}, which a dry run does not touch: it runs only when it is approved`,
      { uses },
    );
  }
}

/** Too many calls for this token in the current window. */
/** What a buyer is told when unpaid holds are limited (ADR 0560), whatever the cause. */
export const TRY_LATER = "Too many places are being held for payment just now: try again shortly";

export class RateLimitedError extends OperationError {
  override name = "RateLimitedError";
  constructor(message: string, details?: unknown) {
    super("rate_limited", message, details);
  }
}

/**
 * The hosted plan's entitlements do not allow this (ADR 0211): one user or record too many, or
 * platform AI used up. Self-hosted deployments never see it. The message says how to upgrade.
 */
export class PlanLimitError extends OperationError {
  override name = "PlanLimitError";
  constructor(message: string, details?: unknown) {
    super("plan_limit", message, details);
  }
}

/**
 * A sensitive act of a customer's (changing the sign-in address, deleting the account) needs a
 * sign-in made within the last few minutes (stage 48, ADR 0712), and this call's session is older
 * or unknown. The client sends the person through the code sign-in and back, then asks again.
 */
export class SignInAgainError extends OperationError {
  override name = "SignInAgainError";
  constructor(withinMinutes: number) {
    super(
      "sign_in_again",
      `Sign in again first: this needs a sign-in within ${withinMinutes} minutes`,
      {
        withinMinutes,
      },
    );
  }
}

export class NotFoundError extends OperationError {
  override name = "NotFoundError";
  constructor(object: string, id: string) {
    super("not_found", `No ${object} with id ${id}`, { object, id });
  }
}

/** A uniqueness rule was broken, e.g. an email already belongs to another live person. */
export class ConflictError extends OperationError {
  override name = "ConflictError";
  constructor(message: string, details?: unknown) {
    super("conflict", message, details);
  }
}

/**
 * Applying an approved action is refused, before anything of it is applied, because a call it
 * makes would need its own approval (ADR 0022 amendment, 2026-11-22). The action stays pending.
 */
export class NeedsOwnApprovalError extends ConflictError {
  override name = "NeedsOwnApprovalError";
  constructor(operation: string, calls: string) {
    super(
      `${operation} calls ${calls}, which needs its own approval, so it cannot be applied as one ` +
        `change: nothing of it was applied. Ask for ${calls} on its own, or reject this.`,
      { needsOwnApproval: calls, operation },
    );
  }
}

export class ConfigError extends OperationError {
  override name = "ConfigError";
  constructor(message: string) {
    super("config", message);
  }
}

/**
 * The declared uniqueness rules' columns as a refusal names them (`x_<table>.<column>, ...`),
 * kept by the field registry (ADR 0502), so a declared rule is told apart from a slug or any
 * other unique index, which keep the general message.
 */
// One client's each (stage 66 step 5, ADR 0617): its extensions' rules are its own.
const declaredUniqueKeys = clientState<{ keys: ReadonlySet<string> }>(() => ({ keys: new Set() }));

export function setDeclaredUniqueKeys(keys: ReadonlySet<string>): void {
  declaredUniqueKeys.get().keys = keys;
}

/**
 * Why a record a live record agrees with (a room) cannot change location on its own (ADR 0911),
 * and how it is done: with `location.relocate`, which moves what uses it in the same batch.
 */
export const ROOM_IN_USE_MESSAGE =
  "This is used by a live record at another location, so its location cannot change on its own. " +
  "Move it with everything that uses it (location.relocate).";

/**
 * Converts a failed batch into a typed error, by the database's normal form (rule code, unique key,
 * check): `REFUSALS` below. Everything else becomes `internal`.
 */
export function toOperationError(error: unknown): OperationError {
  if (error instanceof OperationError) return error;
  // ai/client.ts's AiAllowanceError, matched by name so this module stays free of AI imports.
  if (error instanceof Error && error.name === "AiAllowanceError") {
    return new PlanLimitError(error.message, { reason: "platform_ai" });
  }
  const failure = databaseFailure(error);
  const operationError = refusalOf(failure, error);
  failures.set(operationError, failure);
  return operationError;
}

/** The database failure an operation error was made from (toOperationError), if it was. */
const failures = new WeakMap<OperationError, DatabaseFailure>();

/**
 * The rule code the database raised for the failure `error` was made from, if it was a rule's: for
 * an operation's `explainFailure`, which is given the operation error, not the database's.
 */
export function ruleRaised(error: OperationError): string | undefined {
  const failure = failures.get(error);
  return failure?.kind === "rule" ? failure.code : undefined;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** What a failed batch meant to the person who made it, from the database's normal form. */
function refusalOf(failure: DatabaseFailure, error: unknown): OperationError {
  const capacity = capacityRefusalOf(failure);
  if (capacity) return capacity;
  const allowance = allowanceRefusalOf(failure);
  if (allowance) return allowance;
  if (failure.kind === "rule") {
    const refuse = BY_RULE.get(failure.code);
    if (refuse) return refuse();
    // A payment or refund row the database's guard refuses (migration 0952, ADR 0694): its own code.
    if (PAYMENT_GUARD.test(failure.code)) {
      return new ConflictError("This payment cannot be recorded that way", {
        rule: "payment_guard",
        reason: failure.code,
      });
    }
  }
  if (failure.kind === "unique") {
    const refuse = BY_UNIQUE.find((entry) => uniqueMatches(entry.key, failure));
    if (refuse) return refuse.refuse();
    const constraint = uniqueKey(failure);
    // A declared uniqueness rule on an extension's table (ADR 0502): another write made the same
    // record a moment before, and this one's batch failed on the rule's index.
    if (declaredUniqueKeys.get().keys.has(constraint)) {
      return new ConflictError(
        "A record like this one was made at the same moment, so this one was not",
        {
          rule: "unique",
          constraint,
        },
      );
    }
    return new ConflictError("A record with that value already exists", { constraint });
  }
  if (failure.kind === "foreign_key") {
    return new ValidationError("A referenced record does not exist");
  }
  if (failure.kind === "check") {
    // A location closed while a relocate into it was being made (operations/location.ts,
    // `locationOpenGuard`): its CHECK refuses the guard's state.
    if (failure.constraint !== undefined && LOCATION_STATE_CHECKS.has(failure.constraint)) {
      return new ConflictError(
        "That location was closed while this was being made, so nothing was moved. Look again.",
        { rule: "location_closed", reason: "closed_meanwhile" },
      );
    }
    // Stock written on a record counted as another, or that other taken away (migration 2090).
    const counted = COUNTED_AS_CHECKS.get(failure.constraint ?? "");
    if (counted) return new ValidationError(counted, { rule: "stock", reason: "counted_as" });
    return new ValidationError("A value is not allowed", { reason: messageOf(error) });
  }
  return new OperationError("internal", "Internal error", { reason: messageOf(error) });
}

/** core_capacity's checks on a thing sold counted as another record (ADR 1930), by name. */
const COUNTED_AS_CHECKS: ReadonlyMap<string, string> = new Map([
  [
    "core_capacity_sold_from_uncounted",
    "This is counted as another record: change the stock on that one",
  ],
  [
    "core_capacity_sold_from_tied",
    "Something sold is counted as this record: stop that before removing it",
  ],
]);

/** A payment or refund guard's codes (migration 0952): `core_order_payment_…`, `core_order_refund_…`. */
const PAYMENT_GUARD = /^core_order_(?:payment|refund)_[a-z]+$/;

/**
 * core_location's `state IN ('open', 'closed')`: Postgres names the CHECK (SQLite
 * said its expression).
 */
const LOCATION_STATE_CHECKS = new Set(["core_location_state_check", "state IN ('open', 'closed')"]);

/**
 * A unique failure's key as the operation errors' `constraint` detail has always said it:
 * `table.column, table.column` in the index's order (the index's name when its columns are not
 * known).
 */
function uniqueKey(failure: DatabaseFailure & { kind: "unique" }): string {
  if (failure.table && failure.columns.length) {
    return failure.columns.map((column) => `${failure.table}.${column}`).join(", ");
  }
  return failure.constraint ?? failure.table ?? "";
}

/**
 * Whether a unique failure is on `key`: `table`, any unique index of it, or `table(a, b)`, one
 * whose columns begin with those.
 */
function uniqueMatches(key: string, failure: DatabaseFailure & { kind: "unique" }): boolean {
  const open = key.indexOf("(");
  const table = open === -1 ? key : key.slice(0, open);
  if (failure.table !== table) return false;
  if (open === -1) return true;
  const columns = key.slice(open + 1, -1).split(", ");
  return columns.every((column, i) => failure.columns[i] === column);
}

interface Refusal {
  /** The rule codes a trigger raises for it. */
  rules?: string[];
  /** The unique keys whose failure means it: `table` or `table(leading, columns)`. */
  unique?: string[];
  refuse: () => OperationError;
}

/**
 * What each rule code and unique key means (stage 67 step 2: what were 117 tests on SQLite's
 * message text). The messages people see are the ones they saw before.
 */
const REFUSALS: Refusal[] = [
  // The stock ledger (migration 0930): a second opening, or any change to a movement.
  {
    rules: ["core_stock_opening_exists"],
    refuse: () =>
      new ConflictError("This record already has its opening stock; correct it with stock.adjust", {
        rule: "stock",
        reason: "opening_exists",
      }),
  },
  // Stock in several places (migration 1960): a place cannot give more than it holds.
  {
    rules: ["core_stock_place_short"],
    refuse: () =>
      new ConflictError("That place does not hold that many", {
        rule: "stock",
        reason: "place_short",
      }),
  },
  {
    rules: ["core_stock_level_derived"],
    refuse: () =>
      new ConflictError("A place's stock is kept from its movements and never written", {
        rule: "stock",
        reason: "level_derived",
      }),
  },
  {
    rules: ["core_stock_movement_immutable"],
    refuse: () =>
      new ConflictError("A stock movement is never changed or removed", {
        rule: "stock",
        reason: "movement_immutable",
      }),
  },
  // A conversation (migration 1050) or a saved reply (migration 1051) written from a read that is
  // no longer current: someone took it, filed it or changed it a moment before. Nothing was applied.
  {
    rules: ["core_conversation_stale"],
    refuse: () =>
      new ConflictError("The conversation changed since you read it. Read it again.", {
        reason: "conversation_changed",
      }),
  },
  // A private chat's message (migration 2390) that is not private to its account, or on a record.
  {
    rules: ["core_activity_direct"],
    refuse: () =>
      new ConflictError("A private chat's messages stay between its two people", {
        reason: "chat_private",
      }),
  },
  {
    rules: ["core_saved_reply_stale"],
    refuse: () =>
      new ConflictError("The saved reply changed since you read it. Read it again.", {
        reason: "saved_reply_changed",
      }),
  },
  // An order written from a read that is no longer current (migration 0421): nothing was
  // applied, and the same call made again reads the order as it now is.
  {
    rules: ["core_order_stale"],
    refuse: () =>
      new ConflictError("The order changed while this was being applied. Try again.", {
        reason: "order_stale",
      }),
  },
  // An order's price and its payment page crossed (migration 0951, ADR 0690): a discount given
  // once its page is open, or a page recorded for a price a discount changed meanwhile.
  {
    rules: ["core_order_checkout_open"],
    refuse: () =>
      new ConflictError(
        "The payment page for this order is already open, so its price cannot change: cancel it and start a new one",
        { rule: "checkout_open" },
      ),
  },
  // An amount waiting for a next payment (migration 2400, ADR 2201): it was taken, taken off or
  // given to the payment provider a moment before.
  {
    rules: ["core_pending_charge_settled"],
    refuse: () =>
      new ConflictError("This changed a moment ago, so nothing was done. Look again in a minute.", {
        rule: "charge_changed",
      }),
  },
  // A reward being added to a payment (migration 2690, ADR 2491): the minute's step took it up a
  // moment before it was taken back, or before its plan was changed.
  {
    rules: ["core_reward_in_use"],
    refuse: () =>
      new ConflictError(
        "A reward is being added to this plan right now, so nothing was done. Try again in a few minutes.",
        { rule: "reward_busy" },
      ),
  },
  // Credit and gift cards (migration 2350, ADR 2150): spent somewhere else a moment before, or
  // given a moment before by the same person.
  {
    rules: ["core_stored_value_short"],
    refuse: () =>
      new ConflictError("There is not that much left: some of it was just used. Look again.", {
        rule: "credit_short",
      }),
  },
  {
    rules: ["core_stored_value_ledger", "core_stored_value_kept", "core_stored_value_fixed"],
    refuse: () =>
      new ConflictError("This credit changed a moment ago, so nothing was done. Look again.", {
        rule: "credit_changed",
      }),
  },
  {
    rules: ["core_stored_value_given"],
    refuse: () =>
      new ConflictError("You gave other credit a moment ago, so this was not given. Try again.", {
        rule: "credit_limit",
      }),
  },
  {
    rules: ["core_order_checkout_stale"],
    refuse: () =>
      new ConflictError(
        "The order's price changed while its payment page was being opened. Pay again for the new price.",
        { rule: "price_changed" },
      ),
  },
  // A payment or refund row the database's guard refuses (migration 0952, ADR 0694): one the host
  // makes without what it must name, a voucher or stored value one without its ledger entry, a
  // reversal that does not undo a recorded payment, a second reversal of one, or any edit.
  {
    unique: ["core_order_payment(reverses)"],
    refuse: () =>
      new ConflictError("This payment has already been reversed", {
        rule: "payment_guard",
        reason: "reversed",
      }),
  },
  // A subscription written from an older read of it (migration 0530): as for an order.
  {
    rules: ["core_subscription_stale"],
    refuse: () =>
      new ConflictError("The subscription changed while this was being applied. Try again.", {
        reason: "subscription_stale",
      }),
  },
  // A second hold of one person's free trial on a plan (migration 0531, ADR 0489; or of a Person
  // sharing a folded address with them, migration 0955, ADR 0692): another start took it a
  // moment before. Nothing of this start was recorded; starting again gives that page.
  {
    rules: ["core_subscription_trial_taken"],
    refuse: () =>
      new ConflictError(
        "A checkout with this free trial was opened at the same moment. Start again to get it.",
        { rule: "trial_held" },
      ),
  },
  // A second hold of something sold once per Person (migration 0581, ADR 0512): another order for
  // it was started a moment before, for the Person or one sharing a folded address with them
  // (migration 0955, ADR 0692). Nothing of this one was recorded.
  {
    rules: ["core_sellable_once_folded"],
    unique: ["core_sellable_once"],
    refuse: () =>
      new ConflictError(
        "This is one per person, and another order for it was started at the same moment",
        { rule: "once_per_person", reason: "held" },
      ),
  },
  // A discount's use past its limit (migration 0953, ADR 0693): another order took the last use
  // a moment before. Nothing of this one was recorded. The same answer as a code used up when it
  // was read, so a race tells a caller nothing a read would not.
  {
    rules: ["core_discount_use_limit"],
    refuse: () =>
      new ValidationError("This code is not valid here", {
        rule: "code_not_valid",
        field: "code",
      }),
  },
  // An automatic discount's last use (a member's price) taken by another order a moment before
  // (migration 0953): the pipeline prices the call again once (it then goes through without that
  // price); if it is taken again, the buyer is told to start again, never that a code is invalid.
  {
    rules: ["core_discount_use_auto_limit"],
    refuse: () =>
      new ConflictError(
        "A price on this order was used up by another order at the same moment. Start again.",
        { rule: "deal_taken" },
      ),
  },
  // Two events for one subscription granting at once (migration 0580, ADR 0510): the other one
  // granted it. Nothing of this one was applied; the provider delivers it again.
  {
    unique: ["core_subscription_grant"],
    refuse: () =>
      new ConflictError(
        "This subscription's grant was made by another event at the same moment. Try again.",
        { reason: "subscription_grant" },
      ),
  },
  // A continuation offer's page held by another take a moment before, or the offer taken or
  // withdrawn meanwhile (migration 0532, ADR 0491). Nothing of this take was recorded.
  {
    rules: ["core_subscription_offer_held"],
    refuse: () =>
      new ConflictError(
        "A checkout for this offer was opened at the same moment, or the offer was taken or withdrawn. Start again.",
        { rule: "offer_held" },
      ),
  },
  // A continuation offer written from an older read of it (migration 0532): another import, a
  // withdrawal or a take changed it first. Nothing of this call was applied; run it again.
  {
    rules: ["core_subscription_offer_stale"],
    refuse: () =>
      new ConflictError(
        "The offer changed while this was being done, so nothing was changed. Try again.",
        { rule: "offer_changed" },
      ),
  },
  // Two imports writing one address's offer at once: the other one's is kept; run again.
  {
    unique: ["core_subscription_offer"],
    refuse: () =>
      new ConflictError(
        "Another import wrote one of these offers at the same moment. Run the import again.",
        { rule: "offer_key" },
      ),
  },
  // A move judged from a position the record has since left (ADR 0437): another write moved it
  // first, and this one's history row would be a second current one. Nothing was applied.
  {
    unique: ["core_transition_history(object_type, record_id)"],
    refuse: () =>
      new ConflictError(
        "The record was moved by another change while this one was being made, so nothing was " +
          "changed. Read it again: it may already be where you wanted it.",
        { reason: "moved_meanwhile" },
      ),
  },
  // Two publishes of one record at once (ADR 0446): both took the same next number, and the
  // second one's batch failed on the version's key. Nothing of it was applied.
  {
    unique: ["core_publish_version"],
    refuse: () =>
      new ConflictError(
        "Another version of this record was published at the same moment, so this one was not. " +
          "Read its versions again before publishing.",
        { reason: "published_meanwhile" },
      ),
  },
  // A confirmation (ADR 0702, migration 0971): of one version, once; of the current one only; by
  // a live person; and never changed or deleted.
  {
    unique: ["core_publish_ack"],
    refuse: () =>
      new ConflictError("You have already confirmed this version", {
        reason: "already_confirmed",
      }),
  },
  {
    rules: ["core_publish_ack_not_current"],
    refuse: () =>
      new ConflictError(
        "A newer version was published meanwhile: read it again and confirm that one",
        { reason: "not_current" },
      ),
  },
  {
    rules: ["core_publish_ack_not_a_person"],
    refuse: () =>
      new ForbiddenError("Only a person's own live account confirms", {
        reason: "not_a_person",
      }),
  },
  {
    rules: ["core_publish_ack_immutable"],
    refuse: () =>
      new ForbiddenError("A confirmation is never changed or deleted", {
        reason: "immutable",
      }),
  },
  // An address change confirmed, cancelled or replaced by another call while this one was being
  // planned (migration 0990's trigger and its one-open-change index, ADR 0712): nothing applied.
  {
    rules: ["core_email_change_closed"],
    unique: ["core_customer_email_change(customer_id)"],
    refuse: () =>
      new ConflictError(
        "This address change was confirmed, cancelled or replaced meanwhile, so nothing was " +
          "changed. Look at the account again.",
        { rule: "email_change_closed" },
      ),
  },
  // A batch planned from a read that changed before it committed (migration 0560's guard): a
  // series changed under a run, or a class was booked under a change to its series.
  {
    rules: ["core_recurrence_stale"],
    refuse: () =>
      new ConflictError(
        "The schedule or a booking changed while this was being done, so nothing was changed. Try again.",
        { rule: "recurring_stale" },
      ),
  },
  // One staff account on two overlapping shifts (migration 0811, ADR 0621): refused by the
  // database for every writer. A write the host read as free names the other shift itself; this
  // is a race it could not see, or a write by a path that does not read first.
  {
    rules: ["core_staff_double_booked"],
    refuse: () =>
      new ConflictError(
        "This person is already on another shift at that time, so nothing was changed.",
        { rule: "double_booked" },
      ),
  },
  // Two time entries of one staff account that overlap (migration 1270, ADR 0850), or a second
  // open one: refused by the database for every writer. A write the host read as free names the
  // other entry itself; this is a race it could not see (twenty starts at once).
  {
    rules: ["core_time_overlap"],
    refuse: () =>
      new ConflictError(
        "This overlaps another of this person's time entries, so nothing was changed.",
        { rule: "time_overlap" },
      ),
  },
  {
    rules: ["core_time_open"],
    unique: ["core_time_entry(account_id)"],
    refuse: () =>
      new ConflictError("An entry is already open: finish it first, so nothing was changed.", {
        rule: "time_open",
      }),
  },
  // Two live records in one thing at once (a room marked "one booking at a time", migration
  // 1095, ADR 0765): refused by the database for every writer, naming no other record (who else
  // is in the room is not the writer's to know).
  {
    rules: ["core_thing_double_booked"],
    refuse: () =>
      new ConflictError("That is already taken at that time, so nothing was changed.", {
        rule: "room_taken",
      }),
  },
  // A thing taken by the place with no places left for this many at some moment of it (migration
  // 2380, ADR 2180).
  {
    rules: ["core_thing_full"],
    refuse: () =>
      new ConflictError("There are not that many left then, so nothing was changed.", {
        rule: "room_full",
      }),
  },
  // One client's booked shift over another of theirs that a batch committed meanwhile (migration
  // 1092, ADR 0763): the read before the write saw it free.
  {
    rules: ["core_client_busy"],
    refuse: () =>
      new ConflictError("That time is not free. Nothing was changed: choose another free time.", {
        rule: "not_free_time",
      }),
  },
  // One Person past a limit on how much they book (migration 2330, ADR 2131): another of their
  // bookings committed after the read before this write.
  {
    rules: ["core_limit_overlap"],
    refuse: () =>
      new ConflictError("They have another at the same time, so nothing was changed.", {
        rule: "limit_overlap",
      }),
  },
  {
    rules: ["core_limit_in_row"],
    refuse: () =>
      new ConflictError("Two in a row are not allowed, so nothing was changed.", {
        rule: "limit_in_row",
      }),
  },
  {
    rules: ["core_limit_in_day"],
    refuse: () =>
      new ConflictError("They have the most allowed in a day, so nothing was changed.", {
        rule: "limit_in_day",
      }),
  },
  {
    rules: ["core_limit_in_week"],
    refuse: () =>
      new ConflictError("They have the most allowed in a week, so nothing was changed.", {
        rule: "limit_in_week",
      }),
  },
  {
    rules: ["core_limit_at_once"],
    refuse: () =>
      new ConflictError("They have the most allowed at once, so nothing was changed.", {
        rule: "limit_at_once",
      }),
  },
  // Two orders at once for the last places one booking may have (migration 2630, ADR 2433).
  {
    rules: ["core_order_person_each"],
    refuse: () =>
      new ConflictError("They have the most places one person can have already", {
        rule: "people_limit",
        limit: "people_each",
      }),
  },
  {
    rules: ["core_order_person_family"],
    refuse: () =>
      new ConflictError("That is more than one booking can have. For more, message us", {
        rule: "people_limit",
        limit: "people_family",
      }),
  },
  {
    rules: ["core_order_person_others"],
    refuse: () =>
      new ConflictError("That is more guests than one person can bring. For more, message us", {
        rule: "people_limit",
        limit: "people_others",
      }),
  },
  // A personal link used, or expired, while these answers were being kept (migration 1010, ADR
  // 0723): of two answers racing for one link exactly one landed. The same words as any link
  // that cannot be used, naming nothing about it.
  {
    rules: ["core_intake_link_used"],
    refuse: () =>
      new OperationError(
        "not_found",
        "This link cannot be used: it may have been used already or have expired",
        { rule: "personal_link" },
      ),
  },
  {
    rules: ["core_intake_link_fixed"],
    refuse: () =>
      new ConflictError("A personal link never changes what it is for, so nothing was changed.", {
        rule: "personal_link_fixed",
      }),
  },
  // An offer of a shift left `open` meanwhile (migration 0812, ADR 0623): taken by someone else a
  // moment before, withdrawn, cancelled or lapsed. Of the writes racing for it exactly one landed.
  {
    rules: ["core_staff_offer_closed"],
    refuse: () =>
      new ConflictError(
        "This offer was taken, withdrawn or closed a moment before, so nothing was changed. Look again.",
        { rule: "offer_closed" },
      ),
  },
  {
    rules: ["core_staff_offer_open"],
    unique: ["core_staff_offer"],
    refuse: () =>
      new ConflictError("This shift is already offered, so nothing was changed.", {
        rule: "offer_open",
      }),
  },
  // A batch planned from a read of the roster that changed before it committed (migration 0812,
  // ADR 0624): a leaver's shifts or patterns changed meanwhile. Nothing was applied.
  // A note's level changed while a change planned from it was being made (migration 1230, ADR
  // 0830): nothing was applied.
  {
    rules: ["core_note_changed"],
    refuse: () =>
      new ConflictError(
        "The note's level changed while this was being done, so nothing was changed. Try again.",
        { rule: "note_changed" },
      ),
  },
  // An upload's limits, held at commit (migration 1233, ADR 0834): another upload took the room
  // a moment before. Nothing was stored.
  {
    rules: ["core_file_cap"],
    refuse: () =>
      new ValidationError(
        "The business's file storage is full: nothing was stored. An admin can make room or raise the limit in Settings → Notes",
        { reason: "storage_full", httpStatus: 413 },
      ),
  },
  {
    rules: ["core_file_note_full", "core_file_staged_full"],
    refuse: () =>
      new ValidationError("There is no room for another file there: nothing was stored", {
        reason: "too_many",
      }),
  },
  {
    rules: ["core_file_changed"],
    refuse: () =>
      new ConflictError(
        "A file to attach was attached or deleted a moment before, so nothing was saved. Try again.",
        { rule: "file_changed" },
      ),
  },
  // A member's daily pictures and their storage (migration 2300, ADR 2100), held at commit.
  {
    rules: ["core_member_file_day_full"],
    refuse: () =>
      new ValidationError("You've added 30 photos today. You can add more tomorrow.", {
        rule: "member_file",
        reason: "day_full",
      }),
  },
  {
    rules: ["core_member_file_person_full"],
    refuse: () =>
      new ValidationError("Your photos are using all their space. Delete some to add more.", {
        rule: "member_file",
        reason: "person_full",
      }),
  },
  {
    rules: ["core_member_file_fixed"],
    refuse: () =>
      new ConflictError("A file stays with the record it was added to", { rule: "file_fixed" }),
  },
  {
    rules: ["core_record_file_fixed"],
    refuse: () =>
      new ConflictError("A file stays with the note it was attached to", {
        rule: "file_fixed",
      }),
  },
  {
    rules: ["core_staff_changed"],
    refuse: () =>
      new ConflictError(
        "The roster changed while this was being done, so nothing was changed. Try again.",
        { rule: "roster_changed" },
      ),
  },
  {
    rules: ["core_staff_offer_fixed", "core_staff_offer_replaced"],
    refuse: () =>
      new ConflictError("An offer is never changed or replaced, so nothing was changed.", {
        rule: "offer_fixed",
      }),
  },
  // A month's close planned from a read of the figures that changed before it committed
  // (migration 1150, ADR 0790): a payment or refund recorded meanwhile. Nothing was closed.
  {
    rules: ["core_finance_changed"],
    refuse: () =>
      new ConflictError(
        "The figures changed while this month was being closed, so it was not closed. Try again.",
        { rule: "finance_changed" },
      ),
  },
  // Two closes of one month at once (migration 1150): the second found the first's version.
  {
    rules: ["core_finance_period_held", "core_finance_period_overlap"],
    refuse: () =>
      new ConflictError("This month is already closed, or being closed, so nothing was changed.", {
        rule: "finance_period_closed",
      }),
  },
  // Months close and reopen in order (migration 1150, the review of PR #337), for any writer: a
  // close or reopen that raced another one landed second.
  {
    rules: ["core_finance_period_order"],
    refuse: () =>
      new ConflictError(
        "Months are closed and reopened in order, and another close or reopen landed first, so nothing was changed. Look again.",
        { rule: "finance_order" },
      ),
  },
  // A closed version never changes (migration 1150, ADR 0790), for any writer.
  {
    rules: ["core_finance_period_fixed", "core_finance_counted_twice"],
    refuse: () =>
      new ConflictError("A closed month's figures never change, so nothing was changed.", {
        rule: "finance_period_fixed",
      }),
  },
  // A payout the provider reported is kept as it reported it (migration 1151, ADR 0793).
  {
    rules: ["core_payout_fixed"],
    refuse: () =>
      new ConflictError("A recorded payout never changes, so nothing was changed.", {
        rule: "payout_fixed",
      }),
  },
  // A checklist run closed (done, missed or cancelled) never changes (migration 0815, ADR 0650),
  // for any writer: its ticks, its steps and its state stay as they were. The answer names no note.
  {
    rules: ["core_checklist_closed"],
    refuse: () =>
      new ConflictError(
        "This checklist is closed (done, missed or cancelled), so nothing of it was changed.",
        { rule: "checklist_closed" },
      ),
  },
  // A day's checklist (migration 0816, ADR 0651) ticked or finished for someone who may not do it,
  // or for someone by someone who does not manage checklists: the host reads this first, so here
  // it is a race (an account deactivated, made a viewer or losing its role or grant meanwhile).
  {
    rules: ["core_checklist_not_allowed"],
    refuse: () =>
      new ForbiddenError("You may not tick or finish this checklist, so nothing was changed.", {
        rule: "checklist_not_allowed",
      }),
  },
  // A day's checklist ticked outside its day, or closed as missed before its day ended or by
  // someone (migration 0817): the host reads its window first.
  {
    rules: ["core_checklist_window"],
    refuse: () =>
      new ConflictError("This checklist is ticked on its own day only, and missed only after it.", {
        rule: "checklist_window",
      }),
  },
  {
    rules: ["core_checklist_incomplete"],
    refuse: () =>
      new ValidationError(
        "Not every required step of this checklist is ticked, so it was not marked done.",
        { rule: "checklist_incomplete" },
      ),
  },
  {
    rules: ["core_checklist_note_needed"],
    refuse: () =>
      new ValidationError("This step asks for a note, so it was not ticked done without one.", {
        rule: "checklist_note_needed",
      }),
  },
  {
    rules: ["core_checklist_too_many_ticks"],
    refuse: () =>
      new ConflictError("This step has been ticked 50 times, the most one step takes.", {
        rule: "checklist_too_many_ticks",
      }),
  },
  {
    rules: ["core_checklist_fixed"],
    refuse: () =>
      new ConflictError(
        "A checklist run's steps and record never change, so nothing was changed.",
        {
          rule: "checklist_fixed",
        },
      ),
  },
  // A locked pay period never changes (migration 0813, ADR 0627): a shift inside one keeps its
  // person, times, kind and whether it is live; its not-worked marks and who was counted stay.
  // The answer names no period's totals.
  {
    rules: ["core_pay_period_locked"],
    refuse: () =>
      new ConflictError(
        "This is inside a locked pay period, so nothing was changed. Whoever handles pay reopens the period first.",
        { rule: "pay_period_locked" },
      ),
  },
  {
    rules: ["core_pay_period_overlap", "core_pay_period_held"],
    unique: ["core_pay_period"],
    refuse: () =>
      new ConflictError(
        "This pay period, or one overlapping it, is already locked, so nothing was changed.",
        { rule: "pay_period_held" },
      ),
  },
  // The accounting outbox (migration 1330): an entry sent to the books, or skipped, never changes
  // and is never deleted; a reference is queued once.
  {
    rules: ["core_accounting_post_applied"],
    refuse: () =>
      new ConflictError(
        "This entry is in the books: it is only looked up by its reference, never sent again.",
        { rule: "accounting_post_applied" },
      ),
  },
  {
    rules: ["core_accounting_post_fixed", "core_accounting_post_claim"],
    unique: ["core_accounting_post"],
    refuse: () =>
      new ConflictError(
        "An entry sent to the books, or skipped, never changes, and nothing is queued twice.",
        { rule: "accounting_post_fixed" },
      ),
  },
  {
    rules: ["core_accounting_start_fixed"],
    refuse: () =>
      new ConflictError("Entries were already sent from the start date, so it no longer changes", {
        rule: "accounting_start_fixed",
      }),
  },
  {
    rules: ["core_pay_period_fixed"],
    refuse: () =>
      new ConflictError("A locked pay period and its lines never change, so nothing was changed.", {
        rule: "pay_period_fixed",
      }),
  },
  // Leave (migration 1271, ADR 0853): a request decided a moment before (of two approvals at once
  // one applies), what was asked never changes, the ledger is insert only, and a type that refuses
  // a balance below zero. The answer names no note, amount or balance.
  {
    rules: ["core_leave_request_closed", "core_leave_request_held"],
    refuse: () =>
      new ConflictError(
        "This leave request was decided or cancelled a moment before, so nothing was changed. Look again.",
        { rule: "leave_closed" },
      ),
  },
  {
    rules: ["core_leave_request_fixed", "core_leave_balance_fixed"],
    refuse: () =>
      new ConflictError(
        "What a leave request asked for and the balance ledger never change, so nothing was changed.",
        { rule: "leave_fixed" },
      ),
  },
  {
    rules: ["core_leave_below_zero"],
    refuse: () =>
      new ConflictError(
        "This leave would take the balance below zero, which its type does not allow, so nothing was changed.",
        { rule: "leave_below_zero" },
      ),
  },
  // Locations (migration 1390, ADR 0910): a second with one name, the last open one closed, or
  // the main location changed, by a path that did not check first or a race it lost.
  {
    unique: ["core_location(name)"],
    refuse: () =>
      new ConflictError("There is already a location with that name.", {
        rule: "location_name",
      }),
  },
  {
    rules: ["core_location_last_open"],
    refuse: () =>
      new ConflictError("This is the only open location, so it cannot be closed.", {
        rule: "last_open_location",
      }),
  },
  // Two paths of a live record that must name one location (ADR 0911), refused by the triggers
  // the reconciler builds for every writer: a write the host read first names the fields itself;
  // this is a race it could not see (a room moved meanwhile), or a path that does not read first.
  {
    rules: ["core_location_mismatch"],
    refuse: () =>
      new ValidationError(
        "These name two different locations (a room is at one location, and what uses it must be there too), so nothing was changed.",
        { rule: "location_mismatch" },
      ),
  },
  // A record a live record's path passes through (a room), moved from under it: the same words
  // as the write path's read, for a write it could not see first (one earlier in the batch).
  {
    rules: ["core_location_in_use"],
    refuse: () => new ValidationError(ROOM_IN_USE_MESSAGE, { rule: "location_mismatch" }),
  },
  {
    rules: ["core_location_main_kept"],
    refuse: () =>
      new ConflictError("The main location stays the main location.", {
        rule: "main_location",
      }),
  },
  {
    rules: ["core_leave_type_used"],
    refuse: () =>
      new ConflictError(
        "Leave or a balance is recorded in this type, so its unit cannot change and it is not removed. Make it inactive instead.",
        { rule: "leave_type_used" },
      ),
  },
  {
    unique: ["core_leave_type"],
    refuse: () =>
      new ConflictError("There is already a leave type with that name.", {
        rule: "leave_type_name",
      }),
  },
  // A live shift whose end is not after its start (ADR 0621), written by a path that does not
  // check first: the trigger on the staffed object's table refuses it.
  {
    rules: ["core_staff_time_backwards"],
    refuse: () =>
      new ValidationError("A shift must end after it starts, so nothing was changed.", {
        rule: "staffed_time",
      }),
  },
  // A shift whose times follow a record naming none that exists (ADR 0751), written by a path
  // that does not check first: it would keep whatever times it was given.
  {
    rules: ["core_staff_times_no_record"],
    refuse: () =>
      new ValidationError(
        "This shift's times follow a record it does not name, so nothing was changed.",
        { rule: "times_follow" },
      ),
  },
  // A live shift that requires an account naming a profile that holds none, or a profile left
  // without one under such a shift (ADR 0760), by a path that does not check first.
  {
    rules: ["core_staff_time_no_account"],
    refuse: () =>
      new ValidationError(
        "This shift needs someone with an account: the profile on it holds none, so nothing was changed.",
        { rule: "staffed_account" },
      ),
  },
  // A live record in a claimed room, or a live shift, with a time the database cannot read
  // (ADRs 0765 and 0621), written by a path that does not check first.
  {
    rules: ["core_thing_time_unreadable"],
    refuse: () =>
      new ValidationError(
        "A booking of a room needs a start and an end that are real times, so nothing was changed.",
        { rule: "occupies_time" },
      ),
  },
  {
    rules: ["core_staff_time_unreadable"],
    refuse: () =>
      new ValidationError("A shift's start and end must be real times, so nothing was changed.", {
        rule: "staffed_time",
      }),
  },
  // A live record in a room whose end is not after its start (ADR 0765).
  {
    rules: ["core_thing_time_backwards"],
    refuse: () =>
      new ValidationError("A booking of a room must end after it starts, so nothing was changed.", {
        rule: "occupies_time",
      }),
  },
  // A claimant took a place after it was read as holding none (ADR 0501).
  {
    rules: ["core_claim_live"],
    refuse: () =>
      new ConflictError(
        "This record took a place while it was being deleted, so it was not. Move it out first.",
        { rule: "capacity", reason: "claim_live" },
      ),
  },
  // A birthday set while a write of it was planned (migration 1171, ADR 0803): the member's own,
  // say, while an AI's change was on its way.
  {
    rules: ["core_birthday_changed"],
    refuse: () =>
      new ConflictError(
        "This birthday changed while it was being saved, so nothing was changed. Look again.",
        { rule: "birthday", reason: "changed_meanwhile" },
      ),
  },
  // A record made for another that moved before it committed (migration 0670, ADR 0550): a
  // booking for a class cancelled meanwhile.
  {
    rules: ["core_moved_meanwhile"],
    refuse: () =>
      new ConflictError(
        "What this is for changed while it was being made (it may have been cancelled), so nothing was changed. Look again.",
        { rule: "state_closed", reason: "moved_meanwhile" },
      ),
  },
  // A class carrying as many unpaid drop-in holds as it may (migration 0690, ADR 0560): the same
  // answer as a buyer over their own limit, whatever the cause.
  {
    rules: ["core_holds_capped"],
    refuse: () => new RateLimitedError(TRY_LATER, { rule: "try_later" }),
  },
  // A holder who cooled off another membership meanwhile (migration 0856, ADR 0647): once per
  // member. The words name nobody.
  {
    rules: ["core_cool_off_used"],
    refuse: () =>
      new ConflictError("Cooling off has been used before: it is once per person.", {
        rule: "cooling_off",
        reason: "used",
      }),
  },
  {
    rules: ["core_cool_off_exists"],
    refuse: () =>
      new ConflictError(
        "A cooling off was asked for this membership a moment ago, so nothing more was asked.",
        { rule: "cooling_off", reason: "asked" },
      ),
  },
  {
    rules: ["core_cool_off_final"],
    refuse: () =>
      new ConflictError("This cooling off has already ended, so nothing was changed.", {
        rule: "cooling_off",
        reason: "ended",
      }),
  },
  // A waiter joining a waitlist after a place came free (migration 0610, ADR 0520).
  {
    rules: ["core_waitlist_not_full"],
    refuse: () =>
      new ConflictError("A place came free meanwhile: claim it instead of waiting.", {
        rule: "waitlist",
        reason: "not_full",
      }),
  },
  // Billable records (migration 1070, ADR 0757). Its two triggers each raise their own text,
  // matched before the primary key's, so each fault is told as what it is.
  // A claim onto an invoice that is no longer a draft: it was issued (or deleted) meanwhile.
  {
    rules: ["core_billable_claim_not_draft"],
    refuse: () =>
      new ConflictError(
        "This invoice was issued or deleted meanwhile: nothing was put on it. Look at it again.",
        { rule: "document_immutable" },
      ),
  },
  // A claim is made and deleted, never changed.
  {
    rules: ["core_billable_claim_final"],
    refuse: () =>
      new ConflictError("A line's place on an invoice is never changed: nothing was changed.", {
        rule: "claim_final",
      }),
  },
  // A billable record taken by a second invoice at the same moment: the claim's primary key
  // (object, record_id) refuses it; nothing of this batch was written.
  {
    unique: ["core_billable_claim(object)"],
    refuse: () =>
      new ConflictError(
        "A line was put on another invoice at the same moment: it is on that one now. Look again.",
        { rule: "already_claimed" },
      ),
  },
  // Quotes, invoices and credit notes (migration 1030, ADR 0730): an issued document nobody
  // changes; a draft changed by someone else since it was read; a number given out of turn; a
  // series changed meanwhile; the event log, insert only.
  {
    rules: ["core_document_immutable"],
    refuse: () =>
      new ForbiddenError(
        "A sent quote, or an issued invoice or credit note, is never changed or deleted: withdraw the quote, or credit the invoice.",
        { rule: "document_immutable" },
      ),
  },
  {
    rules: ["core_document_stale", "core_document_new"],
    refuse: () =>
      new ConflictError(
        "The draft changed while you were changing it (someone else saved it). Look at it again; nothing was changed.",
        { rule: "document_changed" },
      ),
  },
  {
    rules: ["core_document_number", "core_document_counter_back"],
    unique: ["core_quote(number_seq)", "core_invoice(number_seq)", "core_credit_note(number_seq)"],
    refuse: () =>
      new ConflictError(
        "The numbering changed meanwhile (a number was given, or the series was changed). Look at it again; no number was used.",
        { rule: "document_numbering" },
      ),
  },
  {
    rules: ["core_invoice_event_immutable"],
    refuse: () =>
      new ForbiddenError("The invoice log is never changed: rows are only added.", {
        rule: "invoice_event_immutable",
      }),
  },
  // Agreement documents (migration 0850, ADR 0640): a version nobody changes; a publish of a
  // working copy changed since it was read, or of a retired document; attaching a document that
  // is not live; two publishes of the same number at once.
  {
    rules: ["core_agreement_version_immutable"],
    refuse: () =>
      new ForbiddenError("A published version of a document is never changed or deleted.", {
        rule: "agreement_version_immutable",
      }),
  },
  {
    rules: ["core_agreement_draft_changed"],
    unique: ["core_agreement_version"],
    refuse: () =>
      new ConflictError(
        "The document changed while you were publishing it. Look at it again; nothing was published.",
        { rule: "agreement_draft_changed" },
      ),
  },
  {
    rules: ["core_agreement_retired", "core_agreement_not_live"],
    refuse: () =>
      new ConflictError("This document is not live: it cannot change there.", {
        rule: "agreement_not_live",
      }),
  },
  {
    rules: ["core_agreement_agree_from_back", "core_agreement_rev_back"],
    refuse: () =>
      new ConflictError("What is in effect moved on meanwhile. Nothing was changed.", {
        rule: "agreement_moved",
      }),
  },
  // Acceptances (migration 0851, ADR 0642): what one says never changes; a batch planned from a
  // read of what is due fails when that changed before it committed (the guard's `agreements`
  // kind); the version is no longer open to agree to; a minor's own acceptance.
  {
    rules: ["core_agreements_changed"],
    refuse: () =>
      new ConflictError(
        "What must be agreed to changed while this was being done, so nothing was changed. Look again.",
        { rule: "agreements_changed" },
      ),
  },
  // Acceptance of a record (migration 1071, ADR 0753): what an acceptance covers is held once
  // accepted; the accepting batch fails when what was shown changed before it committed; a
  // hand-over that ended meanwhile; nothing an acceptance or a hand-over says changes.
  {
    rules: ["core_record_held"],
    refuse: () =>
      new ConflictError(
        "This was accepted by the customer: what they accepted cannot be changed.",
        { rule: "held" },
      ),
  },
  {
    rules: ["core_record_changed"],
    refuse: () =>
      new ConflictError("This changed since it was shown. Look again.", { rule: "changed" }),
  },
  {
    rules: ["core_record_handover_ended"],
    refuse: () =>
      new ConflictError("This has ended. Hand the phone back.", { rule: "handover_ended" }),
  },
  {
    rules: ["core_record_acceptance_immutable", "core_record_handover_fixed"],
    refuse: () =>
      new ForbiddenError("An acceptance is never changed or deleted.", {
        rule: "record_acceptance_immutable",
      }),
  },
  {
    rules: ["core_agreement_acceptance_immutable"],
    refuse: () =>
      new ForbiddenError("An acceptance is never changed or deleted.", {
        rule: "agreement_acceptance_immutable",
      }),
  },
  {
    rules: ["core_agreement_version_not_open"],
    refuse: () =>
      new ConflictError(
        "This is not the version in effect: read the current one and agree to that.",
        { rule: "agreement_version_replaced" },
      ),
  },
  {
    rules: ["core_agreement_minor_fixed", "core_person_exists"],
    refuse: () =>
      new ConflictError("That record already exists; it is changed in place, not replaced.", {
        rule: "no_replace",
      }),
  },
  {
    rules: ["core_agreement_minor_self"],
    refuse: () =>
      new ForbiddenError("A parent or guardian agrees for you.", { rule: "agreement_minor" }),
  },
  // A parent agreeing for a dependant whose date of birth says they are grown (migration 2240).
  {
    rules: ["core_agreement_not_a_minor"],
    refuse: () =>
      new ForbiddenError("They are old enough to agree for themselves.", {
        rule: "agreement_not_a_minor",
      }),
  },
  // An agreement's copy (migration 0854, ADR 0645): where it goes is the host's records', and
  // never changes once written. The message names the rule, never the address.
  {
    rules: ["core_agreement_copy_address"],
    refuse: () =>
      new ForbiddenError("A copy goes only to the address the host holds for it.", {
        rule: "agreement_copy_address",
      }),
  },
  // A hold on a kept acceptance (migration 0855, ADR 0646): only on one kept after an erase.
  {
    rules: ["core_agreement_hold_not_kept"],
    refuse: () =>
      new OperationError("not_found", "No kept acceptance with that id.", {
        rule: "agreement_not_kept",
      }),
  },
  {
    rules: ["core_agreement_hold_fixed"],
    refuse: () =>
      new ConflictError("That acceptance is already on hold.", { rule: "agreement_held" }),
  },
  {
    rules: ["core_agreement_copy_fixed"],
    refuse: () =>
      new ConflictError("A copy's address is fixed once it is written.", {
        rule: "agreement_copy_fixed",
      }),
  },
  // Desk signing (migrations 0858 and 1130, ADR 0649, after the review of PR #390): a claim that
  // lost a race to another claim of the same code, or to the session's end.
  {
    rules: ["core_agreement_desk_claim_lost"],
    refuse: () =>
      new ConflictError(
        "This code was claimed elsewhere, or the session ended, a moment before. Ask the desk for a new code.",
        { rule: "desk_code_taken" },
      ),
  },
  {
    rules: ["core_device_claim_lost"],
    refuse: () =>
      new ConflictError(
        "This code was used on another device a moment before. Ask an admin for a new one.",
        { rule: "device_code_taken" },
      ),
  },
  // A guardian's write after their link ended, or the dependant went to the Trash (migration
  // 0650, ADR 0540): as if the Person were not there.
  {
    rules: ["core_person_link_not_live"],
    refuse: () => new OperationError("not_found", "Not found", { object: "person" }),
  },
  // Two signatures for one child at once, or a link replaced as it was used (migration 2430).
  {
    rules: ["core_guardian_signing_not_open"],
    unique: ["core_guardian_signing"],
    refuse: () =>
      new ConflictError("Someone else signed or sent a link at the same moment. Look again.", {
        rule: "signing_moved",
      }),
  },
  {
    rules: ["core_photo_consent_immutable"],
    refuse: () =>
      new ForbiddenError("An answer about photos is never changed: give a new one.", {
        rule: "photo_consent_immutable",
      }),
  },
  // Two links for one guest at once, or one replaced as it was used (migration 2580).
  {
    rules: ["core_agreement_link_not_open"],
    unique: ["core_agreement_link"],
    refuse: () =>
      new ConflictError("Someone else signed or sent a link at the same moment. Look again.", {
        rule: "signing_moved",
      }),
  },
  // A link whose other way round is live (migration 0650): never a two-way link.
  {
    rules: ["core_person_link_reverse"],
    refuse: () =>
      new ConflictError(
        "The other way round is already linked: a child cannot also be their guardian's guardian.",
        { rule: "person_link_reverse" },
      ),
  },
  // Two staff linking the same pair at once (migration 0650): the other one linked them.
  {
    unique: ["core_person_link"],
    refuse: () => new ConflictError("These two are already linked.", { rule: "person_link" }),
  },
  // Two calls charging one occasion at once (ADR 2222): a pause ended on the phone and the website
  // together. The other one charged it, so read again, there is nothing left to.
  {
    unique: ["core_pending_charge(occasion)"],
    refuse: () =>
      new ConflictError("This was being done already. Look at it again.", {
        rule: "charged_meanwhile",
        reason: "charged_meanwhile",
      }),
  },
  // Two series runs making one date at once (migration 0560, ADR 0500): the other one made it.
  {
    unique: ["core_recurrence_occurrence"],
    refuse: () =>
      new ConflictError("Another run made these records at the same moment. Nothing was changed.", {
        rule: "recurring_occurrence",
      }),
  },
];

const BY_RULE = new Map<string, () => OperationError>();
const BY_UNIQUE: { key: string; refuse: () => OperationError }[] = [];
for (const refusal of REFUSALS) {
  for (const code of refusal.rules ?? []) {
    if (BY_RULE.has(code)) throw new Error(`errors.ts: ${code} is in the table twice`);
    BY_RULE.set(code, refusal.refuse);
  }
  for (const key of refusal.unique ?? []) BY_UNIQUE.push({ key, refuse: refusal.refuse });
}

/** Every rule code the table maps (the rule-code check, stage 67 step 3, holds it to the triggers'). */
export const MAPPED_RULE_CODES: ReadonlySet<string> = new Set(BY_RULE.keys());

// Allowance refusals (stage 32b, ADR 0493; migration 0533). A spend past a holder's uses in a
// period fails with `core_allowance_refused {json}` (reason `no_uses_left`, with the numbers), and
// a use the holder cannot pay (not the spender's Person's, not live, not valid at the spender's
// time) with the same prefix and its reason. A second open use of one spender is a conflict.

export type { AllowanceRefusalReason };

export interface AllowanceRefusalDetails {
  rule: "allowance";
  reason: AllowanceRefusalReason;
  object?: string;
  record?: string;
  period?: string;
  uses?: number;
  used?: number;
  at?: string;
  /** The holder's own title, and for `not_covered` what on sale does cover it (ADR 2423). */
  title?: string;
  covers?: string[];
  /** What a member could buy that works there (`not_at_location`). */
  plans?: { object: string; id: string; title: string }[];
}

const ALLOWANCE_MESSAGES = ALLOWANCE_REASON_WORDS;

/** The message for an allowance refusal, with the numbers when it has them. */
export function allowanceMessage(details: AllowanceRefusalDetails): string {
  const base = ALLOWANCE_MESSAGES[details.reason] ?? "The allowance refused this";
  if (details.reason === "not_covered" && details.title && details.covers?.length) {
    return `${details.title} does not cover this. What does: ${details.covers.join(", ")}`;
  }
  return details.reason === "no_uses_left" && details.uses !== undefined
    ? `${base}: ${details.used ?? details.uses} of ${details.uses} spent`
    : details.plans?.length
      ? `${base}. See ${orList(details.plans.map((p) => p.title))}.`
      : base;
}

const orList = (words: string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} or ${words.at(-1)}`;

/** A rule's JSON payload (`core_x_refused {…}`), or undefined when it has none. */
const PAYLOAD = /^(\{[^{}]*\})/;

/** The error for a batch the allowance rule refused, or null when it failed for another reason. */
export function allowanceRefusal(error: unknown): ValidationError | ConflictError | null {
  if (error instanceof OperationError) return null;
  return allowanceRefusalOf(databaseFailure(error));
}

function allowanceRefusalOf(failure: DatabaseFailure): ValidationError | ConflictError | null {
  const match =
    failure.kind === "rule" && failure.code === "core_allowance_refused"
      ? PAYLOAD.exec(failure.detail)
      : null;
  if (match) {
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(match[1] as string) as Record<string, unknown>;
    } catch {
      return new ValidationError("The allowance refused this", { rule: "allowance" });
    }
    const details: AllowanceRefusalDetails = {
      rule: "allowance",
      reason: String(payload.reason) as AllowanceRefusalReason,
      ...(typeof payload.object === "string" ? { object: payload.object } : {}),
      ...(typeof payload.record === "string" ? { record: payload.record } : {}),
      ...(typeof payload.period === "string" ? { period: payload.period } : {}),
      ...(typeof payload.uses === "number" ? { uses: payload.uses } : {}),
      ...(typeof payload.used === "number" ? { used: payload.used } : {}),
      ...(typeof payload.at === "string" ? { at: payload.at } : {}),
    };
    // The host refuses a spend it can see will not fit before the batch; one the database
    // refused past the limit was raced by another spend in between: try again (ADR 0494).
    if (details.reason === "no_uses_left") {
      return new ConflictError(
        "Another booking took the last use at the same moment, so nothing was changed. Try again.",
        { ...details, reason: "spent_meanwhile" },
      );
    }
    return new ValidationError(allowanceMessage(details), { ...details });
  }
  if (failure.kind === "unique" && uniqueMatches("core_allowance_use(spender_type)", failure)) {
    return new ConflictError(
      "This record spent a use at the same moment in another change, so nothing was changed.",
      { rule: "allowance", reason: "spent_meanwhile" },
    );
  }
  return null;
}

// Capacity refusals (stage 26, ADR 0430; migration 0440). A claim, or a change of places, that
// would put a counter past its places fails its statement with `core_capacity_refused {json}`,
// so every batch that fails on capacity reports the numbers, whichever operation queued it,
// without a read.

/** Details of a refused claim (`invalid_input`). */
export interface CapacityRefusalDetails {
  rule: "capacity";
  object: string;
  record: string;
  asked: number;
  available: number;
}

/** Details of places refused because they are fewer than are already claimed. */
export interface CapacityPlacesDetails {
  rule: "capacity";
  object: string;
  record: string;
  places: number;
  held: number;
  taken: number;
}

interface CapacityRefusalPayload {
  object: string;
  record: string;
  places: number;
  held: number;
  taken: number;
  asked: number;
  available: number;
}

/** Whether an object has stock (ADR 0680), set by stock/index.ts so this module imports no records code. */
let hasStock: (object: string) => boolean = () => false;
export function setStockLookup(lookup: (object: string) => boolean): void {
  hasStock = lookup;
}

/**
 * A stock record's counter refused (ADR 0680): a sale past what is available, or a movement that
 * would leave fewer on hand than unpaid orders hold. Its counter's places less taken is on hand.
 */
function stockRefusal(payload: CapacityRefusalPayload): ValidationError {
  const onHand = Number(payload.places ?? 0) - Number(payload.taken ?? 0);
  if (payload.asked > 0) {
    return new ValidationError(
      `Not enough in stock: asked for ${payload.asked}, ${payload.available} available`,
      {
        rule: "stock",
        object: payload.object,
        record: payload.record,
        asked: payload.asked,
        available: payload.available,
      },
    );
  }
  // Nothing held: a movement out of more than is on hand (a write-off of too many).
  if (Number(payload.held) === 0) {
    return new ValidationError(`Not enough on hand: this would leave ${onHand}`, {
      rule: "stock",
      object: payload.object,
      record: payload.record,
      onHand,
      held: 0,
    });
  }
  return new ValidationError(
    `Stock cannot go below what unpaid orders hold: ${payload.held} held. Count again in a few minutes.`,
    {
      rule: "stock",
      object: payload.object,
      record: payload.record,
      onHand,
      held: payload.held,
    },
  );
}

/** The error for a batch the capacity rule refused, or null when it failed for another reason. */
export function capacityRefusal(error: unknown): ValidationError | null {
  return capacityRefusalOf(databaseFailure(error));
}

function capacityRefusalOf(failure: DatabaseFailure): ValidationError | null {
  const match =
    failure.kind === "rule" && failure.code === "core_capacity_refused"
      ? PAYLOAD.exec(failure.detail)
      : null;
  if (match) {
    let payload: CapacityRefusalPayload;
    try {
      payload = JSON.parse(match[1] as string) as CapacityRefusalPayload;
    } catch {
      return new ValidationError("Not enough places", { rule: "capacity" });
    }
    if (hasStock(payload.object)) return stockRefusal(payload);
    if (payload.asked > 0) {
      const details: CapacityRefusalDetails = {
        rule: "capacity",
        object: payload.object,
        record: payload.record,
        asked: payload.asked,
        available: payload.available,
      };
      return new ValidationError(
        `Not enough places: asked for ${payload.asked}, ${payload.available} left`,
        details,
      );
    }
    const details: CapacityPlacesDetails = {
      rule: "capacity",
      object: payload.object,
      record: payload.record,
      places: payload.places,
      held: payload.held,
      taken: payload.taken,
    };
    return new ValidationError(
      `Places cannot be fewer than are claimed: ${payload.held} held and ${payload.taken} taken`,
      details,
    );
  }
  // The CHECK behind the trigger: reached only if the trigger is missing.
  if (failure.kind === "check" && failure.constraint === "core_capacity_within_places") {
    return new ValidationError("Not enough places", { rule: "capacity" });
  }
  return null;
}
