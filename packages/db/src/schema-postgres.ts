// The Kysely table types of the Postgres baseline (stage 67 step 3), from
// packages/db/postgres/types.tsv; cut by the generator retired at the switch (step 14), and kept
// in step with each migration since. Booleans are booleans, JSON is parsed, and
// instants, dates and times are the strings the handle returns (postgres.ts).
import type { ColumnType, Generated } from "kysely";
import type {
  AccountingMapKind,
  AccountingPostState,
  ActivityAuthorActor,
  ActivityType,
  AdjudicationMode,
  AdjudicationOutcome,
  AdjudicationVerdict,
  AgentJobState,
  AllowancePer,
  ApprovalVia,
  AuditActor,
  AuditChangeAction,
  AuditGateDecision,
  AuditOutcome,
  AuditRisk,
  AutomationRunStatus,
  BuildChangeKind,
  BuildChangeState,
  CapacityClaimState,
  ChangeSetState,
  ConnectionScope,
  ConnectionStatus,
  CustomerEmailChangeEnd,
  CustomerLinkState,
  CustomerStatus,
  DayAs,
  EraseRequestStatus,
  ExtensionSchemaStatus,
  ExtensionSource,
  ExtensionStatus,
  NoteLevel,
  OrderState,
  PaymentMethod,
  PendingActionStatus,
  PractitionerStatus,
  RecordedKind,
  ReviewSource,
  SharingLevel,
  StaffActor,
  StockMovementKind,
  SubscriptionInterval,
  SubscriptionState,
  SupportGrantStatus,
  TaskStatus,
  UserKind,
  UserRole,
} from "./schema.ts";

/** An instant as the handle returns it: ISO-8601 in UTC, `2026-12-08T00:00:00.000Z`. */
export type Instant = string;
/** A calendar date, `YYYY-MM-DD`. */
export type CalendarDate = string;
/** A time of day, `HH:MM` (`HH:MM:SS` when it has seconds). */
export type TimeOfDay = string;
/** A jsonb value as the handle returns it: parsed. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

/**
 * What a jsonb column is written with: an object, or JSON text. An array is sent as
 * `JSON.stringify(…)`, because `pg` sends a JavaScript array as a Postgres array.
 */
export type JsonInput = string | { [key: string]: JsonValue };

export interface CoreAccountTable {
  id: string;
  user_id: string;
  account_id: string;
  provider_id: string;
  access_token: ColumnType<string | null, string | null | undefined, string | null>;
  refresh_token: ColumnType<string | null, string | null | undefined, string | null>;
  id_token: ColumnType<string | null, string | null | undefined, string | null>;
  access_token_expires_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  refresh_token_expires_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  scope: ColumnType<string | null, string | null | undefined, string | null>;
  password: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAccountingItemTable {
  source_kind: string;
  source_id: string;
  post_id: string;
  belongs_date: CalendarDate;
  amount: number;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAccountingLinkTable {
  connection_id: string;
  object: "person" | "organisation" | "invoice" | "credit_note" | "payment" | "payout" | "summary";
  object_id: string;
  books_kind: "contact" | "document" | "payment" | "entry";
  books_ref: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAccountingMapTable {
  connection_id: string;
  kind: AccountingMapKind;
  host_key: ColumnType<string, string | undefined, string>;
  books_ref: string;
  books_name: string;
  set_by: string;
  set_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAccountingMatchTable {
  id: string;
  connection_id: string;
  reason: "unsure" | "merged";
  object: "person" | "organisation";
  object_id: string;
  post_id: ColumnType<string | null, string | null | undefined, string | null>;
  candidates: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  state: ColumnType<
    "open" | "linked" | "created" | "dismissed",
    "open" | "linked" | "created" | "dismissed" | undefined,
    "open" | "linked" | "created" | "dismissed"
  >;
  chosen_ref: ColumnType<string | null, string | null | undefined, string | null>;
  decided_by: ColumnType<string | null, string | null | undefined, string | null>;
  decided_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAccountingPostTable {
  id: string;
  connection_id: string;
  kind:
    | "summary"
    | "adjustment"
    | "transfer"
    | "contact"
    | "invoice"
    | "credit_note"
    | "payment"
    | "refund"
    | "void";
  source_kind: string;
  source_id: string;
  n: ColumnType<number, number | undefined, number>;
  reference: string;
  carries_date: CalendarDate;
  belongs_date: CalendarDate;
  amount: ColumnType<number, number | undefined, number>;
  lines: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  detail: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  depends_on: ColumnType<string | null, string | null | undefined, string | null>;
  state: AccountingPostState;
  attempts: ColumnType<number, number | undefined, number>;
  next_attempt_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  error_code: ColumnType<string | null, string | null | undefined, string | null>;
  error_text: ColumnType<string | null, string | null | undefined, string | null>;
  books_ref: ColumnType<string | null, string | null | undefined, string | null>;
  sent_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  approved_by: ColumnType<string | null, string | null | undefined, string | null>;
  approved_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  skipped_by: ColumnType<string | null, string | null | undefined, string | null>;
  skipped_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  skip_reason: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  body: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  request: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  applied_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  lookups: ColumnType<number, number | undefined, number>;
  unknowns: ColumnType<number, number | undefined, number>;
  pending_action_id: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreAccountingReadbackTable {
  id: string;
  connection_id: string;
  post_id: string;
  invoice_id: string;
  books_ref: string;
  paid_on: CalendarDate;
  amount: number;
  state: ColumnType<
    "open" | "recorded" | "dismissed",
    "open" | "recorded" | "dismissed" | undefined,
    "open" | "recorded" | "dismissed"
  >;
  payment_id: ColumnType<string | null, string | null | undefined, string | null>;
  reason: ColumnType<string | null, string | null | undefined, string | null>;
  decided_by: ColumnType<string | null, string | null | undefined, string | null>;
  decided_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAccountingSettingsTable {
  id: Generated<number>;
  connection_id: ColumnType<string | null, string | null | undefined, string | null>;
  resource: ColumnType<string | null, string | null | undefined, string | null>;
  start_date: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  approved_days: ColumnType<number, number | undefined, number>;
  approve_until: ColumnType<number, number | undefined, number>;
  settle_days: ColumnType<number, number | undefined, number>;
  enabled: ColumnType<boolean, boolean | undefined, boolean>;
  automatic_told_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  updated_by: string;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  daily_date: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  blocked: ColumnType<
    "connection" | "currency" | "lock" | null,
    "connection" | "currency" | "lock" | null | undefined,
    "connection" | "currency" | "lock" | null
  >;
  blocked_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  readback_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreActivityTable {
  id: string;
  type: ActivityType;
  subject: ColumnType<string | null, string | null | undefined, string | null>;
  body: ColumnType<string | null, string | null | undefined, string | null>;
  payload: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  occurred_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  author_user_id: ColumnType<string | null, string | null | undefined, string | null>;
  author_actor: ColumnType<
    ActivityAuthorActor,
    ActivityAuthorActor | undefined,
    ActivityAuthorActor
  >;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  deleted_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  deleted_by: ColumnType<string | null, string | null | undefined, string | null>;
  external_key: ColumnType<string | null, string | null | undefined, string | null>;
  thread_key: ColumnType<string | null, string | null | undefined, string | null>;
  private_to: ColumnType<string | null, string | null | undefined, string | null>;
  body_ref: ColumnType<string | null, string | null | undefined, string | null>;
  disclosure: ColumnType<
    "full" | "metadata" | null,
    "full" | "metadata" | null | undefined,
    "full" | "metadata" | null
  >;
  level: ColumnType<NoteLevel, NoteLevel | undefined, NoteLevel>;
  kind_id: ColumnType<string | null, string | null | undefined, string | null>;
  shared_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  shared_by: ColumnType<string | null, string | null | undefined, string | null>;
  from_customer: ColumnType<string | null, string | null | undefined, string | null>;
  evidence: ColumnType<boolean, boolean | undefined, boolean>;
  sections: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  conversation_id: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreActivityLinksTable {
  activity_id: string;
  object_type: string;
  record_id: string;
}

export interface CoreAdjudicationTable {
  id: string;
  action_id: string;
  judged_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  mode: AdjudicationMode;
  verdict: AdjudicationVerdict;
  confidence: number;
  reason: string;
  outcome: AdjudicationOutcome;
  acted: ColumnType<boolean, boolean | undefined, boolean>;
  note: ColumnType<string | null, string | null | undefined, string | null>;
  provider: ColumnType<string | null, string | null | undefined, string | null>;
  model: ColumnType<string | null, string | null | undefined, string | null>;
  policy_version: ColumnType<number | null, number | null | undefined, number | null>;
  policy_hash: ColumnType<string | null, string | null | undefined, string | null>;
  threshold: number;
  error: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  audit_id: string;
  judgement: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
}

export interface CoreAffiliationTable {
  id: string;
  person_id: string;
  organisation_id: string;
  title: ColumnType<string | null, string | null | undefined, string | null>;
  role: ColumnType<string | null, string | null | undefined, string | null>;
  started_on: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  ended_on: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  is_current: ColumnType<boolean, boolean | undefined, boolean>;
  is_primary: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  deleted_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  deleted_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreAgentJobTable {
  id: string;
  user_id: string;
  starter_kind: "user" | "routine" | "extension";
  starter_id: string;
  profile: ColumnType<string | null, string | null | undefined, string | null>;
  role: string;
  title: string;
  brief: string;
  records: ColumnType<JsonValue, JsonInput, JsonInput>;
  access: ColumnType<JsonValue, JsonInput, JsonInput>;
  budget: ColumnType<JsonValue, JsonInput, JsonInput>;
  mode: "awaited" | "background";
  review_everything: ColumnType<boolean, boolean | undefined, boolean>;
  state: AgentJobState;
  judged: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  justification: ColumnType<string | null, string | null | undefined, string | null>;
  progress: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  steps: ColumnType<number, number | undefined, number>;
  spent_microusd: ColumnType<number, number | undefined, number>;
  fields_filled: ColumnType<number, number | undefined, number>;
  result: ColumnType<string | null, string | null | undefined, string | null>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  started_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  finished_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAgentJobRefsTable {
  job_id: string;
  ref: string;
}

export interface CoreAgreementAcceptanceTable {
  id: string;
  document_id: string;
  version_id: string;
  shown_hash: string;
  context: ColumnType<string | null, string | null | undefined, string | null>;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  by: "self" | "guardian" | "guest" | "paper";
  agent_person_id: ColumnType<string | null, string | null | undefined, string | null>;
  account_id: ColumnType<string | null, string | null | undefined, string | null>;
  order_id: ColumnType<string | null, string | null | undefined, string | null>;
  subscription_checkout: ColumnType<string | null, string | null | undefined, string | null>;
  email: ColumnType<string | null, string | null | undefined, string | null>;
  how: "typed" | "drawn" | "paper";
  typed_name: ColumnType<string | null, string | null | undefined, string | null>;
  channel: "web" | "app" | "paper" | "desk" | "link";
  desk_session_id: ColumnType<string | null, string | null | undefined, string | null>;
  accepted_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  signed_on: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  recorded_by: ColumnType<string | null, string | null | undefined, string | null>;
  signed_by: ColumnType<string | null, string | null | undefined, string | null>;
  note: ColumnType<string | null, string | null | undefined, string | null>;
  erased_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreAgreementAnswerTable {
  acceptance_id: string;
  answers: ColumnType<JsonValue, JsonInput, JsonInput>;
  any_yes: boolean;
  entered_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreAgreementAskTable {
  id: string;
  person_id: string;
  kind: "guardian" | "business";
  documents: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  about_object: ColumnType<string | null, string | null | undefined, string | null>;
  about_id: ColumnType<string | null, string | null | undefined, string | null>;
  asked_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  again_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  checked_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  done_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

/** Migration 2080 (ADR 0643 as amended): a paper form recorded for a minor. */
export interface CoreAgreementMinorFormTable {
  acceptance_id: string;
}

export interface CoreAgreementAskMailTable {
  id: string;
  ask_id: string;
  what: "ask" | "told";
  person_id: string;
  to_address: string;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: ColumnType<number, number | undefined, number>;
  next_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  claimed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  sent_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  pending_action_id: ColumnType<string | null, string | null | undefined, string | null>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAgreementCopyTable {
  acceptance_id: string;
  to_address: ColumnType<string | null, string | null | undefined, string | null>;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: ColumnType<number, number | undefined, number>;
  queued_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  next_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  claimed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  sent_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  pending_action_id: ColumnType<string | null, string | null | undefined, string | null>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  requested_by: ColumnType<string | null, string | null | undefined, string | null>;
  via: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  scrub_due_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  scrub_owed_since: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  scrub_error: ColumnType<
    "unreachable" | "inactive" | "failed" | null,
    "unreachable" | "inactive" | "failed" | null | undefined,
    "unreachable" | "inactive" | "failed" | null
  >;
  scrub_done: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  scrub_gone_since: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  scrubbed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  guardian_id: ColumnType<string | null, string | null | undefined, string | null>;
  guardian_erased_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  guardian_ended_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
}

export interface CoreAgreementDeskGuardTable {
  session_id: string;
  device_id: string;
}

export interface CoreAgreementDeskSessionTable {
  id: string;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  dependant_ids: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  device_id: string;
  claimed_device_id: ColumnType<string | null, string | null | undefined, string | null>;
  started_by: string;
  started_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  email: ColumnType<string | null, string | null | undefined, string | null>;
  code_hash: ColumnType<string | null, string | null | undefined, string | null>;
  code_expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  token_hash: ColumnType<string | null, string | null | undefined, string | null>;
  claimed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  last_activity_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  last_heartbeat_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  ended_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  end_reason: ColumnType<
    | "finished"
    | "staff"
    | "unclaimed"
    | "idle"
    | "limit"
    | "replaced"
    | "wrong_device"
    | "failed_claim"
    | "revoked"
    | "device_changed"
    | "erased"
    | null,
    | "finished"
    | "staff"
    | "unclaimed"
    | "idle"
    | "limit"
    | "replaced"
    | "wrong_device"
    | "failed_claim"
    | "revoked"
    | "device_changed"
    | "erased"
    | null
    | undefined,
    | "finished"
    | "staff"
    | "unclaimed"
    | "idle"
    | "limit"
    | "replaced"
    | "wrong_device"
    | "failed_claim"
    | "revoked"
    | "device_changed"
    | "erased"
    | null
  >;
  erased_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreAgreementDocumentTable {
  id: string;
  kind: "terms" | "waiver" | "health" | "guardian" | "other";
  state: ColumnType<
    "draft" | "live" | "retired",
    "draft" | "live" | "retired" | undefined,
    "draft" | "live" | "retired"
  >;
  draft_title: string;
  draft_body: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  draft_tick_label: ColumnType<string | null, string | null | undefined, string | null>;
  draft_child_tick_label: ColumnType<string | null, string | null | undefined, string | null>;
  draft_questions: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  draft_how: ColumnType<"typed" | "drawn", "typed" | "drawn" | undefined, "typed" | "drawn">;
  draft_who: ColumnType<
    "participant" | "payer",
    "participant" | "payer" | undefined,
    "participant" | "payer"
  >;
  draft_for: ColumnType<
    "everyone" | "dependants",
    "everyone" | "dependants" | undefined,
    "everyone" | "dependants"
  >;
  draft_ask_again_months: ColumnType<number | null, number | null | undefined, number | null>;
  draft_rev: ColumnType<number, number | undefined, number>;
  draft_updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  draft_updated_by: string;
  draft_updated_via: ColumnType<string, string | undefined, string>;
  current_version_id: ColumnType<string | null, string | null | undefined, string | null>;
  agree_from: ColumnType<number, number | undefined, number>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: string;
  retired_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  retired_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreAgreementHoldTable {
  acceptance_id: string;
  held_by: string;
  held_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAgreementMinorTable {
  person_id: string;
  set_by: string;
  set_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAgreementPointTable {
  document_id: string;
  point: string;
  attached_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  attached_by: string;
}

export interface CoreAgreementRevTable {
  id: Generated<number>;
  rev: ColumnType<number, number | undefined, number>;
}

export interface CoreAgreementSignatureTable {
  acceptance_id: string;
  strokes: ColumnType<JsonValue, JsonInput, JsonInput>;
}

export interface CoreAgreementVersionTable {
  id: string;
  document_id: string;
  number: number;
  title: string;
  body: ColumnType<JsonValue, JsonInput, JsonInput>;
  tick_label: string;
  child_tick_label: ColumnType<string | null, string | null | undefined, string | null>;
  questions: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  how: "typed" | "drawn";
  who: "participant" | "payer";
  for_whom: "everyone" | "dependants";
  ask_again_months: ColumnType<number | null, number | null | undefined, number | null>;
  change: "first" | "small" | "agree_again";
  effective_from: ColumnType<Instant, Instant | Date, Instant | Date>;
  published_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  published_by: string;
  draft_rev: number;
  hash: string;
}

export interface CoreAiCacheEstimateTable {
  provider: string;
  model: string;
  state: ColumnType<JsonValue, JsonInput, JsonInput>;
  learned_seconds: ColumnType<number | null, number | null | undefined, number | null>;
  published_seconds: ColumnType<number | null, number | null | undefined, number | null>;
  confidence: ColumnType<number | null, number | null | undefined, number | null>;
  sample_size: ColumnType<number, number | undefined, number>;
  version: ColumnType<number, number | undefined, number>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAiCacheEstimateHistoryTable {
  id: Generated<number>;
  provider: string;
  model: string;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
  from_seconds: ColumnType<number | null, number | null | undefined, number | null>;
  to_seconds: ColumnType<number | null, number | null | undefined, number | null>;
  reason: "rise" | "fall";
  sample_size: number;
}

export interface CoreAiCacheObservationTable {
  id: Generated<number>;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
  provider: string;
  model: string;
  role: string;
  gap_seconds: number;
  prefix_unchanged: boolean;
  cached_tokens: number;
  prompt_tokens: number;
  prefix_tokens: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface CoreAiCompactionDecisionTable {
  id: string;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
  provider: string;
  model: string;
  role: string;
  decision: "compact" | "continue";
  rule: string;
  input: ColumnType<JsonValue, JsonInput, JsonInput>;
  result: ColumnType<JsonValue, JsonInput, JsonInput>;
  actual_turns: ColumnType<number | null, number | null | undefined, number | null>;
  actual_cost: ColumnType<number | null, number | null | undefined, number | null>;
  actual_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreAiSummaryTable {
  kind: "record" | "meeting" | "activity" | "changeset";
  subject_type: string;
  subject_id: string;
  input_hash: string;
  text: string;
  model: string;
  sources: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: ColumnType<string | null, string | null | undefined, string | null>;
  checks: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
}

export interface CoreAiUsageTable {
  day: CalendarDate;
  role: string;
  provider: string;
  billed: boolean;
  requests: ColumnType<number, number | undefined, number>;
  tokens_in: ColumnType<number, number | undefined, number>;
  tokens_out: ColumnType<number, number | undefined, number>;
  /** Migration 1761 (stage 71): the model that answered; '' on rows from before. */
  model: ColumnType<string, string | undefined, string>;
}

export interface CoreAllowanceTable {
  object_type: string;
  record_id: string;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  uses: ColumnType<number | null, number | null | undefined, number | null>;
  per: AllowancePer;
  zone: string;
  valid_from: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  valid_until: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  from_date: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  until_date: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  live: boolean;
  trashed: ColumnType<boolean, boolean | undefined, boolean>;
  prev_per: ColumnType<AllowancePer | null, AllowancePer | null | undefined, AllowancePer | null>;
  prev_zone: ColumnType<string | null, string | null | undefined, string | null>;
  applies_from: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAllowancePeriodTable {
  object_type: string;
  record_id: string;
  period: string;
  per: AllowancePer;
  zone: string;
  starts_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  ends_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  uses: ColumnType<number | null, number | null | undefined, number | null>;
  used: ColumnType<number, number | undefined, number>;
  rekeyed: ColumnType<number, number | undefined, number>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAllowanceUseTable {
  id: string;
  object_type: string;
  record_id: string;
  period: string;
  zone: string;
  spender_type: string;
  spender_id: string;
  person_id: string;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
  at_date: CalendarDate;
  spent_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  spent_by: "staff" | "customer" | "host";
  returned_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  returned_by: ColumnType<
    "staff" | "customer" | "host" | null,
    "staff" | "customer" | "host" | null | undefined,
    "staff" | "customer" | "host" | null
  >;
  moved_from: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreAssignmentFallbackTable {
  object_type: string;
  user_id: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: string;
}

export interface CoreAssignmentRuleTable {
  id: string;
  object_type: string;
  name: string;
  position: number;
  enabled: ColumnType<boolean, boolean | undefined, boolean>;
  conditions: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  method: "roundRobin" | "user";
  user_ids: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: string;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: string;
}

export interface CoreAssignmentStateTable {
  rule_id: string;
  next_index: ColumnType<number, number | undefined, number>;
  updated_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreAssistantConversationTable {
  id: string;
  user_id: string;
  title: string;
  context: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  turns: ColumnType<number, number | undefined, number>;
  preview: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  deleted_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreAssistantConversationRefsTable {
  conversation_id: string;
  ref: string;
}

export interface CoreAssistantThreadTable {
  id: string;
  user_id: string;
  turns: ColumnType<number, number | undefined, number>;
  unread: ColumnType<number, number | undefined, number>;
  preview: ColumnType<string | null, string | null | undefined, string | null>;
  compaction: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  last_activity_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAssistantThreadRefsTable {
  thread_id: string;
  ref: string;
}

export interface CoreAuditTable {
  id: string;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
  operation: string;
  risk: AuditRisk;
  actor: AuditActor;
  user_id: ColumnType<string | null, string | null | undefined, string | null>;
  origin: ColumnType<JsonValue, JsonInput, JsonInput>;
  input: ColumnType<JsonValue, JsonInput, JsonInput>;
  result: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  gate_decision: AuditGateDecision;
  outcome: AuditOutcome;
  error: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  pending_action_id: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreAuditChangesTable {
  id: Generated<number>;
  audit_id: string;
  object_type: string;
  record_id: string;
  action: AuditChangeAction;
  diff: ColumnType<JsonValue, JsonInput, JsonInput>;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAuditPurgesTable {
  id: Generated<number>;
  cutoff: ColumnType<Instant, Instant | Date, Instant | Date>;
  retention_years: number;
  audit_id: ColumnType<string | null, string | null | undefined, string | null>;
  user_id: ColumnType<string | null, string | null | undefined, string | null>;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAuditReadCountsTable {
  hour: string;
  actor: AuditActor;
  user_id: string;
  caller: ColumnType<string, string | undefined, string>;
  operation: string;
  count: ColumnType<number, number | undefined, number>;
  simulated: ColumnType<number, number | undefined, number>;
  first_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  last_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAuditRedactionsTable {
  id: Generated<number>;
  audit_id: ColumnType<string | null, string | null | undefined, string | null>;
  change_id: ColumnType<number | null, number | null | undefined, number | null>;
  object_type: string;
  record_id: string;
  operation: string;
  user_id: ColumnType<string | null, string | null | undefined, string | null>;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAutomationBindingTable {
  automation_id: string;
  slot: string;
  gatekeeper: string;
  purpose: string;
  connection_id: string;
  bound_by: string;
  bound_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  revoked_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  revoked_by: ColumnType<string | null, string | null | undefined, string | null>;
  revoke_reason: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreAutomationCountersTable {
  automation_id: string;
  hour: string;
  runs: ColumnType<number, number | undefined, number>;
  writes: ColumnType<number, number | undefined, number>;
}

export interface CoreJobsTable {
  id: string;
  kind: string;
  key: ColumnType<string | null, string | null | undefined, string | null>;
  payload: ColumnType<JsonValue, JsonInput, JsonInput>;
  due_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  attempts: ColumnType<number, number | undefined, number>;
  claim: ColumnType<string | null, string | null | undefined, string | null>;
  claim_expires_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  state: ColumnType<string, string | undefined, string>;
  last_error: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  finished_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreScheduleFiringsTable {
  schedule: string;
  minute: ColumnType<Instant, Instant | Date, Instant | Date>;
  fired_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreWorkflowInstancesTable {
  id: string;
  workflow: string;
  params: ColumnType<JsonValue, JsonInput, JsonInput>;
  status: ColumnType<string, string | undefined, string>;
  output: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  lease: ColumnType<string | null, string | null | undefined, string | null>;
  lease_expires_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  pending: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  finished_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreWorkflowStepsTable {
  instance_id: string;
  name: string;
  state: string;
  result: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  error: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  attempts: ColumnType<number, number | undefined, number>;
  wake_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreConnectionStateTable {
  connection_id: string;
  part: string;
  key: string;
  value: ColumnType<JsonValue, JsonInput, JsonInput>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreConnectionSecretTable {
  connection_id: string;
  name: string;
  sealed: string;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreRecordLinkTable {
  id: string;
  object: string;
  record_id: string;
  token_hash: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: string;
  revoked_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreConnectionActionTable {
  connection_id: string;
  resource_key: string;
  action: number;
  status: string;
  body: ColumnType<JsonValue, JsonInput, JsonInput>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAddressLookupDayTable {
  day: string;
  who: string;
  lookups: ColumnType<number, number | undefined, number>;
}

export interface CoreConnectionEventTable {
  connection_id: string;
  event_id: string;
  resource_key: string;
  vendor: string;
  type: string;
  payload: ColumnType<JsonValue, JsonInput, JsonInput>;
  received_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  delivered_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
}

export interface CoreWorkflowEventsTable {
  id: string;
  instance_id: string;
  type: string;
  payload: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  received_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  taken_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreAutomationRunRecordsTable {
  object_type: string;
  record_id: string;
  run_id: string;
  role: string;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAutomationRunsTable {
  id: string;
  automation_id: string;
  extension_id: string;
  commit_oid: ColumnType<string | null, string | null | undefined, string | null>;
  workflow_id: ColumnType<string | null, string | null | undefined, string | null>;
  trigger: ColumnType<JsonValue, JsonInput, JsonInput>;
  record_object: ColumnType<string | null, string | null | undefined, string | null>;
  record_id: ColumnType<string | null, string | null | undefined, string | null>;
  status: AutomationRunStatus;
  status_reason: ColumnType<string | null, string | null | undefined, string | null>;
  test: ColumnType<boolean, boolean | undefined, boolean>;
  depth: ColumnType<number, number | undefined, number>;
  root_event_id: ColumnType<string | null, string | null | undefined, string | null>;
  steps: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  writes: ColumnType<number, number | undefined, number>;
  change_set_id: ColumnType<string | null, string | null | undefined, string | null>;
  wait_until: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  retry_of: ColumnType<string | null, string | null | undefined, string | null>;
  replay_of: ColumnType<string | null, string | null | undefined, string | null>;
  report: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  started_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  finished_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreAutomationsTable {
  id: string;
  extension_id: string;
  key: string;
  label: string;
  trigger_type: string;
  trigger_object: ColumnType<string | null, string | null | undefined, string | null>;
  spec: ColumnType<JsonValue, JsonInput, JsonInput>;
  commit_oid: ColumnType<string | null, string | null | undefined, string | null>;
  enabled: ColumnType<boolean, boolean | undefined, boolean>;
  paused_reason: ColumnType<string | null, string | null | undefined, string | null>;
  paused_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  removed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  owner_user_id: ColumnType<string | null, string | null | undefined, string | null>;
  scope: ColumnType<"org" | "personal", "org" | "personal" | undefined, "org" | "personal">;
}

export interface CoreBillableClaimTable {
  object: string;
  record_id: string;
  invoice_id: string;
  invoice_line_id: string;
  of_object: string;
  of_id: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreBirthdayGuardTable {
  person_id: string;
  birth_day: ColumnType<number | null, number | null | undefined, number | null>;
  birth_month: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface CoreBlobDeletionTable {
  key: string;
  queued_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  attempts: ColumnType<number, number | undefined, number>;
  last_error: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreBuildChangeTable {
  id: string;
  draft_id: ColumnType<string | null, string | null | undefined, string | null>;
  seq: number;
  kind: BuildChangeKind;
  operation: ColumnType<string | null, string | null | undefined, string | null>;
  extension_id: ColumnType<string | null, string | null | undefined, string | null>;
  extension_commit: ColumnType<string | null, string | null | undefined, string | null>;
  product_version: ColumnType<number | null, number | null | undefined, number | null>;
  input: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  result: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  words: string;
  label: string;
  asked_by: string;
  made_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  depends_on: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  state: ColumnType<BuildChangeState, BuildChangeState | undefined, BuildChangeState>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  version_id: ColumnType<number | null, number | null | undefined, number | null>;
  reverse: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
}

export interface CoreBuildDraftTable {
  id: string;
  started_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  started_by: string;
  copy_state: ColumnType<string, string | undefined, string>;
  copy_filled_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  copy_bookmark: ColumnType<string | null, string | null | undefined, string | null>;
  checks: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  publish_lock: ColumnType<string | null, string | null | undefined, string | null>;
  publish_locked_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  going_back_to: ColumnType<number | null, number | null | undefined, number | null>;
  copy_ids: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  samples: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
}

export interface CoreBuildVersionTable {
  number: Generated<number>;
  published_by: string;
  published_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  changes: number;
  product: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  went_back_to: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface CoreBuildWouldSendTable {
  id: string;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
  target: string;
  method: string;
  words: string;
}

export interface CoreCapacityTable {
  object_type: string;
  record_id: string;
  places: ColumnType<number | null, number | null | undefined, number | null>;
  held: ColumnType<number, number | undefined, number>;
  taken: ColumnType<number, number | undefined, number>;
  pool_object_type: ColumnType<string | null, string | null | undefined, string | null>;
  pool_record_id: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  sold_from: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreCapacityClaimTable {
  id: string;
  object_type: string;
  record_id: string;
  pool_object_type: ColumnType<string | null, string | null | undefined, string | null>;
  pool_record_id: ColumnType<string | null, string | null | undefined, string | null>;
  quantity: number;
  state: ColumnType<CapacityClaimState, CapacityClaimState | undefined, CapacityClaimState>;
  for_type: string;
  for_id: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  confirmed_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  released_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreChangeSetTable {
  id: string;
  title: ColumnType<string | null, string | null | undefined, string | null>;
  session_id: ColumnType<string | null, string | null | undefined, string | null>;
  client_id: ColumnType<string | null, string | null | undefined, string | null>;
  client_name: ColumnType<string | null, string | null | undefined, string | null>;
  user_id: string;
  actor: StaffActor;
  origin: ColumnType<JsonValue, JsonInput, JsonInput>;
  explicit: ColumnType<boolean, boolean | undefined, boolean>;
  state: ColumnType<ChangeSetState, ChangeSetState | undefined, ChangeSetState>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  committed_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  closed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreChecklistTable {
  id: string;
  name: string;
  purpose: ColumnType<string | null, string | null | undefined, string | null>;
  active: ColumnType<boolean, boolean | undefined, boolean>;
  version: ColumnType<number, number | undefined, number>;
  created_by: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: string;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  days: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  due_by: ColumnType<TimeOfDay | null, TimeOfDay | null | undefined, TimeOfDay | null>;
  doers_kind: ColumnType<
    "staff" | "role" | "grant" | null,
    "staff" | "role" | "grant" | null | undefined,
    "staff" | "role" | "grant" | null
  >;
  doers_value: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreChecklistNoteTable {
  id: string;
  run_id: string;
  text: string;
  written_by: string;
  written_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreChecklistRunTable {
  id: string;
  object_type: string;
  record_id: string;
  checklist_id: string;
  version: number;
  name: string;
  steps: ColumnType<JsonValue, JsonInput, JsonInput>;
  account_id: ColumnType<string | null, string | null | undefined, string | null>;
  opens: number;
  closes: number;
  state: "open" | "done" | "missed" | "cancelled";
  made_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  ended_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  ended_by: ColumnType<string | null, string | null | undefined, string | null>;
  closed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  closed_by: ColumnType<string | null, string | null | undefined, string | null>;
  closed_why: ColumnType<string | null, string | null | undefined, string | null>;
  missed_steps: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  doers_kind: ColumnType<
    "staff" | "role" | "grant" | null,
    "staff" | "role" | "grant" | null | undefined,
    "staff" | "role" | "grant" | null
  >;
  doers_value: ColumnType<string | null, string | null | undefined, string | null>;
  due_at: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface CoreChecklistStepTable {
  checklist_id: string;
  position: number;
  text: string;
  required: ColumnType<boolean, boolean | undefined, boolean>;
  asks_note: ColumnType<boolean, boolean | undefined, boolean>;
}

export interface CoreChecklistTickTable {
  id: string;
  run_id: string;
  position: number;
  state: "done" | "not_done" | "cleared";
  why: ColumnType<string | null, string | null | undefined, string | null>;
  note: ColumnType<string | null, string | null | undefined, string | null>;
  ticked_by: string;
  ticked_for: string;
  on_behalf: boolean;
  on_behalf_why: ColumnType<string | null, string | null | undefined, string | null>;
  ticked_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreClientGuardTable {
  object_type: string;
  record_id: string;
  clashes: number;
}

/** Migration 2330 (ADR 2131): a limit judged in a write's own batch. No row is ever kept. */
export interface CoreLimitGuardTable {
  object_type: string;
  record_id: string;
  rule: string;
  most: number;
  others: number;
}

export interface CoreAssistantMessageTable {
  user_id: string;
  seq: ColumnType<number, number, number>;
  turn: ColumnType<number, number, number>;
  role: string;
  via: string;
  parts: ColumnType<JsonValue, JsonInput, JsonInput>;
  playout: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  search_text: ColumnType<string | null, string | null | undefined, string | null>;
  words: ColumnType<string, never, never>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  deleted_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreAgentJobWorkTable {
  job_id: string;
  phase: string;
  spec: ColumnType<JsonValue, JsonInput, JsonInput>;
  usage: ColumnType<JsonValue, JsonInput, JsonInput>;
  grant_usage: ColumnType<JsonValue, JsonInput, JsonInput>;
  filled: ColumnType<number, number | undefined, number>;
  lease: ColumnType<string | null, string | null | undefined, string | null>;
  lease_expires_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  awaited_until: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreAgentJobMessageTable {
  job_id: string;
  seq: ColumnType<number, number, number>;
  message: ColumnType<JsonValue, JsonInput, JsonInput>;
}

export interface CoreAssistantTurnTable {
  user_id: string;
  turn: ColumnType<number, number, number>;
  status: string;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  model: ColumnType<string | null, string | null | undefined, string | null>;
  prefix_hash: ColumnType<string | null, string | null | undefined, string | null>;
  started_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  finished_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreAssistantMetaTable {
  user_id: string;
  key: string;
  value: string;
}

export interface CoreAssistantTurnEventTable {
  user_id: string;
  turn: ColumnType<number, number, number>;
  seq: ColumnType<number, number, number>;
  event: ColumnType<JsonValue, JsonInput, JsonInput>;
}

export interface CoreBuildMessageTable {
  seq: ColumnType<number, number, number>;
  turn: ColumnType<number, number, number>;
  role: string;
  via: string;
  parts: ColumnType<JsonValue, JsonInput, JsonInput>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  deleted_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreBuildTurnTable {
  turn: ColumnType<number, number, number>;
  status: string;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  by_user: string;
  by_name: string;
  pointed: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  checklist: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  started_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  finished_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreBuildNoticeTable {
  month: string;
  said_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreCodeModeLeaseTable {
  user_id: string;
  token: string;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

/**
 * Migration 1760 (stage 71 step 3): a record's embedding for search by meaning (core's
 * pgvectorStore). `embedding` is pgvector's `vector(512)`, read and written
 * as its text form (`[0.1,0.2,…]`). Made only where the server has pgvector.
 */
export interface CoreVectorsTable {
  vector_id: string;
  object_type: string;
  record_id: string;
  embedding: string;
}

export interface CoreOAuthKvTable {
  key: string;
  value: string;
  metadata: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  expires_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreConnectedAppTable {
  id: string;
  user_id: string;
  client_id: string;
  client_name: string;
  client_uri: ColumnType<string | null, string | null | undefined, string | null>;
  redirect_host: ColumnType<string | null, string | null | undefined, string | null>;
  scopes: ColumnType<JsonValue, JsonInput, JsonInput>;
  grant_id: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  last_used_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  revoked_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  revoked_by: ColumnType<string | null, string | null | undefined, string | null>;
  revoke_reason: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreContactChoiceTable {
  seq: Generated<number>;
  id: string;
  person_id: string;
  channel: "email" | "text" | "push";
  scope: string;
  value: "on" | "off" | "yes" | "no";
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
  how:
    | "member"
    | "staff_on_request"
    | "staff_from_paper"
    | "form"
    | "checkout"
    | "stop_link"
    | "stop_reply"
    | "start_reply"
    | "import"
    | "merge";
  by_id: ColumnType<string | null, string | null | undefined, string | null>;
  reason: ColumnType<string | null, string | null | undefined, string | null>;
  wording: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreContactStopTokenTable {
  token_hash: string;
  person_id: string;
  channel: "email" | "text" | "push";
  scope: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreContactSuppressionTable {
  channel: "email" | "text";
  value_hash: string;
  how: "stop_reply" | "provider_unsubscribed";
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreContentGenerationTable {
  object_type: string;
  generation: ColumnType<number, number | undefined, number>;
  epoch: string;
  changed_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreConversationTable {
  id: string;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  sender_address: ColumnType<string | null, string | null | undefined, string | null>;
  sender_hash: ColumnType<string | null, string | null | undefined, string | null>;
  channel: "email" | "chat";
  inbox_address: ColumnType<string | null, string | null | undefined, string | null>;
  subject: ColumnType<string | null, string | null | undefined, string | null>;
  status: ColumnType<
    "open" | "waiting" | "closed",
    "open" | "waiting" | "closed" | undefined,
    "open" | "waiting" | "closed"
  >;
  assignee_id: ColumnType<string | null, string | null | undefined, string | null>;
  category: ColumnType<string | null, string | null | undefined, string | null>;
  about_object: ColumnType<string | null, string | null | undefined, string | null>;
  about_id: ColumnType<string | null, string | null | undefined, string | null>;
  private_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  private_by: ColumnType<string | null, string | null | undefined, string | null>;
  sender_unverified: ColumnType<boolean, boolean | undefined, boolean>;
  opened_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  last_inbound_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  last_reply_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  first_reply_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  reply_due_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  snoozed_until: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  closed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  closed_by: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  version: ColumnType<number, number | undefined, number>;
}

export interface CoreCreditNoteTable {
  id: string;
  state: ColumnType<"draft" | "issued", "draft" | "issued" | undefined, "draft" | "issued">;
  number: ColumnType<string | null, string | null | undefined, string | null>;
  number_seq: ColumnType<number | null, number | null | undefined, number | null>;
  invoice_id: string;
  currency: string;
  tax_mode: "exclusive" | "inclusive";
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  organisation_id: ColumnType<string | null, string | null | undefined, string | null>;
  bill_to_name: ColumnType<string | null, string | null | undefined, string | null>;
  bill_to_address: ColumnType<string | null, string | null | undefined, string | null>;
  bill_to_tax_number: ColumnType<string | null, string | null | undefined, string | null>;
  bill_to_email: ColumnType<string | null, string | null | undefined, string | null>;
  reason: ColumnType<string | null, string | null | undefined, string | null>;
  settle: ColumnType<
    "reduce" | "refund" | "both",
    "reduce" | "refund" | "both" | undefined,
    "reduce" | "refund" | "both"
  >;
  issued_on: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  issued_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  net_total: ColumnType<number, number | undefined, number>;
  tax_total: ColumnType<number, number | undefined, number>;
  total: ColumnType<number, number | undefined, number>;
  tax_by_rate: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  business: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: string;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: string;
  version: ColumnType<number, number | undefined, number>;
}

export interface CoreCreditNoteLineTable {
  id: string;
  credit_note_id: string;
  position: number;
  description: string;
  quantity_milli: number;
  unit: ColumnType<string | null, string | null | undefined, string | null>;
  unit_price: number;
  tax_key: ColumnType<string | null, string | null | undefined, string | null>;
  tax_label: ColumnType<string | null, string | null | undefined, string | null>;
  tax_rate: ColumnType<number, number | undefined, number>;
  line_net: number;
  line_tax: number;
  line_total: number;
  credits_line_id: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreCreditNoteRefundTable {
  id: string;
  credit_note_id: string;
  order_id: string;
  provider: string;
  payment_ref: string;
  method: "provider" | "recorded";
  amount: number;
  refund_id: ColumnType<string | null, string | null | undefined, string | null>;
  paid_back_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  attempt: ColumnType<number, number | undefined, number>;
  confirmed_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreCustomerTable {
  id: string;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  email: string;
  email_verified: ColumnType<boolean, boolean | undefined, boolean>;
  status: ColumnType<CustomerStatus, CustomerStatus | undefined, CustomerStatus>;
  link_state: ColumnType<CustomerLinkState, CustomerLinkState | undefined, CustomerLinkState>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  last_sign_in_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
}

export interface CoreCustomerEmailChangeTable {
  id: string;
  customer_id: string;
  new_email: string;
  new_mailbox: string;
  old_email: string;
  started_by: string;
  code_hash: string;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  tries_left: ColumnType<number, number | undefined, number>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  confirmed_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  ended_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  end_reason: ColumnType<
    CustomerEmailChangeEnd | null,
    CustomerEmailChangeEnd | null | undefined,
    CustomerEmailChangeEnd | null
  >;
}

export interface CoreCustomerFeedTable {
  customer_id: string;
  token_hash: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreCustomerInviteTable {
  email: string;
  invited_by: string;
  invited_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreCustomerSessionTable {
  id: string;
  customer_id: string;
  token: string;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreCustomerVerificationTable {
  id: string;
  identifier: string;
  value: string;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreDashboardsTable {
  id: string;
  owner_id: string;
  title: string;
  description: ColumnType<string | null, string | null | undefined, string | null>;
  shared: ColumnType<boolean, boolean | undefined, boolean>;
  spec: ColumnType<JsonValue, JsonInput, JsonInput>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreDemoJobTable {
  dataset: string;
  anchor: string;
  timezone: string;
  currency: string;
  seed: number;
  cursor: ColumnType<number, number | undefined, number>;
  total: number;
  started_by: string;
  started_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  finished_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreDemoRecordsTable {
  dataset: string;
  step_key: string;
  object_type: string;
  record_id: string;
  position: number;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreDeviceTable {
  id: string;
  name: string;
  use: "signing" | "role" | "till" | "screen";
  role: ColumnType<string | null, string | null | undefined, string | null>;
  enrolled_by: string;
  enrolled_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  enrol_code_hash: ColumnType<string | null, string | null | undefined, string | null>;
  enrol_expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  claimed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  credential_hash: ColumnType<string | null, string | null | undefined, string | null>;
  pending_credential_hash: ColumnType<string | null, string | null | undefined, string | null>;
  previous_credential_hash: ColumnType<string | null, string | null | undefined, string | null>;
  rotated_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  last_seen_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  claim_user_agent: ColumnType<string | null, string | null | undefined, string | null>;
  claim_address: ColumnType<string | null, string | null | undefined, string | null>;
  last_user_agent: ColumnType<string | null, string | null | undefined, string | null>;
  last_address: ColumnType<string | null, string | null | undefined, string | null>;
  flags: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  bad_codes: ColumnType<number, number | undefined, number>;
  bad_codes_since: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  locked_until: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  revoked_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  revoked_by: ColumnType<string | null, string | null | undefined, string | null>;
  revoke_reason: ColumnType<
    "admin" | "clone" | "lapsed" | null,
    "admin" | "clone" | "lapsed" | null | undefined,
    "admin" | "clone" | "lapsed" | null
  >;
  showing_view: ColumnType<string | null, string | null | undefined, string | null>;
  showing_args: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  showing_by: ColumnType<string | null, string | null | undefined, string | null>;
  showing_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  over_view: ColumnType<string | null, string | null | undefined, string | null>;
  over_args: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  over_by: ColumnType<string | null, string | null | undefined, string | null>;
  over_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreDeviceGuardTable {
  device_id: string;
  credential_hash: string;
}

export interface CoreDeviceSessionTable {
  id: string;
  audience: "staff" | "customer";
  user_id: ColumnType<string | null, string | null | undefined, string | null>;
  customer_id: ColumnType<string | null, string | null | undefined, string | null>;
  device_name: string;
  access_hash: string;
  access_expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  refresh_hash: string;
  used_refresh_hashes: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  last_used_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  previous_refresh_hash: ColumnType<string | null, string | null | undefined, string | null>;
  previous_rotated_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  successor_sealed: ColumnType<string | null, string | null | undefined, string | null>;
  grace_answered_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
}

export interface CoreDiscountUseTable {
  id: string;
  discount_object: string;
  discount_id: string;
  code_object: ColumnType<string | null, string | null | undefined, string | null>;
  code_id: ColumnType<string | null, string | null | undefined, string | null>;
  kind: "code" | "automatic";
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  order_id: string;
  state: "held" | "used" | "released";
  amount: number;
  max_uses: ColumnType<number | null, number | null | undefined, number | null>;
  max_per_person: ColumnType<number | null, number | null | undefined, number | null>;
  code_max_uses: ColumnType<number | null, number | null | undefined, number | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreDocumentCounterTable {
  series: "quote" | "invoice" | "credit_note";
  prefix: string;
  next_number: number;
  version: ColumnType<number, number | undefined, number>;
  updated_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreDuplicatePairTable {
  object: "person" | "organisation";
  a_id: string;
  b_id: string;
  rules: ColumnType<JsonValue, JsonInput, JsonInput>;
  details: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  status: ColumnType<
    "open" | "dismissed" | "merged",
    "open" | "dismissed" | "merged" | undefined,
    "open" | "dismissed" | "merged"
  >;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  decided_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  decided_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreEmailConfirmationTable {
  user_id: string;
  email: string;
  code_hash: string;
  attempts: ColumnType<number, number | undefined, number>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreEmbeddingTable {
  object_type: string;
  record_id: string;
  vector_id: string;
  text_hash: string;
  model: string;
  embedded_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreEmbeddingQueueTable {
  object_type: string;
  record_id: string;
  queued_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  attempts: ColumnType<number, number | undefined, number>;
}

export interface CoreEntitlementsTable {
  key: string;
  value: ColumnType<JsonValue, JsonInput, JsonInput>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreEraseRequestTable {
  id: string;
  person_id: string;
  customer_id: ColumnType<string | null, string | null | undefined, string | null>;
  requested_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  due_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  status: ColumnType<EraseRequestStatus, EraseRequestStatus | undefined, EraseRequestStatus>;
  decline_reason: ColumnType<string | null, string | null | undefined, string | null>;
  closed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  closed_by: ColumnType<string | null, string | null | undefined, string | null>;
  last_notified_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
}

export interface CoreErasedAddressTable {
  hash: string;
  object_type: "person" | "organisation";
  erased_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  erased_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreExtensionFieldsTable {
  id: Generated<number>;
  extension_id: string;
  object: string;
  local_name: string;
  name: string;
  table_name: string;
  column_name: ColumnType<string | null, string | null | undefined, string | null>;
  type: string;
  definition: ColumnType<JsonValue, JsonInput, JsonInput>;
  status: ExtensionSchemaStatus;
  hidden_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreExtensionKvTable {
  extension_id: string;
  key: string;
  value: ColumnType<JsonValue, JsonInput, JsonInput>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreExtensionObjectsTable {
  name: string;
  extension_id: string;
  local_name: string;
  table_name: string;
  status: ExtensionSchemaStatus;
  hidden_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  definition: ColumnType<JsonValue, JsonInput, JsonInput>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreExtensionProposalsTable {
  action_id: string;
  extension_id: string;
  commit_oid: string;
  base_commit: ColumnType<string | null, string | null | undefined, string | null>;
  source: "shipped" | "runtime";
  version: string;
  message: string;
  diff: ColumnType<JsonValue, JsonInput, JsonInput>;
  impact: ColumnType<JsonValue, JsonInput, JsonInput>;
  check_result: ColumnType<JsonValue, JsonInput, JsonInput>;
  ai_summary: ColumnType<string | null, string | null | undefined, string | null>;
  ai_model: ColumnType<string | null, string | null | undefined, string | null>;
  created_by: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  intent_check: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
}

export interface CoreExtensionRunsTable {
  id: string;
  extension_id: string;
  commit_oid: ColumnType<string | null, string | null | undefined, string | null>;
  kind: "tool" | "manifest" | "automation";
  name: ColumnType<string | null, string | null | undefined, string | null>;
  actor: ColumnType<string | null, string | null | undefined, string | null>;
  user_id: ColumnType<string | null, string | null | undefined, string | null>;
  started_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  duration_ms: number;
  outcome: "ok" | "error" | "timeout";
  error: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  logs: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  operations: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  /** Migration 1765 (stage 69): the sandbox's numbers for the run. */
  sandbox_cold: ColumnType<boolean | null, boolean | null | undefined, boolean | null>;
  sandbox_init_ms: ColumnType<number | null, number | null | undefined, number | null>;
  sandbox_memory_mb: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface CoreExtensionSettingsTable {
  extension_id: string;
  value: ColumnType<JsonValue, JsonInput, JsonInput>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreExtensionVersionsTable {
  extension_id: string;
  commit_oid: string;
  version: string;
  manifest: ColumnType<JsonValue, JsonInput, JsonInput>;
  installed_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  installed_by: ColumnType<string | null, string | null | undefined, string | null>;
}

/** An extension in the workspace (migration 1750, stage 68 step 3): its head and flags. */
export interface CoreExtensionSourceTable {
  extension_id: string;
  head: string | null;
  changed: ColumnType<boolean, boolean | undefined, boolean>;
  ejected_at: ColumnType<Instant | null, string | Date | null | undefined, string | Date | null>;
  shipped_hash: string | null;
  shipped_commit: string | null;
  revision: Generated<number>;
}

/** A file's text by its content hash (migration 1750). */
export interface CoreExtensionBlobTable {
  hash: string;
  text: string;
}

/** A version of an extension's source (migration 1750). */
export interface CoreExtensionVersionTable {
  extension_id: string;
  version_id: string;
  parent: string | null;
  seq: number;
  message: string;
  author_name: string;
  author_email: string;
  at: ColumnType<Instant, string | Date, string | Date>;
  /** Path to content hash. */
  files: ColumnType<Record<string, string>, string, string>;
  source_hash: string;
}

/** The working copy of an extension, a row per file (migration 1750). */
export interface CoreExtensionWorkingTable {
  extension_id: string;
  path: string;
  text: string;
}

/** A build by build key, the newest 200 kept (migration 1750). */
export interface CoreExtensionBuildTable {
  key: string;
  build: ColumnType<unknown, string, string>;
  stored_at: ColumnType<Instant, string | Date | undefined, string | Date>;
}

/** A proposal's AI summary by (extension, version, base) (migration 1750). */
export interface CoreExtensionSummaryTable {
  extension_id: string;
  version_id: string;
  base: string;
  text: string;
  model: string;
}

export interface CoreExtensionsTable {
  id: string;
  source: ExtensionSource;
  status: ExtensionStatus;
  status_reason: ColumnType<string | null, string | null | undefined, string | null>;
  version: string;
  commit_oid: string;
  last_good_commit: ColumnType<string | null, string | null | undefined, string | null>;
  manifest: ColumnType<JsonValue, JsonInput, JsonInput>;
  failure_count: ColumnType<number, number | undefined, number>;
  user_id: string;
  installed_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  installed_by: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  declared: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  features: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  parts_on: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
}

export interface CoreFieldOptionsTable {
  object_type: string;
  field: string;
  options: ColumnType<JsonValue, JsonInput, JsonInput>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: string;
}

export interface CoreFinanceCountedTable {
  source_kind: string;
  source_id: string;
  period_id: string;
  month: string;
}

export interface CoreFinanceEntryTable {
  period_id: string;
  entry_key: string;
  n: number;
  kind: "day" | "payout" | "held" | "late";
  date: CalendarDate;
  belongs_to: ColumnType<string | null, string | null | undefined, string | null>;
  fingerprint: string;
}

export interface CoreFinanceEntryLineTable {
  period_id: string;
  entry_key: string;
  n: number;
  heading: string;
  side: "debit" | "credit";
  amount: number;
  tax_code: ColumnType<string | null, string | null | undefined, string | null>;
  tax_country: ColumnType<string | null, string | null | undefined, string | null>;
  method: ColumnType<string | null, string | null | undefined, string | null>;
  category: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreFinanceGuardTable {
  expected: number;
  actual: number;
}

export interface CoreFinancePeriodTable {
  id: string;
  month: string;
  start_date: CalendarDate;
  end_date: CalendarDate;
  zone: string;
  starts: number;
  ends: number;
  version: number;
  state: "closing" | "closed" | "reopened";
  closed_by: string;
  closed_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  entry_count: number;
  line_count: number;
  row_count: number;
  reopened_by: ColumnType<string | null, string | null | undefined, string | null>;
  reopened_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  reopen_reason: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreFinanceRowTable {
  period_id: string;
  report: "sales" | "tax" | "refunds" | "payouts" | "owed" | "held" | "unearned" | "members";
  n: number;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  name: ColumnType<string | null, string | null | undefined, string | null>;
  email: ColumnType<string | null, string | null | undefined, string | null>;
  data: ColumnType<JsonValue, JsonInput, JsonInput>;
}

export interface CoreIdempotencyClaimTable {
  scope: string;
  idempotency_key: string;
  operation: string;
  input_hash: string;
  claim: string;
  claimed_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreIdempotencyKeyTable {
  scope: string;
  idempotency_key: string;
  operation: string;
  input_hash: string;
  claim: string;
  status: ColumnType<number | null, number | null | undefined, number | null>;
  response: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreIdentifyLockoutTable {
  device_id: string;
  entry: "name" | "code";
  window_started_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  failures: number;
  locked_until: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
}

export interface CoreImportKeyTable {
  object_type: string;
  import_key: string;
  record_id: string;
  written: ColumnType<JsonValue, JsonInput, JsonInput>;
  imported_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  imported_by: string;
}

export interface CoreInstallTable {
  key: string;
  value: ColumnType<JsonValue, JsonInput, JsonInput>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreIntakeLinkTable {
  id: string;
  person_id: string;
  form_object: string;
  form_id: ColumnType<string | null, string | null | undefined, string | null>;
  record_object: ColumnType<string | null, string | null | undefined, string | null>;
  record_id: ColumnType<string | null, string | null | undefined, string | null>;
  made_for: string;
  once_days: ColumnType<number | null, number | null | undefined, number | null>;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  used_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  submission_id: ColumnType<string | null, string | null | undefined, string | null>;
  used_by: ColumnType<string | null, string | null | undefined, string | null>;
  used_with: ColumnType<
    "email" | "account" | null,
    "email" | "account" | null | undefined,
    "email" | "account" | null
  >;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreIntakeLinkTokenTable {
  token_hash: string;
  link_id: string;
  sent_to: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreIntegrationConnectionTable {
  id: string;
  vendor: string;
  scope: ConnectionScope;
  owner_user_id: string;
  title: string;
  account_label: ColumnType<string | null, string | null | undefined, string | null>;
  sharing_level: ColumnType<SharingLevel, SharingLevel | undefined, SharingLevel>;
  status: ColumnType<ConnectionStatus, ConnectionStatus | undefined, ConnectionStatus>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  resources: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  sync: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  connected_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  disconnected_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  last_sync_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
}

export interface CoreIntegrationEventTable {
  id: string;
  source: "webhook" | "sync";
  connection_id: ColumnType<string | null, string | null | undefined, string | null>;
  type: string;
  external_id: ColumnType<string | null, string | null | undefined, string | null>;
  payload: ColumnType<JsonValue, JsonInput, JsonInput>;
  occurred_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  consumed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreIntegrationVendorTable {
  vendor: string;
  enabled: ColumnType<boolean, boolean | undefined, boolean>;
  mode: ColumnType<
    "off" | "optional" | "on" | null,
    "off" | "optional" | "on" | null | undefined,
    "off" | "optional" | "on" | null
  >;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreInvoiceTable {
  id: string;
  state: ColumnType<
    "draft" | "issued" | "sent" | "part_paid" | "paid" | "credited" | "void",
    "draft" | "issued" | "sent" | "part_paid" | "paid" | "credited" | "void" | undefined,
    "draft" | "issued" | "sent" | "part_paid" | "paid" | "credited" | "void"
  >;
  kind: ColumnType<
    "standard" | "deposit" | "final",
    "standard" | "deposit" | "final" | undefined,
    "standard" | "deposit" | "final"
  >;
  number: ColumnType<string | null, string | null | undefined, string | null>;
  number_seq: ColumnType<number | null, number | null | undefined, number | null>;
  currency: string;
  tax_mode: "exclusive" | "inclusive";
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  organisation_id: ColumnType<string | null, string | null | undefined, string | null>;
  bill_to_name: ColumnType<string | null, string | null | undefined, string | null>;
  bill_to_address: ColumnType<string | null, string | null | undefined, string | null>;
  bill_to_tax_number: ColumnType<string | null, string | null | undefined, string | null>;
  bill_to_email: ColumnType<string | null, string | null | undefined, string | null>;
  site_address: ColumnType<string | null, string | null | undefined, string | null>;
  about_object: ColumnType<string | null, string | null | undefined, string | null>;
  about_id: ColumnType<string | null, string | null | undefined, string | null>;
  title: ColumnType<string | null, string | null | undefined, string | null>;
  notes: ColumnType<string | null, string | null | undefined, string | null>;
  quote_id: ColumnType<string | null, string | null | undefined, string | null>;
  order_id: ColumnType<string | null, string | null | undefined, string | null>;
  payment_terms_days: number;
  issued_on: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  due_on: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  issued_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  sent_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  allow_part_payments: ColumnType<boolean, boolean | undefined, boolean>;
  reminders_paused: ColumnType<boolean, boolean | undefined, boolean>;
  reminders_paused_reason: ColumnType<string | null, string | null | undefined, string | null>;
  net_total: ColumnType<number, number | undefined, number>;
  tax_total: ColumnType<number, number | undefined, number>;
  total: ColumnType<number, number | undefined, number>;
  tax_by_rate: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  business: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: string;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: string;
  version: ColumnType<number, number | undefined, number>;
}

export interface CoreInvoiceEventTable {
  seq: Generated<number>;
  document_kind: "quote" | "invoice" | "credit_note";
  document_id: string;
  invoice_id: ColumnType<string | null, string | null | undefined, string | null>;
  event:
    | "issued"
    | "sent"
    | "payment_applied"
    | "payment_reversed"
    | "credited"
    | "refund_confirmed"
    | "paid_back"
    | "voided";
  payment_id: ColumnType<string | null, string | null | undefined, string | null>;
  method: ColumnType<string | null, string | null | undefined, string | null>;
  amount: ColumnType<number | null, number | null | undefined, number | null>;
  currency: ColumnType<string | null, string | null | undefined, string | null>;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
  by_user: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreInvoiceLineTable {
  id: string;
  invoice_id: string;
  position: number;
  description: string;
  quantity_milli: number;
  unit: ColumnType<string | null, string | null | undefined, string | null>;
  unit_price: number;
  tax_key: ColumnType<string | null, string | null | undefined, string | null>;
  tax_label: ColumnType<string | null, string | null | undefined, string | null>;
  tax_rate: ColumnType<number, number | undefined, number>;
  discount_kind: ColumnType<
    "amount" | "percent" | null,
    "amount" | "percent" | null | undefined,
    "amount" | "percent" | null
  >;
  discount_value: ColumnType<number | null, number | null | undefined, number | null>;
  discount_reason: ColumnType<string | null, string | null | undefined, string | null>;
  discount: ColumnType<number, number | undefined, number>;
  line_net: number;
  line_tax: number;
  line_total: number;
  source: "record" | "custom" | "deduction";
  source_object: ColumnType<string | null, string | null | undefined, string | null>;
  source_id: ColumnType<string | null, string | null | undefined, string | null>;
  source_category: ColumnType<string | null, string | null | undefined, string | null>;
  source_price: ColumnType<number | null, number | null | undefined, number | null>;
  deducts_invoice_id: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreJobChangeSuggestionTable {
  id: string;
  person_id: string;
  signal: "bounce" | "signature" | "domain";
  dedupe_key: string;
  evidence: ColumnType<JsonValue, JsonInput, JsonInput>;
  proposal: ColumnType<JsonValue, JsonInput, JsonInput>;
  status: ColumnType<
    "open" | "applied" | "dismissed",
    "open" | "applied" | "dismissed" | undefined,
    "open" | "applied" | "dismissed"
  >;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  decided_by: ColumnType<string | null, string | null | undefined, string | null>;
  decided_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreJourneyTable {
  id: string;
  name: string;
  kind: "service" | "promotional";
  status: ColumnType<
    "draft" | "live" | "paused" | "archived",
    "draft" | "live" | "paused" | "archived" | undefined,
    "draft" | "live" | "paused" | "archived"
  >;
  owner_id: ColumnType<string | null, string | null | undefined, string | null>;
  draft: ColumnType<JsonValue, JsonInput, JsonInput>;
  draft_rev: ColumnType<number, number | undefined, number>;
  draft_updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  draft_updated_by: string;
  draft_updated_via: ColumnType<string, string | undefined, string>;
  draft_ai: ColumnType<boolean, boolean | undefined, boolean>;
  current_version_id: ColumnType<string | null, string | null | undefined, string | null>;
  starter: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: string;
  status_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  status_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreJourneyEntryTable {
  id: string;
  journey_id: string;
  version_id: string;
  person_id: string;
  state: ColumnType<
    "active" | "waiting" | "held" | "finished" | "stopped",
    "active" | "waiting" | "held" | "finished" | "stopped" | undefined,
    "active" | "waiting" | "held" | "finished" | "stopped"
  >;
  step: string;
  next_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  entered_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  entered_by: "signal" | "scan" | "birthday" | "person";
  entered_by_user: ColumnType<string | null, string | null | undefined, string | null>;
  cause_standing: "person" | "host" | "ai";
  cause_record: ColumnType<string | null, string | null | undefined, string | null>;
  ended_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  stopped_by: ColumnType<string | null, string | null | undefined, string | null>;
  stop_reason: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreJourneyStepLogTable {
  id: string;
  entry_id: string;
  step: string;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
  what:
    | "entered"
    | "sent"
    | "held"
    | "skipped"
    | "waited"
    | "branch"
    | "task"
    | "finished"
    | "stopped"
    | "moved";
  detail: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
}

export interface CoreJourneyVersionTable {
  id: string;
  journey_id: string;
  number: number;
  definition: ColumnType<JsonValue, JsonInput, JsonInput>;
  summary: string;
  hash: string;
  draft_rev: number;
  drafted_by: "person" | "assistant";
  published_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  published_by: string;
  requested_by: ColumnType<string | null, string | null | undefined, string | null>;
  requested_via: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreJudgeUsageTable {
  day: CalendarDate;
  placement: string;
  calls: ColumnType<number, number | undefined, number>;
  input_tokens: ColumnType<number, number | undefined, number>;
}

export interface CoreLeaveBalanceEntryTable {
  id: string;
  account_id: string;
  type_id: string;
  amount: number;
  why: "set" | "adjust" | "approved" | "cancelled";
  request_id: ColumnType<string | null, string | null | undefined, string | null>;
  note: ColumnType<string | null, string | null | undefined, string | null>;
  made_by: string;
  made_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreLeaveDayTable {
  request_id: string;
  date: CalendarDate;
  asked: number;
  approved: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface CoreLeaveRequestTable {
  id: string;
  account_id: string;
  type_id: string;
  start_date: CalendarDate;
  end_date: CalendarDate;
  start_time: ColumnType<TimeOfDay | null, TimeOfDay | null | undefined, TimeOfDay | null>;
  end_time: ColumnType<TimeOfDay | null, TimeOfDay | null | undefined, TimeOfDay | null>;
  zone: string;
  starts_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  ends_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  state: "requested" | "approved" | "declined" | "cancelled";
  note: ColumnType<string | null, string | null | undefined, string | null>;
  asked_by: string;
  asked_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  decided_by: ColumnType<string | null, string | null | undefined, string | null>;
  decided_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  why: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreLeaveTypeTable {
  id: string;
  name: string;
  unit: "hours" | "days";
  keeps_balance: boolean;
  below_zero: "warn" | "refuse";
  paid: boolean;
  active: ColumnType<boolean, boolean | undefined, boolean>;
  position: ColumnType<number, number | undefined, number>;
  created_by: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: string;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreLoadGuardTable {
  expected: string;
}

export interface CoreLocationTable {
  id: string;
  name: string;
  short_name: ColumnType<string | null, string | null | undefined, string | null>;
  address: ColumnType<string | null, string | null | undefined, string | null>;
  timezone: string;
  public: ColumnType<boolean, boolean | undefined, boolean>;
  drop_in_price: ColumnType<number | null, number | null | undefined, number | null>;
  state: ColumnType<"open" | "closed", "open" | "closed" | undefined, "open" | "closed">;
  notes: ColumnType<string | null, string | null | undefined, string | null>;
  main: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreVisitTable {
  id: string;
  person_id: string;
  location_id: string;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
  how: "tablet" | "code" | "staff" | "door" | "class";
  by_user: ColumnType<string | null, string | null | undefined, string | null>;
  device_id: ColumnType<string | null, string | null | undefined, string | null>;
  object_type: ColumnType<string | null, string | null | undefined, string | null>;
  record_id: ColumnType<string | null, string | null | undefined, string | null>;
  passed: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  reason: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreDoorTable {
  location_id: string;
  way: ColumnType<"staff" | "code", "staff" | "code" | undefined, "staff" | "code">;
  code_enc: ColumnType<string | null, string | null | undefined, string | null>;
  code_set_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  code_set_by: ColumnType<string | null, string | null | undefined, string | null>;
  remind_weeks: ColumnType<number | null, number | null | undefined, number | null>;
  opens_before: ColumnType<number, number | undefined, number>;
  alone_age: ColumnType<number | null, number | null | undefined, number | null>;
  owing_days: ColumnType<number | null, number | null | undefined, number | null>;
  help_phone: ColumnType<string | null, string | null | undefined, string | null>;
  defibrillator: ColumnType<string | null, string | null | undefined, string | null>;
  first_aid: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreDoorPlanTable {
  location_id: string;
  object_type: string;
  record_id: string;
  gets_in: "open" | "staffed" | "hours" | "bookings" | "never";
  hours: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  alone: ColumnType<boolean, boolean | undefined, boolean>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreDoorEventTable {
  id: string;
  location_id: string;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  device_id: ColumnType<string | null, string | null | undefined, string | null>;
  what: "shown" | "stopped" | "came_in" | "not_found" | "locked";
  reason: ColumnType<string | null, string | null | undefined, string | null>;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
  last_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreLocationHoursTable {
  location_id: string;
  open: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  staffed: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  region: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreSpecialDayTable {
  id: string;
  location_id: string;
  day: CalendarDate;
  name: string;
  open_as: DayAs;
  open_hours: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  staffed_as: DayAs;
  staffed_hours: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  things: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  closures: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreOwnHoursTable {
  object_type: string;
  record_id: string;
  hours: ColumnType<JsonValue, JsonInput, JsonInput>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreMediaTable {
  id: string;
  kind: ColumnType<
    "image" | "video" | "file",
    "image" | "video" | "file" | undefined,
    "image" | "video" | "file"
  >;
  key: ColumnType<string | null, string | null | undefined, string | null>;
  name: string;
  type:
    | "image/jpeg"
    | "image/png"
    | "image/gif"
    | "image/webp"
    | "image/avif"
    | "application/pdf"
    | "video/stream";
  bytes: number;
  width: ColumnType<number | null, number | null | undefined, number | null>;
  height: ColumnType<number | null, number | null | undefined, number | null>;
  alt: ColumnType<string | null, string | null | undefined, string | null>;
  stream_uid: ColumnType<string | null, string | null | undefined, string | null>;
  state: ColumnType<
    "uploading" | "processing" | "ready" | "failed" | null,
    "uploading" | "processing" | "ready" | "failed" | null | undefined,
    "uploading" | "processing" | "ready" | "failed" | null
  >;
  state_reason: ColumnType<string | null, string | null | undefined, string | null>;
  duration: ColumnType<number | null, number | null | undefined, number | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
  deleted_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  deleted_by: ColumnType<string | null, string | null | undefined, string | null>;
  sha256: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreMediaCaptionTable {
  media_id: string;
  language: string;
  label: string;
  generated: ColumnType<boolean, boolean | undefined, boolean>;
  state: "processing" | "ready" | "failed";
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreMemberFileTable {
  id: string;
  use: "shared" | "private" | "profile";
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  customer_id: ColumnType<string | null, string | null | undefined, string | null>;
  user_id: ColumnType<string | null, string | null | undefined, string | null>;
  type: "image/jpeg" | "application/pdf";
  key: string;
  bytes: number;
  width: ColumnType<number | null, number | null | undefined, number | null>;
  height: ColumnType<number | null, number | null | undefined, number | null>;
  small_key: ColumnType<string | null, string | null | undefined, string | null>;
  small_bytes: Generated<number>;
  object_type: ColumnType<string | null, string | null | undefined, string | null>;
  record_id: ColumnType<string | null, string | null | undefined, string | null>;
  field: ColumnType<string | null, string | null | undefined, string | null>;
  attached_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  hidden_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  asked_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  asked_by: ColumnType<string | null, string | null | undefined, string | null>;
  reviewed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreMemberFileDayTable {
  customer_id: string;
  day: string;
  files: number;
}

export interface CoreMemberFileGuardTable {
  rule: string;
  ok: boolean;
}

export interface CoreMemberFileTurnTable {
  account: string;
  day: string;
  tries: number;
  tried_at: string;
  making_at: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreMemoryTable {
  id: string;
  user_id: ColumnType<string | null, string | null | undefined, string | null>;
  kind: "personal" | "shortcut" | "style" | "conditional" | "team";
  text: string;
  condition: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  condition_label: ColumnType<string | null, string | null | undefined, string | null>;
  status: "active" | "proposed" | "paused";
  source_thread_id: ColumnType<string | null, string | null | undefined, string | null>;
  source_message_seq: ColumnType<number | null, number | null | undefined, number | null>;
  checked: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  author_id: ColumnType<string | null, string | null | undefined, string | null>;
  history: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  active_since: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreMemoryRefsTable {
  memory_id: string;
  ref: string;
}

export interface CoreMemorySettingsTable {
  user_id: string;
  paused: ColumnType<boolean, boolean | undefined, boolean>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreMetaTable {
  key: string;
  value: string;
}

export interface CoreNativeHandoffTable {
  code_hash: string;
  user_id: string;
  challenge: string;
  redirect_uri: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreNativeSignInConfirmTable {
  token_hash: string;
  user_id: string;
  redirect_uri: string;
  challenge: string;
  state: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreNoteGuardTable {
  expected: number;
  actual: number;
}

export interface CoreNoteKindTable {
  id: string;
  key: ColumnType<
    "note" | "session" | "sensitive" | "from_client" | null,
    "note" | "session" | "sensitive" | "from_client" | null | undefined,
    "note" | "session" | "sensitive" | "from_client" | null
  >;
  name: string;
  default_level: ColumnType<NoteLevel, NoteLevel | undefined, NoteLevel>;
  lowest_level: ColumnType<NoteLevel, NoteLevel | undefined, NoteLevel>;
  sections: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  files_allowed: ColumnType<boolean, boolean | undefined, boolean>;
  evidence: ColumnType<boolean, boolean | undefined, boolean>;
  retention_years: ColumnType<number | null, number | null | undefined, number | null>;
  active: ColumnType<boolean, boolean | undefined, boolean>;
  position: ColumnType<number, number | undefined, number>;
  created_by: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreNotificationDeliveryTable {
  key: string;
  kind: "notification" | "escalation" | "digest" | "route";
  channel: "email" | "slack" | "inApp";
  user_id: ColumnType<string | null, string | null | undefined, string | null>;
  status: "sending" | "sent" | "pending" | "failed" | "skipped";
  detail: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreNotificationPreferenceTable {
  user_id: string;
  channels: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  digest: ColumnType<boolean, boolean | undefined, boolean>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  digest_in_app: ColumnType<boolean, boolean | undefined, boolean>;
}

export interface CoreNotificationsTable {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: ColumnType<string | null, string | null | undefined, string | null>;
  link: ColumnType<string | null, string | null | undefined, string | null>;
  source: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  dedupe_key: ColumnType<string | null, string | null | undefined, string | null>;
  read_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  human_only: ColumnType<boolean, boolean | undefined, boolean>;
}

export interface CoreOrderTable {
  id: string;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  email: ColumnType<string | null, string | null | undefined, string | null>;
  currency: string;
  total: number;
  paid: ColumnType<number, number | undefined, number>;
  state: ColumnType<OrderState, OrderState | undefined, OrderState>;
  pay: ColumnType<"full" | "deposit", "full" | "deposit" | undefined, "full" | "deposit">;
  deposit: ColumnType<number | null, number | null | undefined, number | null>;
  balance_due_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  expires_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  placed_as: "customer" | "public" | "staff";
  provider: ColumnType<string | null, string | null | undefined, string | null>;
  provider_ref: ColumnType<string | null, string | null | undefined, string | null>;
  access_hash: ColumnType<string | null, string | null | undefined, string | null>;
  access_until: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  paid_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  cancelled_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  refunded_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  version: ColumnType<number, number | undefined, number>;
  refunded: ColumnType<number, number | undefined, number>;
  email_link_hash: ColumnType<string | null, string | null | undefined, string | null>;
  tax_amount: ColumnType<number, number | undefined, number>;
  tax_refunded: ColumnType<number, number | undefined, number>;
  tax_country: ColumnType<string | null, string | null | undefined, string | null>;
  subscription_id: ColumnType<string | null, string | null | undefined, string | null>;
  period_start: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  period_end: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  invoice_ref: ColumnType<string | null, string | null | undefined, string | null>;
  period_flag: ColumnType<
    "paid_less" | "paid_more" | "not_as_agreed" | null,
    "paid_less" | "paid_more" | "not_as_agreed" | null | undefined,
    "paid_less" | "paid_more" | "not_as_agreed" | null
  >;
  provider_paid_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  channel: ColumnType<
    "online" | "in_person" | null,
    "online" | "in_person" | null | undefined,
    "online" | "in_person" | null
  >;
  discount: ColumnType<number, number | undefined, number>;
  invoice_id: ColumnType<string | null, string | null | undefined, string | null>;
  credited: ColumnType<number, number | undefined, number>;
}

export interface CoreOrderAdjustmentTable {
  id: string;
  order_id: string;
  line_id: ColumnType<string | null, string | null | undefined, string | null>;
  kind: "code" | "automatic" | "staff" | "referral" | "prepaid";
  source_object: ColumnType<string | null, string | null | undefined, string | null>;
  source_id: ColumnType<string | null, string | null | undefined, string | null>;
  given_by: ColumnType<string | null, string | null | undefined, string | null>;
  reason: ColumnType<string | null, string | null | undefined, string | null>;
  percent: ColumnType<number | null, number | null | undefined, number | null>;
  amount: number;
  approval: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  removed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  removed_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreStoredValueTable {
  id: string;
  kind: "credit" | "gift_card";
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  currency: string;
  balance: ColumnType<number, number | undefined, number>;
  main: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreStoredValueLotTable {
  id: string;
  stored_value_id: string;
  remaining: number;
  expires_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreStoredValueEntryTable {
  id: string;
  stored_value_id: string;
  lot_id: string;
  kind: "issue" | "hold" | "spend" | "release" | "refund" | "expire" | "void";
  amount: number;
  rule: "staff" | "refund" | "order" | "gift_card" | "bought" | "expired" | "erased" | "reward";
  order_id: ColumnType<string | null, string | null | undefined, string | null>;
  payment_id: ColumnType<string | null, string | null | undefined, string | null>;
  refund_id: ColumnType<string | null, string | null | undefined, string | null>;
  from_id: ColumnType<string | null, string | null | undefined, string | null>;
  expires_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  by_user: ColumnType<string | null, string | null | undefined, string | null>;
  approval: ColumnType<string | null, string | null | undefined, string | null>;
  why: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreGiftCardTable {
  id: string;
  order_id: string;
  amount: number;
  state: "unpaid" | "live" | "void";
  buyer_person_id: ColumnType<string | null, string | null | undefined, string | null>;
  from_name: ColumnType<string | null, string | null | undefined, string | null>;
  to_name: ColumnType<string | null, string | null | undefined, string | null>;
  to_email: ColumnType<string | null, string | null | undefined, string | null>;
  message: ColumnType<string | null, string | null | undefined, string | null>;
  send_on: CalendarDate;
  mail: "none" | "queued" | "sending" | "sent" | "failed" | "cancelled";
  mail_key: ColumnType<string | null, string | null | undefined, string | null>;
  mail_attempts: ColumnType<number, number | undefined, number>;
  mail_next_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  mail_claimed_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  mail_error: ColumnType<string | null, string | null | undefined, string | null>;
  sent_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreGiftCardCodeTable {
  code_hash: string;
  gift_card_id: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  stopped_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreOrderCheckoutTable {
  provider: string;
  ref: string;
  order_id: string;
  amount: number;
  currency: string;
  kind: "full" | "deposit" | "balance" | "part";
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  tax_lines: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  credit: ColumnType<number, number | undefined, number>;
}

export interface CoreOrderDeliveryTable {
  order_id: string;
  line_id: string;
  kind: "post" | "collect" | "here";
  name: ColumnType<string | null, string | null | undefined, string | null>;
  line1: ColumnType<string | null, string | null | undefined, string | null>;
  line2: ColumnType<string | null, string | null | undefined, string | null>;
  city: ColumnType<string | null, string | null | undefined, string | null>;
  region: ColumnType<string | null, string | null | undefined, string | null>;
  postcode: ColumnType<string | null, string | null | undefined, string | null>;
  country: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  erased_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  price: ColumnType<number | null, number | null | undefined, number | null>;
  free_over: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface CoreOrderGrantTable {
  object_type: string;
  record_id: string;
  order_id: string;
  line_id: string;
  code: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  ends_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreOrderLineTable {
  id: string;
  order_id: string;
  position: number;
  object_type: string;
  record_id: string;
  title: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  tax_amount: ColumnType<number, number | undefined, number>;
  tax_code: ColumnType<string | null, string | null | undefined, string | null>;
  line_discount: ColumnType<number, number | undefined, number>;
  price_id: ColumnType<string | null, string | null | undefined, string | null>;
  lasts_unit: ColumnType<
    "weeks" | "months" | null,
    "weeks" | "months" | null | undefined,
    "weeks" | "months" | null
  >;
  lasts: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface CoreOrderPaymentTable {
  provider: string;
  event_id: string;
  order_id: string;
  amount: number;
  currency: string;
  outcome: "applied" | "mismatch" | "late";
  payment_ref: ColumnType<string | null, string | null | undefined, string | null>;
  received_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  resolved: ColumnType<
    "honoured" | "refunded" | null,
    "honoured" | "refunded" | null | undefined,
    "honoured" | "refunded" | null
  >;
  resolved_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  tax_amount: ColumnType<number | null, number | null | undefined, number | null>;
  tax_country: ColumnType<string | null, string | null | undefined, string | null>;
  invoice_ref: ColumnType<string | null, string | null | undefined, string | null>;
  method: ColumnType<PaymentMethod, PaymentMethod | undefined, PaymentMethod>;
  recorded_kind: ColumnType<
    RecordedKind | null,
    RecordedKind | null | undefined,
    RecordedKind | null
  >;
  recorded_by: ColumnType<string | null, string | null | undefined, string | null>;
  received_on: ColumnType<
    CalendarDate | null,
    CalendarDate | null | undefined,
    CalendarDate | null
  >;
  reference: ColumnType<string | null, string | null | undefined, string | null>;
  voucher_id: ColumnType<string | null, string | null | undefined, string | null>;
  stored_value_id: ColumnType<string | null, string | null | undefined, string | null>;
  reverses: ColumnType<string | null, string | null | undefined, string | null>;
  reason: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreOrderRefundTable {
  id: string;
  order_id: string;
  provider: string;
  payment_ref: ColumnType<string | null, string | null | undefined, string | null>;
  amount: number;
  currency: string;
  reason: ColumnType<string | null, string | null | undefined, string | null>;
  status: "requested" | "confirmed";
  pending_action_id: ColumnType<string | null, string | null | undefined, string | null>;
  requested_by: ColumnType<string | null, string | null | undefined, string | null>;
  requested_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  provider_refund_ref: ColumnType<string | null, string | null | undefined, string | null>;
  event_id: ColumnType<string | null, string | null | undefined, string | null>;
  confirmed_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  tax_amount: ColumnType<number | null, number | null | undefined, number | null>;
  reported_tax: ColumnType<number | null, number | null | undefined, number | null>;
  method: ColumnType<PaymentMethod, PaymentMethod | undefined, PaymentMethod>;
  recorded_kind: ColumnType<
    RecordedKind | null,
    RecordedKind | null | undefined,
    RecordedKind | null
  >;
  reference: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreOrganisationTable {
  id: string;
  name: string;
  website: ColumnType<string | null, string | null | undefined, string | null>;
  industry: ColumnType<string | null, string | null | undefined, string | null>;
  parent_id: ColumnType<string | null, string | null | undefined, string | null>;
  avatar_key: ColumnType<string | null, string | null | undefined, string | null>;
  owner_id: ColumnType<string | null, string | null | undefined, string | null>;
  description: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  deleted_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  deleted_by: ColumnType<string | null, string | null | undefined, string | null>;
  merged_into_id: ColumnType<string | null, string | null | undefined, string | null>;
  name_key: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreOrganisationAddressesTable {
  id: string;
  organisation_id: string;
  label: ColumnType<string | null, string | null | undefined, string | null>;
  line1: ColumnType<string | null, string | null | undefined, string | null>;
  line2: ColumnType<string | null, string | null | undefined, string | null>;
  city: ColumnType<string | null, string | null | undefined, string | null>;
  region: ColumnType<string | null, string | null | undefined, string | null>;
  postal_code: ColumnType<string | null, string | null | undefined, string | null>;
  country: ColumnType<string | null, string | null | undefined, string | null>;
  is_primary: ColumnType<boolean, boolean | undefined, boolean>;
  position: ColumnType<number, number | undefined, number>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreOrganisationDomainsTable {
  id: string;
  organisation_id: string;
  domain: string;
  is_primary: ColumnType<boolean, boolean | undefined, boolean>;
  position: ColumnType<number, number | undefined, number>;
  live: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreOutboundKindTable {
  tag: string;
  vendor: string;
  label: string;
  auto_approvable: ColumnType<boolean, boolean | undefined, boolean>;
  auto_approve: ColumnType<boolean, boolean | undefined, boolean>;
  first_seen_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreOutsideBookingTable {
  ref: string;
  list_id: string;
  class_ref: string;
  person_ref: string;
  state: "booked" | "waiting" | "attended" | "late_cancelled" | "no_show" | "cancelled";
}

export interface CoreOutsideClassTable {
  ref: string;
  list_id: string;
  class_type_ref: string;
  title: string;
  starts_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  ends_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  location_name: ColumnType<string | null, string | null | undefined, string | null>;
  staff_ref: ColumnType<string | null, string | null | undefined, string | null>;
  places: ColumnType<number | null, number | null | undefined, number | null>;
  booked: number;
  waiting: number;
  cancelled: boolean;
}

export interface CoreOutsideClassTypeTable {
  ref: string;
  list_id: string;
  name: string;
  description: ColumnType<string | null, string | null | undefined, string | null>;
  active: boolean;
}

export interface CoreOutsideListTable {
  id: string;
  kind: "members" | "timetable";
  source: "file";
  exported_on: CalendarDate;
  loaded_by: string;
  loaded_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  row_count: ColumnType<number, number | undefined, number>;
  refused_count: ColumnType<number, number | undefined, number>;
  kept_count: ColumnType<number, number | undefined, number>;
  mapping: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  state: ColumnType<
    "current" | "replaced" | "removed",
    "current" | "replaced" | "removed" | undefined,
    "current" | "replaced" | "removed"
  >;
  ended_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  told_soon_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  told_old_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreOutsideMatchTable {
  kind: "person" | "staff";
  ref: string;
  why: "several_people" | "shared_address" | "no_address";
  candidates: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreOutsideMembershipTable {
  ref: string;
  list_id: string;
  person_ref: string;
  type_ref: string;
  name: string;
  kind: "membership" | "pass";
  status: "live" | "paused" | "ended" | "cancelled";
  from_date: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  until_date: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  uses_total: ColumnType<number | null, number | null | undefined, number | null>;
  uses_left: ColumnType<number | null, number | null | undefined, number | null>;
  renews: boolean;
}

export interface CoreOutsideMembershipTypeTable {
  ref: string;
  list_id: string;
  name: string;
  kind: "membership" | "pass";
  active: boolean;
}

export interface CoreOutsidePersonTable {
  ref: string;
  list_id: string;
  address: ColumnType<string | null, string | null | undefined, string | null>;
  address_folded: ColumnType<string | null, string | null | undefined, string | null>;
  given_name: ColumnType<string | null, string | null | undefined, string | null>;
  family_name: ColumnType<string | null, string | null | undefined, string | null>;
  member_status: "member" | "not_member" | "suspended" | "expired" | "ended" | "declined";
  active: boolean;
  why_kept: "member" | "pass" | "booked" | "staff";
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  link_how: ColumnType<
    "address" | "staff" | null,
    "address" | "staff" | null | undefined,
    "address" | "staff" | null
  >;
  link_by: ColumnType<string | null, string | null | undefined, string | null>;
  link_why: ColumnType<string | null, string | null | undefined, string | null>;
  linked_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreOutsideSettingsTable {
  id: Generated<number>;
  source: ColumnType<"file", "file" | undefined, "file">;
  enabled: ColumnType<boolean, boolean | undefined, boolean>;
  member_types: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  manage_url: ColumnType<string | null, string | null | undefined, string | null>;
  book_url: ColumnType<string | null, string | null | undefined, string | null>;
  largest_age_days: ColumnType<number, number | undefined, number>;
  mappings: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreOutsideStaffTable {
  ref: string;
  list_id: string;
  display_name: string;
  address: ColumnType<string | null, string | null | undefined, string | null>;
  active: boolean;
  user_id: ColumnType<string | null, string | null | undefined, string | null>;
  link_how: ColumnType<
    "address" | "staff" | null,
    "address" | "staff" | null | undefined,
    "address" | "staff" | null
  >;
  link_by: ColumnType<string | null, string | null | undefined, string | null>;
  link_why: ColumnType<string | null, string | null | undefined, string | null>;
  linked_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreOutsideSuppressedTable {
  hash: string;
  kind: "ref" | "address";
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  fingerprint: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreOutsideSuppressedEraseTable {
  hash: string;
  erase_id: string;
  kind: "ref" | "address";
  suppressed: ColumnType<boolean, boolean | undefined, boolean>;
}

export interface CoreOutsideUnlinkedTable {
  kind: "person" | "staff";
  hash: string;
  unlinked_by: string;
  unlinked_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePartyTable {
  id: string;
  object_type: string;
  record_id: string;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  organisation_id: ColumnType<string | null, string | null | undefined, string | null>;
  role: string;
  note: ColumnType<string | null, string | null | undefined, string | null>;
  added_by: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePayLeaveLineTable {
  period_id: string;
  n: number;
  account_id: string;
  name: string;
  email: string;
  request_id: string;
  local_date: CalendarDate;
  type_id: string;
  type_name: string;
  paid: boolean;
  unit: "hours" | "days";
  amount: number;
  approved_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CorePayLineTable {
  period_id: string;
  n: number;
  account_id: string;
  name: string;
  email: string;
  basis: "by_time" | "by_class";
  object_type: string;
  record_id: string;
  kind_object: ColumnType<string | null, string | null | undefined, string | null>;
  kind_record: ColumnType<string | null, string | null | undefined, string | null>;
  kind_name: string;
  title: string;
  place: ColumnType<string | null, string | null | undefined, string | null>;
  starts: number;
  ends: number;
  local_date: CalendarDate;
  local_start: string;
  local_end: string;
  shift_minutes: number;
  before_minutes: number;
  after_minutes: number;
  counted_minutes: number;
  counted: boolean;
  not_worked_reason: ColumnType<string | null, string | null | undefined, string | null>;
  list_taken: ColumnType<boolean | null, boolean | null | undefined, boolean | null>;
  marked_by: ColumnType<string | null, string | null | undefined, string | null>;
  flagged: boolean;
  source: ColumnType<"roster" | "entry", "roster" | "entry" | undefined, "roster" | "entry">;
  rostered_minutes: ColumnType<number | null, number | null | undefined, number | null>;
  recorded_minutes: ColumnType<number, number | undefined, number>;
  break_minutes: ColumnType<number, number | undefined, number>;
  entries: ColumnType<number, number | undefined, number>;
  not_recorded: ColumnType<boolean, boolean | undefined, boolean>;
  approved_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CorePayPeriodTable {
  id: string;
  start_date: CalendarDate;
  end_date: CalendarDate;
  zone: string;
  starts: number;
  ends: number;
  version: number;
  state: "locking" | "locked" | "reopened";
  locked_by: string;
  locked_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  reopened_by: ColumnType<string | null, string | null | undefined, string | null>;
  reopened_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  reopen_reason: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CorePaymentEventTable {
  provider: string;
  event_id: string;
  kind: "payment" | "refund" | "subscription";
  connection_id: ColumnType<string | null, string | null | undefined, string | null>;
  payload: ColumnType<JsonValue, JsonInput, JsonInput>;
  received_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  applied_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  outcome: ColumnType<string | null, string | null | undefined, string | null>;
  attempts: ColumnType<number, number | undefined, number>;
}

export interface CorePayoutTable {
  provider: string;
  ref: string;
  amount: number;
  currency: string;
  arrival_date: CalendarDate;
  status: "paid" | "failed";
  itemised: boolean;
  line_count: number;
  lines_net: number;
  unreadable_lines: ColumnType<number, number | undefined, number>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  read_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePayoutFailureTable {
  provider: string;
  payout_ref: string;
  date: CalendarDate;
  seen_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePayoutLineTable {
  provider: string;
  ref: string;
  payout_ref: string;
  kind: "payment" | "refund" | "dispute" | "adjustment" | "fee" | "payout_reversal";
  amount: number;
  fee: number;
  currency: string;
  payment_ref: ColumnType<string | null, string | null | undefined, string | null>;
  refund_ref: ColumnType<string | null, string | null | undefined, string | null>;
  reversal_of: ColumnType<string | null, string | null | undefined, string | null>;
  occurred_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePayoutSyncTable {
  provider: string;
  account: string;
  pass_date: CalendarDate;
  last_ok_date: ColumnType<
    CalendarDate | null,
    CalendarDate | null | undefined,
    CalendarDate | null
  >;
  pending: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  done: boolean;
  since: CalendarDate;
  cursor: ColumnType<string | null, string | null | undefined, string | null>;
  reading: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  line_cursor: ColumnType<string | null, string | null | undefined, string | null>;
  state: "ok" | "unavailable" | "failing";
  reason: ColumnType<string | null, string | null | undefined, string | null>;
  failures: ColumnType<number, number | undefined, number>;
  next_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  version: number;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePendingActionTable {
  id: string;
  change_set_id: string;
  operation: string;
  risk: AuditRisk;
  input: ColumnType<JsonValue, JsonInput, JsonInput>;
  reason: string;
  actor: StaffActor;
  user_id: string;
  origin: ColumnType<JsonValue, JsonInput, JsonInput>;
  granted_permissions: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  bulk_size: ColumnType<number, number | undefined, number>;
  preview: ColumnType<JsonValue, JsonInput, JsonInput>;
  simulated: ColumnType<JsonValue, JsonInput, JsonInput>;
  provisional: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  depends_on: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  status: ColumnType<PendingActionStatus, PendingActionStatus | undefined, PendingActionStatus>;
  status_reason: ColumnType<string | null, string | null | undefined, string | null>;
  error: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  bindings: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  result: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  request_audit_id: ColumnType<string | null, string | null | undefined, string | null>;
  applied_audit_id: ColumnType<string | null, string | null | undefined, string | null>;
  decided_by: ColumnType<string | null, string | null | undefined, string | null>;
  decided_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  compacted_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  summary: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  connection_id: ColumnType<string | null, string | null | undefined, string | null>;
  facet_key: ColumnType<string | null, string | null | undefined, string | null>;
  gk_action: ColumnType<number | null, number | null | undefined, number | null>;
  action_kind: ColumnType<string | null, string | null | undefined, string | null>;
  review_source: ColumnType<
    ReviewSource | null,
    ReviewSource | null | undefined,
    ReviewSource | null
  >;
  outbound_check: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  execution_id: ColumnType<string | null, string | null | undefined, string | null>;
  execution_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  decided_via: ColumnType<ApprovalVia | null, ApprovalVia | null | undefined, ApprovalVia | null>;
}

export interface CorePendingActionRecordsTable {
  action_id: string;
  object_type: string;
  record_id: string;
  action: string;
}

export interface CorePersonTable {
  id: string;
  given_name: ColumnType<string | null, string | null | undefined, string | null>;
  family_name: ColumnType<string | null, string | null | undefined, string | null>;
  display_name: string;
  location: ColumnType<string | null, string | null | undefined, string | null>;
  timezone: ColumnType<string | null, string | null | undefined, string | null>;
  social_profiles: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  avatar_key: ColumnType<string | null, string | null | undefined, string | null>;
  owner_id: ColumnType<string | null, string | null | undefined, string | null>;
  description: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  deleted_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  deleted_by: ColumnType<string | null, string | null | undefined, string | null>;
  merged_into_id: ColumnType<string | null, string | null | undefined, string | null>;
  name_key: ColumnType<string | null, string | null | undefined, string | null>;
  birth_day: ColumnType<number | null, number | null | undefined, number | null>;
  birth_month: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface CorePersonAnswerTable {
  person_id: string;
  question_key: string;
  value: string;
  form_object: string;
  form_id: string;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePersonBirthDateTable {
  person_id: string;
  birth_date: ColumnType<CalendarDate, CalendarDate, CalendarDate>;
  given_by: "person" | "guardian" | "staff";
  set_by: string | null;
  set_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePersonCarerTable {
  id: string;
  person_id: string;
  user_id: string;
  set_by: string;
  started_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  ended_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  ended_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CorePersonCodeTable {
  id: string;
  person_id: string;
  kind: "app" | "card";
  code_hmac: ColumnType<string | null, string | null | undefined, string | null>;
  label: ColumnType<string | null, string | null | undefined, string | null>;
  issued_by: ColumnType<string | null, string | null | undefined, string | null>;
  secret_enc: ColumnType<string | null, string | null | undefined, string | null>;
  device_session_id: ColumnType<string | null, string | null | undefined, string | null>;
  customer_session_id: ColumnType<string | null, string | null | undefined, string | null>;
  guardian_id: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  last_used_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  revoked_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  revoked_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CorePersonEmailsTable {
  id: string;
  person_id: string;
  email: string;
  label: ColumnType<string | null, string | null | undefined, string | null>;
  is_primary: ColumnType<boolean, boolean | undefined, boolean>;
  position: ColumnType<number, number | undefined, number>;
  live: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePersonStopTable {
  id: string;
  person_id: string;
  kind: "staff" | "health" | "suspended" | "missed" | "owing" | "other";
  covers: "bookings" | "door" | "both";
  words: ColumnType<string | null, string | null | undefined, string | null>;
  note: ColumnType<string | null, string | null | undefined, string | null>;
  starts_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  ends_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  set_by: ColumnType<string | null, string | null | undefined, string | null>;
  set_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  ended_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  ended_by: ColumnType<string | null, string | null | undefined, string | null>;
  rev: ColumnType<number, number | undefined, number>;
}

/** Migration 2570 (ADR 2370). What a yes does, question by question. */
export interface CoreHealthQuestionTable {
  document_id: string;
  question_key: string;
  does: "tell" | "read" | "letter" | "days";
  days: ColumnType<number | null, number | null | undefined, number | null>;
  only_records: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
}

/** Migration 2570 (ADR 2370). One thing to look at about one Person, and what came of it. No answer is in it. */
export interface CoreHealthCheckTable {
  id: string;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  source: "form" | "hurt";
  document_id: ColumnType<string | null, string | null | undefined, string | null>;
  acceptance_id: ColumnType<string | null, string | null | undefined, string | null>;
  need: "read" | "letter" | "form" | "days";
  only_records: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  state: "open" | "ok";
  opened_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  opened_by: ColumnType<string | null, string | null | undefined, string | null>;
  note: ColumnType<string | null, string | null | undefined, string | null>;
  waiting_since: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  ends_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  asked: ColumnType<string | null, string | null | undefined, string | null>;
  coach_line: ColumnType<string | null, string | null | undefined, string | null>;
  good_until: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  decided_by: ColumnType<string | null, string | null | undefined, string | null>;
  decided_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  told_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  reminded_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  erased_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  keep_until: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  rev: Generated<number>;
}

/** Migration 2570 (ADR 2370). What the Person sent for it: a letter, or their own words. */
export interface CoreHealthSentTable {
  id: string;
  check_id: string;
  file_id: ColumnType<string | null, string | null | undefined, string | null>;
  words: ColumnType<string | null, string | null | undefined, string | null>;
  sent_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  sent_by: ColumnType<string | null, string | null | undefined, string | null>;
}

/** Migration 2570 (ADR 2370). Each thing staff said about it, kept. */
export interface CoreHealthDecisionTable {
  id: string;
  check_id: string;
  what: "ok" | "limits" | "more";
  good_until: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  coach_line: ColumnType<string | null, string | null | undefined, string | null>;
  asked: ColumnType<string | null, string | null | undefined, string | null>;
  by_user: string;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

/** Migration 2570 (ADR 2370). The host's own emails about it. */
export interface CoreHealthMailTable {
  id: string;
  check_id: string;
  person_id: string;
  what: "read" | "again" | "started";
  to_address: string;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: Generated<number>;
  next_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  claimed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  sent_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  pending_action_id: ColumnType<string | null, string | null | undefined, string | null>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

/** Migration 2570 (ADR 2370). A membership not charged until its holder can train. */
export interface CoreHealthWaitTable {
  subscription_id: string;
  trial_days: ColumnType<number | null, number | null | undefined, number | null>;
  free_until: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  state: "waiting" | "started" | "over";
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  asked_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  starts_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CorePersonLimitTable {
  person_id: string;
  only_records: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  hours: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  ends_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  set_by: ColumnType<string | null, string | null | undefined, string | null>;
  set_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  ended_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  ended_by: ColumnType<string | null, string | null | undefined, string | null>;
  rev: ColumnType<number, number | undefined, number>;
}

export interface CorePersonStopMailTable {
  id: string;
  stop_id: string;
  person_id: string;
  what: "started" | "over";
  to_address: string;
  words: ColumnType<string | null, string | null | undefined, string | null>;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: ColumnType<number, number | undefined, number>;
  next_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  claimed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  sent_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  pending_action_id: ColumnType<string | null, string | null | undefined, string | null>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePersonLinkTable {
  id: string;
  kind: ColumnType<"guardian", "guardian" | undefined, "guardian">;
  guardian_id: string;
  dependant_id: string;
  note: ColumnType<string | null, string | null | undefined, string | null>;
  created_by: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  ended_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  ended_by: ColumnType<string | null, string | null | undefined, string | null>;
  end_reason: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CorePersonLinkGuardTable {
  guardian_id: string;
  dependant_id: string;
}

export interface CorePersonPhonesTable {
  id: string;
  person_id: string;
  number: string;
  number_normalised: string;
  label: ColumnType<string | null, string | null | undefined, string | null>;
  is_primary: ColumnType<boolean, boolean | undefined, boolean>;
  position: ColumnType<number, number | undefined, number>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePersonPinTable {
  person_id: string;
  hash: string;
  salt: string;
  iterations: number;
  set_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  failed_count: ColumnType<number, number | undefined, number>;
  failed_since: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  disabled_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CorePersonSignalTable {
  person_id: string;
  signal: string;
  last_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  object_type: string;
  record_id: string;
  standing: "person" | "customer" | "public" | "default" | "host" | "ai";
  bulk: ColumnType<boolean, boolean | undefined, boolean>;
}

export interface CorePersonSignatureTable {
  person_id: string;
  email: string;
  signature_hash: string;
  company: ColumnType<string | null, string | null | undefined, string | null>;
  title: ColumnType<string | null, string | null | undefined, string | null>;
  seen_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePersonTallyTable {
  person_id: string;
  signal: string;
  day: CalendarDate;
  n: ColumnType<number, number | undefined, number>;
  bulk: ColumnType<number, number | undefined, number>;
}

export interface CorePhoneCheckTable {
  id: string;
  person_id: string;
  number: string;
  number_hash: string;
  how: ColumnType<"code", "code" | undefined, "code">;
  started_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  checked_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  tries: ColumnType<number, number | undefined, number>;
}

export interface CorePractitionerTable {
  id: string;
  person_id: string;
  email: string;
  email_verified: ColumnType<boolean, boolean | undefined, boolean>;
  name: string;
  discipline: string;
  practice_id: ColumnType<string | null, string | null | undefined, string | null>;
  status: ColumnType<PractitionerStatus, PractitionerStatus | undefined, PractitionerStatus>;
  invited_by: string;
  invited_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  activated_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  ended_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  ended_by: ColumnType<string | null, string | null | undefined, string | null>;
  ended_reason: ColumnType<string | null, string | null | undefined, string | null>;
  last_sign_in_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePractitionerSessionTable {
  id: string;
  practitioner_id: string;
  token: string;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePractitionerVerificationTable {
  id: string;
  identifier: string;
  value: string;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePreviewLinkTable {
  token_hash: string;
  object_type: string;
  record_id: string;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreProductSetupTable {
  product: string;
  key: string;
  kind: "start" | "record" | "settings" | "call" | "starter";
  made: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  entry_hash: ColumnType<string | null, string | null | undefined, string | null>;
  shipped_hash: ColumnType<string | null, string | null | undefined, string | null>;
  values_hash: ColumnType<string | null, string | null | undefined, string | null>;
  state: "new" | "running" | "applied" | "skipped" | "kept" | "failed";
  reason: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CorePublishAckTable {
  object_type: string;
  record_id: string;
  version: number;
  account_id: string;
  confirmed_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  how: ColumnType<"self", "self" | undefined, "self">;
}

export interface CorePublishScheduleTable {
  object_type: string;
  record_id: string;
  publish_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  content: ColumnType<JsonValue, JsonInput, JsonInput>;
  bytes: number;
  note: ColumnType<string | null, string | null | undefined, string | null>;
  scheduled_by: string;
  scheduled_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  requested_by: ColumnType<string | null, string | null | undefined, string | null>;
  requested_via: ColumnType<string | null, string | null | undefined, string | null>;
  read_again: ColumnType<boolean | null, boolean | null | undefined, boolean | null>;
}

export interface CorePublishVersionTable {
  object_type: string;
  record_id: string;
  version: number;
  content: ColumnType<JsonValue, JsonInput, JsonInput>;
  bytes: number;
  current: ColumnType<boolean, boolean | undefined, boolean>;
  published_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  published_by: ColumnType<string | null, string | null | undefined, string | null>;
  note: ColumnType<string | null, string | null | undefined, string | null>;
  requested_by: ColumnType<string | null, string | null | undefined, string | null>;
  requested_via: ColumnType<string | null, string | null | undefined, string | null>;
  read_again: ColumnType<boolean | null, boolean | null | undefined, boolean | null>;
}

export interface CorePublishedMediaTable {
  media_id: string;
  object_type: string;
  record_id: string;
  field: string;
  reach: ColumnType<
    "all" | "holders" | "private",
    "all" | "holders" | "private" | undefined,
    "all" | "holders" | "private"
  >;
}

export interface CorePublishedTextTable {
  id: Generated<number>;
  object_type: string;
  record_id: string;
  version: number;
  field: string;
  section: number;
  anchor: ColumnType<string | null, string | null | undefined, string | null>;
  heading: ColumnType<string, string | undefined, string>;
  body: ColumnType<string, string | undefined, string>;
}

export interface CoreQuoteTable {
  id: string;
  state: ColumnType<
    "draft" | "sent" | "accepted" | "declined" | "expired" | "withdrawn",
    "draft" | "sent" | "accepted" | "declined" | "expired" | "withdrawn" | undefined,
    "draft" | "sent" | "accepted" | "declined" | "expired" | "withdrawn"
  >;
  number: ColumnType<string | null, string | null | undefined, string | null>;
  number_seq: ColumnType<number | null, number | null | undefined, number | null>;
  currency: string;
  tax_mode: "exclusive" | "inclusive";
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  organisation_id: ColumnType<string | null, string | null | undefined, string | null>;
  bill_to_name: ColumnType<string | null, string | null | undefined, string | null>;
  bill_to_address: ColumnType<string | null, string | null | undefined, string | null>;
  bill_to_tax_number: ColumnType<string | null, string | null | undefined, string | null>;
  bill_to_email: ColumnType<string | null, string | null | undefined, string | null>;
  site_address: ColumnType<string | null, string | null | undefined, string | null>;
  about_object: ColumnType<string | null, string | null | undefined, string | null>;
  about_id: ColumnType<string | null, string | null | undefined, string | null>;
  title: ColumnType<string | null, string | null | undefined, string | null>;
  notes: ColumnType<string | null, string | null | undefined, string | null>;
  valid_until: ColumnType<
    CalendarDate | null,
    CalendarDate | null | undefined,
    CalendarDate | null
  >;
  deposit_kind: ColumnType<
    "none" | "amount" | "percent",
    "none" | "amount" | "percent" | undefined,
    "none" | "amount" | "percent"
  >;
  deposit_value: ColumnType<number | null, number | null | undefined, number | null>;
  net_total: ColumnType<number, number | undefined, number>;
  tax_total: ColumnType<number, number | undefined, number>;
  total: ColumnType<number, number | undefined, number>;
  tax_by_rate: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  replaces_quote_id: ColumnType<string | null, string | null | undefined, string | null>;
  acceptance_id: ColumnType<string | null, string | null | undefined, string | null>;
  sent_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  accepted_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  declined_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  decline_reason: ColumnType<string | null, string | null | undefined, string | null>;
  withdrawn_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  expired_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: string;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: string;
  version: ColumnType<number, number | undefined, number>;
  token_hash: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreQuoteLineTable {
  id: string;
  quote_id: string;
  position: number;
  description: string;
  quantity_milli: number;
  unit: ColumnType<string | null, string | null | undefined, string | null>;
  unit_price: number;
  tax_key: ColumnType<string | null, string | null | undefined, string | null>;
  tax_label: ColumnType<string | null, string | null | undefined, string | null>;
  tax_rate: ColumnType<number, number | undefined, number>;
  discount_kind: ColumnType<
    "amount" | "percent" | null,
    "amount" | "percent" | null | undefined,
    "amount" | "percent" | null
  >;
  discount_value: ColumnType<number | null, number | null | undefined, number | null>;
  discount_reason: ColumnType<string | null, string | null | undefined, string | null>;
  discount: ColumnType<number, number | undefined, number>;
  line_net: number;
  line_tax: number;
  line_total: number;
  source: "record" | "custom";
  source_object: ColumnType<string | null, string | null | undefined, string | null>;
  source_id: ColumnType<string | null, string | null | undefined, string | null>;
  source_category: ColumnType<string | null, string | null | undefined, string | null>;
  source_price: ColumnType<number | null, number | null | undefined, number | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreRecordAcceptGuardTable {
  acceptance_id: string;
}

export interface CoreRecordAcceptanceTable {
  id: string;
  object: string;
  record_id: string;
  point: string;
  decision: "accepted" | "declined";
  fingerprint: string;
  snapshot: ColumnType<JsonValue, JsonInput, JsonInput>;
  document_id: ColumnType<string | null, string | null | undefined, string | null>;
  version_id: ColumnType<string | null, string | null | undefined, string | null>;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  by: "self" | "customer" | "present" | "office";
  how: "typed" | "drawn" | "office";
  channel: "handover" | "link" | "account" | "office";
  typed_name: ColumnType<string | null, string | null | undefined, string | null>;
  signature: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  note: ColumnType<string | null, string | null | undefined, string | null>;
  handover_id: ColumnType<string | null, string | null | undefined, string | null>;
  started_by: ColumnType<string | null, string | null | undefined, string | null>;
  recorded_by: ColumnType<string | null, string | null | undefined, string | null>;
  account_id: ColumnType<string | null, string | null | undefined, string | null>;
  email: ColumnType<string | null, string | null | undefined, string | null>;
  accepted_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  erased_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreRecordCopyTable {
  acceptance_id: string;
  to_address: ColumnType<string | null, string | null | undefined, string | null>;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: ColumnType<number, number | undefined, number>;
  queued_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  next_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  claimed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  sent_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  pending_action_id: ColumnType<string | null, string | null | undefined, string | null>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreNoteShareSeenTable {
  activity_id: string;
  customer_id: string;
  seen_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreRecordFileTable {
  id: string;
  note_id: ColumnType<string | null, string | null | undefined, string | null>;
  key: string;
  name: string;
  type: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  bytes: number;
  width: ColumnType<number | null, number | null | undefined, number | null>;
  height: ColumnType<number | null, number | null | undefined, number | null>;
  sha256: string;
  uploaded_by: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  attached_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  object_type: ColumnType<string | null, string | null | undefined, string | null>;
  record_id: ColumnType<string | null, string | null | undefined, string | null>;
  field: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreRecordFileGuardTable {
  rule: string;
  ok: boolean;
}

export interface CoreRecordHandoverTable {
  id: string;
  object: string;
  record_id: string;
  point: string;
  started_by: string;
  customer_present: ColumnType<boolean, boolean | undefined, boolean>;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  email: ColumnType<string | null, string | null | undefined, string | null>;
  started_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  ends_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  token_hash: ColumnType<string | null, string | null | undefined, string | null>;
  opened_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  session_hash: ColumnType<string | null, string | null | undefined, string | null>;
  ended_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  end_reason: ColumnType<
    "accepted" | "declined" | "replaced" | "expired" | "erased" | null,
    "accepted" | "declined" | "replaced" | "expired" | "erased" | null | undefined,
    "accepted" | "declined" | "replaced" | "expired" | "erased" | null
  >;
}

export interface CoreRecordTagsTable {
  tag_id: string;
  object_type: string;
  record_id: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreRecurrenceExceptionTable {
  object_type: string;
  record_id: string;
  field: string;
  set_by: string;
  set_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreRecurrenceGuardTable {
  kind: "occurrence" | "occurrences";
  object_type: string;
  record_id: string;
  from_date: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  expected: number;
}

export interface CoreRecurrenceOccurrenceTable {
  series_object: string;
  series_id: string;
  local_date: CalendarDate;
  object_type: string;
  record_id: string;
  edited_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  version: ColumnType<number, number | undefined, number>;
}

export interface CoreRecurrenceSeriesTable {
  object_type: string;
  record_id: string;
  next_run_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  generated_until: ColumnType<
    CalendarDate | null,
    CalendarDate | null | undefined,
    CalendarDate | null
  >;
  version: ColumnType<number, number | undefined, number>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreReleaseCacheTable {
  channel: "stable" | "beta";
  releases: ColumnType<JsonValue, JsonInput, JsonInput>;
  fetched_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreRestrictedValueTable {
  object_type: string;
  record_id: string;
  field: string;
  value: string;
  written_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreRoutineTable {
  id: string;
  automation_id: string;
  owner_user_id: string;
  name: string;
  what: string;
  asked: ColumnType<string | null, string | null | undefined, string | null>;
  asked_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  definition: ColumnType<JsonValue, JsonInput, JsonInput>;
  draft_id: ColumnType<string | null, string | null | undefined, string | null>;
  paused_until: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  last_delivered_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  last_error: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreRoutineMailTable {
  id: string;
  kind: string;
  message: string;
  extension_id: string;
  record_object: string;
  record_id: string;
  channel: ColumnType<
    "email" | "text" | "push",
    "email" | "text" | "push" | undefined,
    "email" | "text" | "push"
  >;
  recipient: string;
  recipient_rule: "person" | "guardian" | "order";
  recipient_person_id: ColumnType<string | null, string | null | undefined, string | null>;
  recipient_key: string;
  about_person_id: ColumnType<string | null, string | null | undefined, string | null>;
  automation_id: ColumnType<string | null, string | null | undefined, string | null>;
  run_id: ColumnType<string | null, string | null | undefined, string | null>;
  trigger_type: string;
  triggered_by: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  idempotency_key: string;
  routine: boolean;
  ordinary: ColumnType<boolean, boolean | undefined, boolean>;
  claimed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  held_reason: ColumnType<string | null, string | null | undefined, string | null>;
  status:
    | "off"
    | "ready"
    | "sending"
    | "sent"
    | "delivered"
    | "waiting"
    | "held"
    | "denied"
    | "failed"
    | "stopped"
    | "expired"
    | "over_limit"
    | "no_channel";
  connection_id: ColumnType<string | null, string | null | undefined, string | null>;
  subject: ColumnType<string | null, string | null | undefined, string | null>;
  body: ColumnType<string | null, string | null | undefined, string | null>;
  calendar: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  related: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  sources: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  pending_action_id: ColumnType<string | null, string | null | undefined, string | null>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  segments: ColumnType<number | null, number | null | undefined, number | null>;
  cost_minor: ColumnType<number | null, number | null | undefined, number | null>;
  provider_ref: ColumnType<string | null, string | null | undefined, string | null>;
  delivered_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  wait_until: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  until_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  form_link: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreSampleRecordsTable {
  object_type: string;
  record_id: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreSavedReplyTable {
  id: string;
  title: string;
  body: string;
  channels: ColumnType<JsonValue, JsonInput, JsonInput>;
  owner_id: ColumnType<string | null, string | null | undefined, string | null>;
  slots: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  archived_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_by: ColumnType<string | null, string | null | undefined, string | null>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  version: ColumnType<number, number | undefined, number>;
  starter_key: ColumnType<string | null, string | null | undefined, string | null>;
  starter_title: ColumnType<string | null, string | null | undefined, string | null>;
  starter_body: ColumnType<string | null, string | null | undefined, string | null>;
  ready_when: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreScreenBlobTable {
  sha256: string;
  size: number;
  object_key: string;
  stored_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  last_put_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreScreenDayTable {
  day: CalendarDate;
  versions: ColumnType<number, number | undefined, number>;
  bytes: ColumnType<number, number | undefined, number>;
}

export interface CoreScreenPairLockTable {
  user_id: string;
  bad_codes: ColumnType<number, number | undefined, number>;
  bad_codes_since: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  locked_until: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
}

export interface CoreScreenPairingTable {
  id: string;
  code_hash: string;
  secret_hash: string;
  address_key: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  device_id: ColumnType<string | null, string | null | undefined, string | null>;
  paired_by: ColumnType<string | null, string | null | undefined, string | null>;
  paired_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreScreenSettingsTable {
  device_id: string;
  home_view: ColumnType<string | null, string | null | undefined, string | null>;
  home_args: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  idle_from: ColumnType<TimeOfDay | null, TimeOfDay | null | undefined, TimeOfDay | null>;
  idle_until: ColumnType<TimeOfDay | null, TimeOfDay | null | undefined, TimeOfDay | null>;
  interval_seconds: ColumnType<number, number | undefined, number>;
  updated_by: string;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreScreenVersionTable {
  id: string;
  kind: "web";
  state: "open" | "sealed";
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: string;
  expires_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  sealed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  sealed_by: ColumnType<string | null, string | null | undefined, string | null>;
  manifest: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  manifest_sha256: ColumnType<string | null, string | null | undefined, string | null>;
  entry: ColumnType<string | null, string | null | undefined, string | null>;
  contract: ColumnType<string | null, string | null | undefined, string | null>;
  build_tool: ColumnType<string | null, string | null | undefined, string | null>;
  file_count: ColumnType<number | null, number | null | undefined, number | null>;
  total_bytes: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface CoreScreenVersionFileTable {
  version_id: string;
  path: string;
  sha256: string;
  size: number;
  content_type: string;
}

export interface CoreScreenVersionHoldTable {
  version_id: string;
  reason: string;
  until: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreScreenVersionUploadTable {
  version_id: string;
  sha256: string;
  size: number;
  received_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreSearchDocsTable {
  id: Generated<number>;
  object_type: string;
  record_id: string;
  title: ColumnType<string, string | undefined, string>;
  body: ColumnType<string, string | undefined, string>;
}

export interface CoreSellableOnceTable {
  id: string;
  person_id: string;
  object_type: string;
  record_id: string;
  order_id: ColumnType<string | null, string | null | undefined, string | null>;
  state: "held" | "used" | "released";
  source: ColumnType<"order" | "by_hand", "order" | "by_hand" | undefined, "order" | "by_hand">;
  given_by: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreSellableRefundDueTable {
  id: string;
  order_id: string;
  payment_ref: ColumnType<string | null, string | null | undefined, string | null>;
  amount: ColumnType<number | null, number | null | undefined, number | null>;
  object_type: string;
  record_id: string;
  entered: string;
  reason: string;
  state: ColumnType<
    "due" | "asking" | "asked" | "done" | "lapsed" | "skipped",
    "due" | "asking" | "asked" | "done" | "lapsed" | "skipped" | undefined,
    "due" | "asking" | "asked" | "done" | "lapsed" | "skipped"
  >;
  attempt: ColumnType<number, number | undefined, number>;
  note: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreSessionTable {
  id: string;
  user_id: string;
  token: string;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  ip_address: ColumnType<string | null, string | null | undefined, string | null>;
  user_agent: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreSettingsTable {
  key: string;
  value: ColumnType<JsonValue, JsonInput, JsonInput>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreSetupTable {
  id: Generated<number>;
  status: "pending" | "in_progress" | "completed" | "skipped";
  step: ColumnType<string, string | undefined, string>;
  data: ColumnType<JsonValue, JsonInput | undefined, JsonInput>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
  completed_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
}

export interface CoreSlugRedirectTable {
  object_type: string;
  slug: string;
  record_id: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreStaffAwayTable {
  id: string;
  account_id: string;
  kind: "leave" | "regular" | "other";
  note: ColumnType<string | null, string | null | undefined, string | null>;
  starts_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  ends_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  weekdays: ColumnType<string | null, string | null | undefined, string | null>;
  start_time: ColumnType<TimeOfDay | null, TimeOfDay | null | undefined, TimeOfDay | null>;
  end_time: ColumnType<TimeOfDay | null, TimeOfDay | null | undefined, TimeOfDay | null>;
  from_date: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  until_date: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  zone: string;
  set_by: string;
  set_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  leave_request: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreStaffFeedTable {
  account_id: string;
  token_hash: string;
  tool: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreStaffGuardTable {
  expected: number;
  actual: number;
}

export interface CoreStaffHoursTable {
  id: string;
  account_id: string;
  kind: "weekly" | "extra" | "day";
  weekdays: ColumnType<string | null, string | null | undefined, string | null>;
  start_time: ColumnType<TimeOfDay | null, TimeOfDay | null | undefined, TimeOfDay | null>;
  end_time: ColumnType<TimeOfDay | null, TimeOfDay | null | undefined, TimeOfDay | null>;
  from_date: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  until_date: ColumnType<CalendarDate | null, CalendarDate | null | undefined, CalendarDate | null>;
  starts_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  ends_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  zone: string;
  only_for: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  set_by: string;
  set_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  break_minutes: Generated<number>;
}

export interface CoreStaffNotWorkedTable {
  object_type: string;
  record_id: string;
  starts: number;
  reason: string;
  marked_by: string;
  marked_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreStaffOfferTable {
  id: string;
  object_type: string;
  record_id: string;
  from_account: ColumnType<string | null, string | null | undefined, string | null>;
  made_by: string;
  to_account: ColumnType<string | null, string | null | undefined, string | null>;
  starts: number;
  kind_object: ColumnType<string | null, string | null | undefined, string | null>;
  kind_record: ColumnType<string | null, string | null | undefined, string | null>;
  state: "open" | "taken" | "withdrawn" | "cancelled" | "lapsed";
  made_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  taken_by: ColumnType<string | null, string | null | undefined, string | null>;
  taken_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  ended_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  ended_by: ColumnType<string | null, string | null | undefined, string | null>;
  why: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreStaffPayBasisTable {
  account_id: string;
  from_date: CalendarDate;
  basis: "by_time" | "by_class" | "not_counted";
  set_by: string;
  set_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreStaffQualificationTable {
  account_id: string;
  kind_object: string;
  kind_record: string;
  set_by: string;
  set_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreStaffRunTable {
  name: string;
  last_date: CalendarDate;
}

export interface CoreStaffTimeTable {
  object_type: string;
  record_id: string;
  account_id: string;
  starts: number;
  ends: number;
  margin_before: ColumnType<number, number | undefined, number>;
  margin_after: ColumnType<number, number | undefined, number>;
}

export interface CoreStockLowTable {
  object_type: string;
  record_id: string;
  crossing: string;
  since: ColumnType<Instant, Instant | Date, Instant | Date>;
  told_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreStockLevelTable {
  object_type: string;
  record_id: string;
  place: string;
  on_hand: number;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreStockMovementTable {
  id: string;
  object_type: string;
  record_id: string;
  place: ColumnType<string, string | undefined, string>;
  quantity: number;
  kind: StockMovementKind;
  source_type: string;
  source_id: string;
  by_user: ColumnType<string | null, string | null | undefined, string | null>;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
  note: ColumnType<string | null, string | null | undefined, string | null>;
  unit_cost: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface CoreStorageStatsTable {
  id: Generated<number>;
  size_bytes: ColumnType<number | null, number | null | undefined, number | null>;
  tables: ColumnType<JsonValue, JsonInput, JsonInput>;
  measured_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreSubscriptionTable {
  id: string;
  payer_person_id: ColumnType<string | null, string | null | undefined, string | null>;
  holder_person_id: ColumnType<string | null, string | null | undefined, string | null>;
  email: ColumnType<string | null, string | null | undefined, string | null>;
  placed_as: "customer" | "public" | "staff";
  plan_object: string;
  plan_id: string;
  plan_title: string;
  amount: number;
  currency: string;
  interval: SubscriptionInterval;
  tax_code: ColumnType<string | null, string | null | undefined, string | null>;
  state: ColumnType<SubscriptionState, SubscriptionState | undefined, SubscriptionState>;
  provider: string;
  provider_ref: string;
  customer_ref: ColumnType<string | null, string | null | undefined, string | null>;
  trial_end: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  current_period_start: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  current_period_end: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  cancel_at_period_end: ColumnType<boolean, boolean | undefined, boolean>;
  cancel_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  canceled_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  ended_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  end_reason: ColumnType<string | null, string | null | undefined, string | null>;
  action_url: ColumnType<string | null, string | null | undefined, string | null>;
  failing_since: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  observed_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  version: ColumnType<number, number | undefined, number>;
  failed_in_row: ColumnType<number, number | undefined, number>;
  interval_count: ColumnType<number, number | undefined, number>;
  price_id: ColumnType<string | null, string | null | undefined, string | null>;
  committed_until: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  moves_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  then_price_id: ColumnType<string | null, string | null | undefined, string | null>;
  then_amount: ColumnType<number | null, number | null | undefined, number | null>;
  then_interval: ColumnType<
    SubscriptionInterval | null,
    SubscriptionInterval | null | undefined,
    SubscriptionInterval | null
  >;
  then_interval_count: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface CoreSubscriptionChangeTable {
  id: string;
  subscription_id: string;
  kind: "upgrade" | "downgrade" | "pause" | "move";
  state: "requested" | "waiting" | "applied" | "lapsed" | "withdrawn";
  from_plan_id: string;
  from_plan_title: string;
  from_amount: number;
  to_plan_id: ColumnType<string | null, string | null | undefined, string | null>;
  to_plan_title: ColumnType<string | null, string | null | undefined, string | null>;
  to_amount: ColumnType<number | null, number | null | undefined, number | null>;
  pause_from: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  pause_until: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  effective_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  call_outcome: ColumnType<
    "sent" | "pending" | "unknown" | "refused" | null,
    "sent" | "pending" | "unknown" | "refused" | null | undefined,
    "sent" | "pending" | "unknown" | "refused" | null
  >;
  call_error: ColumnType<string | null, string | null | undefined, string | null>;
  action_url: ColumnType<string | null, string | null | undefined, string | null>;
  end_outcome: ColumnType<
    "sent" | "pending" | "unknown" | "refused" | null,
    "sent" | "pending" | "unknown" | "refused" | null | undefined,
    "sent" | "pending" | "unknown" | "refused" | null
  >;
  end_error: ColumnType<string | null, string | null | undefined, string | null>;
  end_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  reason: string;
  requested_by: string;
  requested_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  applied_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  from_interval: ColumnType<
    SubscriptionInterval | null,
    SubscriptionInterval | null | undefined,
    SubscriptionInterval | null
  >;
  from_interval_count: ColumnType<number | null, number | null | undefined, number | null>;
  to_price_id: ColumnType<string | null, string | null | undefined, string | null>;
  to_interval: ColumnType<
    SubscriptionInterval | null,
    SubscriptionInterval | null | undefined,
    SubscriptionInterval | null
  >;
  to_interval_count: ColumnType<number | null, number | null | undefined, number | null>;
  to_committed_until: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  part_amount: ColumnType<number | null, number | null | undefined, number | null>;
}

/** Migration 2400 (ADR 2201): one amount for one person's next payment. */
export interface CorePendingChargeTable {
  id: string;
  person_id: string;
  amount: number;
  currency: string;
  /** What the person reads. */
  title: string;
  source: "rule" | "staff";
  rule: ColumnType<string | null, string | null | undefined, string | null>;
  /** What a rule asked it for, once: "payment_failed:<invoice>". */
  occasion: ColumnType<string | null, string | null | undefined, string | null>;
  added_by: ColumnType<string | null, string | null | undefined, string | null>;
  state: "waiting" | "taken" | "ordered" | "removed";
  subscription_id: ColumnType<string | null, string | null | undefined, string | null>;
  tax_code: ColumnType<string | null, string | null | undefined, string | null>;
  claimed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  provider_ref: ColumnType<string | null, string | null | undefined, string | null>;
  invoice_ref: ColumnType<string | null, string | null | undefined, string | null>;
  order_id: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  settled_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  removed_by: ColumnType<string | null, string | null | undefined, string | null>;
  removed_reason: ColumnType<string | null, string | null | undefined, string | null>;
}

/** Migration 2400 (ADR 2202): a subscription's payment that failed, until it is settled. */
export interface CoreOwedPaymentTable {
  id: string;
  provider: string;
  invoice_ref: string;
  subscription_id: string;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  amount: number;
  currency: string;
  title: string;
  attempts: Generated<number>;
  next_attempt_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  pay_url: ColumnType<string | null, string | null | undefined, string | null>;
  owed_since: ColumnType<Instant, Instant | Date, Instant | Date>;
  observed_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  settled_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  settled_how: ColumnType<
    "paid" | "written_off" | null,
    "paid" | "written_off" | null | undefined,
    "paid" | "written_off" | null
  >;
  settled_by: ColumnType<string | null, string | null | undefined, string | null>;
  settled_reason: ColumnType<string | null, string | null | undefined, string | null>;
  staff_told_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
}

/** Migration 2400 (ADR 2202): one email about money owed. */
export interface CoreOwingMailTable {
  id: string;
  person_id: string;
  what: "failed" | "staff";
  owed_id: ColumnType<string | null, string | null | undefined, string | null>;
  to_address: string;
  words: ColumnType<string | null, string | null | undefined, string | null>;
  sent_by: ColumnType<string | null, string | null | undefined, string | null>;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: Generated<number>;
  next_at: ColumnType<Instant | null, Instant | Date | null, Instant | Date | null>;
  claimed_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  sent_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  pending_action_id: ColumnType<string | null, string | null | undefined, string | null>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreSubscriptionCheckoutTable {
  id: string;
  provider: string;
  ref: string;
  payer_person_id: ColumnType<string | null, string | null | undefined, string | null>;
  holder_person_id: ColumnType<string | null, string | null | undefined, string | null>;
  email: ColumnType<string | null, string | null | undefined, string | null>;
  placed_as: "customer" | "public" | "staff";
  plan_object: string;
  plan_id: string;
  plan_title: string;
  amount: number;
  currency: string;
  interval: SubscriptionInterval;
  trial_days: ColumnType<number | null, number | null | undefined, number | null>;
  trial_end: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  tax_code: ColumnType<string | null, string | null | undefined, string | null>;
  subscription_ref: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  offer_id: ColumnType<string | null, string | null | undefined, string | null>;
  erased_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  cooling_off_days: ColumnType<number | null, number | null | undefined, number | null>;
  interval_count: ColumnType<number, number | undefined, number>;
  price_id: ColumnType<string | null, string | null | undefined, string | null>;
  committed_until: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  moves_after_unit: ColumnType<
    "weeks" | "months" | "payments" | null,
    "weeks" | "months" | "payments" | null | undefined,
    "weeks" | "months" | "payments" | null
  >;
  moves_after: ColumnType<number | null, number | null | undefined, number | null>;
  then_price_id: ColumnType<string | null, string | null | undefined, string | null>;
  then_amount: ColumnType<number | null, number | null | undefined, number | null>;
  then_interval: ColumnType<
    SubscriptionInterval | null,
    SubscriptionInterval | null | undefined,
    SubscriptionInterval | null
  >;
  then_interval_count: ColumnType<number | null, number | null | undefined, number | null>;
  first_amount: ColumnType<number | null, number | null | undefined, number | null>;
  first_until: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  /** Migration 2400 (stage 160): the joining fees agreed. Null: none. */
  fees: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
}

export interface CoreSubscriptionCoolOffTable {
  subscription_id: string;
  holder_person_id: ColumnType<string | null, string | null | undefined, string | null>;
  asked_by: "payer" | "staff";
  asked_by_user: ColumnType<string | null, string | null | undefined, string | null>;
  days: number;
  window_ends_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  state: "asked" | "ended" | "lapsed";
  call_outcome: ColumnType<
    "sent" | "pending" | "unknown" | "refused" | null,
    "sent" | "pending" | "unknown" | "refused" | null | undefined,
    "sent" | "pending" | "unknown" | "refused" | null
  >;
  asked_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  deadline_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  last_asked_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  ask_count: ColumnType<number, number | undefined, number>;
  ended_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  finished: ColumnType<boolean, boolean | undefined, boolean>;
  finish_state: ColumnType<
    "asked" | "sent" | "pending" | "unknown" | "stuck" | null,
    "asked" | "sent" | "pending" | "unknown" | "stuck" | null | undefined,
    "asked" | "sent" | "pending" | "unknown" | "stuck" | null
  >;
  finish_asked_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  owed_from: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  owed_to: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  lapsed_because: ColumnType<
    "deadline" | "action" | "end_time" | "used" | null,
    "deadline" | "action" | "end_time" | "used" | null | undefined,
    "deadline" | "action" | "end_time" | "used" | null
  >;
  told_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  release_left: ColumnType<boolean, boolean | undefined, boolean>;
  released_count: ColumnType<number, number | undefined, number>;
  release_stopped: ColumnType<boolean, boolean | undefined, boolean>;
  release_failures: ColumnType<number, number | undefined, number>;
  mail_state: ColumnType<
    "due" | "sending" | "sent" | "pending" | "failed" | null,
    "due" | "sending" | "sent" | "pending" | "failed" | null | undefined,
    "due" | "sending" | "sent" | "pending" | "failed" | null
  >;
  mail_claimed_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  mail_tries: ColumnType<number, number | undefined, number>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreSubscriptionCoolOffActionTable {
  subscription_id: string;
  action_id: string;
  ask: number;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreSubscriptionGrantTable {
  subscription_id: string;
  object_type: string;
  record_id: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreSubscriptionOfferTable {
  id: string;
  plan_object: string;
  plan_id: string;
  email: string;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  free_until: ColumnType<Instant, Instant | Date, Instant | Date>;
  reference: ColumnType<string | null, string | null | undefined, string | null>;
  imported_by: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  checkout_id: ColumnType<string | null, string | null | undefined, string | null>;
  checkout_ref: ColumnType<string | null, string | null | undefined, string | null>;
  checkout_url: ColumnType<string | null, string | null | undefined, string | null>;
  held_until: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  subscription_id: ColumnType<string | null, string | null | undefined, string | null>;
  taken_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  charged_from_start: ColumnType<boolean, boolean | undefined, boolean>;
  withdrawn_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  withdrawn_by: ColumnType<string | null, string | null | undefined, string | null>;
  withdraw_reason: ColumnType<string | null, string | null | undefined, string | null>;
  reissued_as: ColumnType<string | null, string | null | undefined, string | null>;
  version: ColumnType<number, number | undefined, number>;
}

export interface CoreSubscriptionTrialTable {
  checkout_id: string;
  holder_person_id: string;
  plan_object: string;
  plan_id: string;
  url: string;
  checkout_ref: string;
  opened_by: string;
  amount: number;
  trial_days: number;
  held_until: ColumnType<Instant, Instant | Date, Instant | Date>;
  used_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  released_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreSuggestedContactTable {
  email: string;
  domain: string;
  name: ColumnType<string | null, string | null | undefined, string | null>;
  message_count: ColumnType<number, number | undefined, number>;
  first_seen_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  last_seen_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  status: ColumnType<
    "open" | "added" | "dismissed",
    "open" | "added" | "dismissed" | undefined,
    "open" | "added" | "dismissed"
  >;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  decided_by: ColumnType<string | null, string | null | undefined, string | null>;
  decided_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreSupportGrantsTable {
  id: string;
  staff_email: string;
  reason: string;
  role: UserRole;
  requested_minutes: number;
  status: SupportGrantStatus;
  requested_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  decided_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  decided_by: ColumnType<string | null, string | null | undefined, string | null>;
  expires_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  user_id: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreSyncItemTable {
  connection_id: string;
  provider_id: string;
  external_key: string;
  kind: "email" | "meeting";
  activity_id: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  occurred_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreTagsTable {
  id: string;
  name: string;
  color: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreTaskTable {
  id: string;
  title: string;
  notes: ColumnType<string | null, string | null | undefined, string | null>;
  due_at: ColumnType<string | null, string | null | undefined, string | null>;
  status: ColumnType<TaskStatus, TaskStatus | undefined, TaskStatus>;
  completed_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  completed_by: ColumnType<string | null, string | null | undefined, string | null>;
  assignee_id: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  deleted_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  deleted_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreTaskLinksTable {
  task_id: string;
  object_type: string;
  record_id: string;
}

export interface CoreCampaignTable {
  seq: ColumnType<number, number | undefined, number>;
  id: string;
  name: string;
  words: string;
  sent_by: string;
  sent_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreCampaignRecipientTable {
  campaign_id: string;
  person_id: string;
  outcome: "pending" | "sending" | "sent" | "left_out" | "failed";
  reason: ColumnType<string | null, string | null | undefined, string | null>;
  detail: ColumnType<string | null, string | null | undefined, string | null>;
  text_id: ColumnType<string | null, string | null | undefined, string | null>;
  settled_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreFollowUpPlanTable {
  key: string;
  items: ColumnType<JsonValue, JsonInput, JsonInput>;
  stop_on_reply: ColumnType<number, number | undefined, number>;
  marketing: ColumnType<number, number | undefined, number>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreFollowUpTable {
  seq: ColumnType<number, number | undefined, number>;
  id: string;
  plan_key: string;
  item_id: string;
  group_key: string;
  person_id: string;
  kind: "text" | "task";
  words: string;
  assignee_id: ColumnType<string | null, string | null | undefined, string | null>;
  owner_id: ColumnType<string | null, string | null | undefined, string | null>;
  label: ColumnType<string | null, string | null | undefined, string | null>;
  about: ColumnType<string | null, string | null | undefined, string | null>;
  record_object: ColumnType<string | null, string | null | undefined, string | null>;
  record_id: ColumnType<string | null, string | null | undefined, string | null>;
  answers: ColumnType<number, number | undefined, number>;
  stop_on_reply: ColumnType<number, number | undefined, number>;
  due_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  wait_until: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  status: "due" | "held" | "sending" | "sent" | "done" | "not_sent";
  reason: ColumnType<string | null, string | null | undefined, string | null>;
  detail: ColumnType<string | null, string | null | undefined, string | null>;
  text_id: ColumnType<string | null, string | null | undefined, string | null>;
  task_id: ColumnType<string | null, string | null | undefined, string | null>;
  settled_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  settled_by: ColumnType<string | null, string | null | undefined, string | null>;
  on_yes: ColumnType<number, number | undefined, number>;
  subject_object: ColumnType<string | null, string | null | undefined, string | null>;
  subject_id: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreTextMessageTable {
  seq: ColumnType<number, number | undefined, number>;
  id: string;
  person_id: ColumnType<string | null, string | null | undefined, string | null>;
  direction: "in" | "out";
  body: string;
  source: "person" | "staff" | "campaign" | "follow_up" | "program";
  source_ref: ColumnType<string | null, string | null | undefined, string | null>;
  source_label: ColumnType<string | null, string | null | undefined, string | null>;
  author_user_id: ColumnType<string | null, string | null | undefined, string | null>;
  status: "scheduled" | "sending" | "sent" | "delivered" | "failed" | "received";
  error: ColumnType<string | null, string | null | undefined, string | null>;
  keyword: ColumnType<
    "stop" | "start" | "help" | null,
    "stop" | "start" | "help" | null | undefined,
    "stop" | "start" | "help" | null
  >;
  segments: ColumnType<number, number | undefined, number>;
  cost_minor: ColumnType<number | null, number | null | undefined, number | null>;
  number_hash: string;
  from_number: ColumnType<string | null, string | null | undefined, string | null>;
  external_key: string;
  provider_ref: ColumnType<string | null, string | null | undefined, string | null>;
  send_after: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  occurred_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  delivered_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreTextSpendTable {
  month: string;
  segments: ColumnType<number, number | undefined, number>;
  estimated_minor: ColumnType<number, number | undefined, number>;
  reported_minor: ColumnType<number, number | undefined, number>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

/** A thing taken by the place (ADR 2180): how many people a record brings, of how many places. */
export interface CoreThingShareTable {
  object_type: string;
  record_id: string;
  thing_object: string;
  thing_record: string;
  starts: number;
  ends: number;
  people: number;
  places: number;
}

export interface CoreThingTimeTable {
  object_type: string;
  record_id: string;
  thing_object: string;
  thing_record: string;
  starts: number;
  ends: number;
}

export interface CoreTimeEntryTable {
  id: string;
  account_id: string;
  starts: number;
  ends: ColumnType<number | null, number | null | undefined, number | null>;
  break_minutes: ColumnType<number, number | undefined, number>;
  zone: string;
  local_date: CalendarDate;
  against_object: ColumnType<string | null, string | null | undefined, string | null>;
  against_record: ColumnType<string | null, string | null | undefined, string | null>;
  how: "clocked" | "entered" | "by_approver";
  how_why: ColumnType<string | null, string | null | undefined, string | null>;
  state: "open" | "waiting" | "approved" | "rejected";
  finish_missing: ColumnType<boolean, boolean | undefined, boolean>;
  recorded_starts: ColumnType<number | null, number | null | undefined, number | null>;
  recorded_ends: ColumnType<number | null, number | null | undefined, number | null>;
  recorded_break_minutes: ColumnType<number | null, number | null | undefined, number | null>;
  approved_by: ColumnType<string | null, string | null | undefined, string | null>;
  approved_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  rejected_why: ColumnType<string | null, string | null | undefined, string | null>;
  note: ColumnType<string | null, string | null | undefined, string | null>;
  start_key: ColumnType<string | null, string | null | undefined, string | null>;
  made_by: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  held: ColumnType<
    "person" | "approver" | null,
    "person" | "approver" | null | undefined,
    "person" | "approver" | null
  >;
  reopened_why: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreTransitionHistoryTable {
  id: string;
  object_type: string;
  record_id: string;
  form: ColumnType<"stages" | "states", "stages" | "states" | undefined, "stages" | "states">;
  position_id: string;
  group_id: ColumnType<string | null, string | null | undefined, string | null>;
  position_type: "open" | "won" | "lost" | "final";
  entered_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  left_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  entered_by: ColumnType<string | null, string | null | undefined, string | null>;
  entered_as: ColumnType<
    "staff" | "customer" | "host",
    "staff" | "customer" | "host" | undefined,
    "staff" | "customer" | "host"
  >;
}

export interface CoreUpdateRunsTable {
  id: string;
  kind: "update" | "rollback";
  from_version: ColumnType<string | null, string | null | undefined, string | null>;
  to_version: string;
  status: "running" | "succeeded" | "rolled_back" | "failed";
  step: ColumnType<string | null, string | null | undefined, string | null>;
  bookmark: ColumnType<string | null, string | null | undefined, string | null>;
  bundle_digest: ColumnType<string | null, string | null | undefined, string | null>;
  preflight: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  error: ColumnType<string | null, string | null | undefined, string | null>;
  started_by: ColumnType<string | null, string | null | undefined, string | null>;
  surface: "ui" | "cli";
  started_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  finished_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
}

export interface CoreUserTable {
  id: string;
  name: string;
  email: string;
  email_verified: ColumnType<boolean, boolean | undefined, boolean>;
  image: ColumnType<string | null, string | null | undefined, string | null>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  role: ColumnType<UserRole, UserRole | undefined, UserRole>;
  kind: ColumnType<UserKind, UserKind | undefined, UserKind>;
  deactivated_at: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
  support_grant_id: ColumnType<string | null, string | null | undefined, string | null>;
  pack_role: ColumnType<string | null, string | null | undefined, string | null>;
  granted_permissions: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
}

export interface CoreUserHomeTable {
  user_id: string;
  dashboard_id: string;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreUserInviteTable {
  id: string;
  email: string;
  role: UserRole;
  pack_role: ColumnType<string | null, string | null | undefined, string | null>;
  granted_permissions: ColumnType<JsonValue | null, JsonInput | null | undefined, JsonInput | null>;
  invited_by: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  accepted_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  accepted_user_id: ColumnType<string | null, string | null | undefined, string | null>;
  revoked_at: ColumnType<Instant | null, Instant | Date | null | undefined, Instant | Date | null>;
  revoked_by: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface CoreValueMarkTable {
  object_type: string;
  record_id: string;
  field: string;
  value_hash: string;
  standing: "person" | "customer" | "public" | "default" | "host" | "ai";
  by_id: ColumnType<string | null, string | null | undefined, string | null>;
  at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreVerificationTable {
  id: string;
  identifier: string;
  value: string;
  expires_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreViewsTable {
  id: string;
  user_id: string;
  object: string;
  name: string;
  spec: ColumnType<JsonValue, JsonInput, JsonInput>;
  position: ColumnType<number, number | undefined, number>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  shared: ColumnType<boolean, boolean | undefined, boolean>;
}

export interface CoreVoiceDeviceTable {
  user_id: string;
  device_id: string;
  label: string;
  mode: ColumnType<string | null, string | null | undefined, string | null>;
  last_seen_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreVoicePrefsTable {
  user_id: string;
  voice_id: string;
  speed: ColumnType<number, number | undefined, number>;
  default_mode: string;
  read_out: ColumnType<string, string | undefined, string>;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  updated_at: ColumnType<Instant, Instant | Date, Instant | Date>;
}

export interface CoreVoiceUsageTable {
  day: CalendarDate;
  user_id: string;
  role: string;
  provider: string;
  requests: ColumnType<number, number | undefined, number>;
  audio_seconds: ColumnType<number, number | undefined, number>;
  characters: ColumnType<number, number | undefined, number>;
}

export interface CoreWriteGuardTable {
  kind: "claimed" | "claimant" | "series" | "full" | "unmoved" | "held_cap" | "agreements";
  object_type: string;
  record_id: string;
  expected: number;
}

export interface CoreWrittenPolicyTable {
  version: Generated<number>;
  text: string;
  hash: string;
  created_at: ColumnType<Instant, Instant | Date, Instant | Date>;
  created_by: string;
}

export interface CoreWrongGuessTable {
  guess_key: string;
  window_start: ColumnType<Instant, Instant | Date, Instant | Date>;
  wrong: ColumnType<number, number | undefined, number>;
  locked_until: ColumnType<
    Instant | null,
    Instant | Date | null | undefined,
    Instant | Date | null
  >;
}

export interface PostgresCoreDatabase {
  core_account: CoreAccountTable;
  core_accounting_item: CoreAccountingItemTable;
  core_accounting_link: CoreAccountingLinkTable;
  core_accounting_map: CoreAccountingMapTable;
  core_accounting_match: CoreAccountingMatchTable;
  core_accounting_post: CoreAccountingPostTable;
  core_accounting_readback: CoreAccountingReadbackTable;
  core_accounting_settings: CoreAccountingSettingsTable;
  core_activity: CoreActivityTable;
  core_activity_links: CoreActivityLinksTable;
  core_adjudication: CoreAdjudicationTable;
  core_affiliation: CoreAffiliationTable;
  core_agent_job: CoreAgentJobTable;
  core_agent_job_refs: CoreAgentJobRefsTable;
  core_agreement_acceptance: CoreAgreementAcceptanceTable;
  core_agreement_answer: CoreAgreementAnswerTable;
  core_agreement_ask: CoreAgreementAskTable;
  core_agreement_ask_mail: CoreAgreementAskMailTable;
  core_agreement_minor_form: CoreAgreementMinorFormTable;
  core_agreement_copy: CoreAgreementCopyTable;
  core_agreement_desk_guard: CoreAgreementDeskGuardTable;
  core_agreement_desk_session: CoreAgreementDeskSessionTable;
  core_agreement_document: CoreAgreementDocumentTable;
  core_agreement_hold: CoreAgreementHoldTable;
  core_agreement_minor: CoreAgreementMinorTable;
  core_agreement_point: CoreAgreementPointTable;
  core_agreement_rev: CoreAgreementRevTable;
  core_agreement_signature: CoreAgreementSignatureTable;
  core_agreement_version: CoreAgreementVersionTable;
  core_ai_cache_estimate: CoreAiCacheEstimateTable;
  core_ai_cache_estimate_history: CoreAiCacheEstimateHistoryTable;
  core_ai_cache_observation: CoreAiCacheObservationTable;
  core_ai_compaction_decision: CoreAiCompactionDecisionTable;
  core_ai_summary: CoreAiSummaryTable;
  core_ai_usage: CoreAiUsageTable;
  core_allowance: CoreAllowanceTable;
  core_allowance_period: CoreAllowancePeriodTable;
  core_allowance_use: CoreAllowanceUseTable;
  core_assignment_fallback: CoreAssignmentFallbackTable;
  core_assignment_rule: CoreAssignmentRuleTable;
  core_assignment_state: CoreAssignmentStateTable;
  core_assistant_conversation: CoreAssistantConversationTable;
  core_assistant_conversation_refs: CoreAssistantConversationRefsTable;
  core_assistant_thread: CoreAssistantThreadTable;
  core_assistant_thread_refs: CoreAssistantThreadRefsTable;
  core_audit: CoreAuditTable;
  core_audit_changes: CoreAuditChangesTable;
  core_audit_purges: CoreAuditPurgesTable;
  core_audit_read_counts: CoreAuditReadCountsTable;
  core_audit_redactions: CoreAuditRedactionsTable;
  core_automation_binding: CoreAutomationBindingTable;
  core_automation_counters: CoreAutomationCountersTable;
  core_jobs: CoreJobsTable;
  core_schedule_firings: CoreScheduleFiringsTable;
  core_workflow_instances: CoreWorkflowInstancesTable;
  core_workflow_steps: CoreWorkflowStepsTable;
  core_workflow_events: CoreWorkflowEventsTable;
  core_connection_state: CoreConnectionStateTable;
  core_connection_secret: CoreConnectionSecretTable;
  core_record_link: CoreRecordLinkTable;
  core_connection_action: CoreConnectionActionTable;
  core_address_lookup_day: CoreAddressLookupDayTable;
  core_connection_event: CoreConnectionEventTable;
  core_automation_run_records: CoreAutomationRunRecordsTable;
  core_automation_runs: CoreAutomationRunsTable;
  core_automations: CoreAutomationsTable;
  core_billable_claim: CoreBillableClaimTable;
  core_birthday_guard: CoreBirthdayGuardTable;
  core_blob_deletion: CoreBlobDeletionTable;
  core_build_change: CoreBuildChangeTable;
  core_build_draft: CoreBuildDraftTable;
  core_build_version: CoreBuildVersionTable;
  core_build_would_send: CoreBuildWouldSendTable;
  core_capacity: CoreCapacityTable;
  core_capacity_claim: CoreCapacityClaimTable;
  core_change_set: CoreChangeSetTable;
  core_checklist: CoreChecklistTable;
  core_checklist_note: CoreChecklistNoteTable;
  core_checklist_run: CoreChecklistRunTable;
  core_checklist_step: CoreChecklistStepTable;
  core_checklist_tick: CoreChecklistTickTable;
  core_client_guard: CoreClientGuardTable;
  core_limit_guard: CoreLimitGuardTable;
  core_connected_app: CoreConnectedAppTable;
  core_code_mode_lease: CoreCodeModeLeaseTable;
  core_assistant_message: CoreAssistantMessageTable;
  core_agent_job_work: CoreAgentJobWorkTable;
  core_agent_job_message: CoreAgentJobMessageTable;
  core_assistant_turn: CoreAssistantTurnTable;
  core_assistant_meta: CoreAssistantMetaTable;
  core_assistant_turn_event: CoreAssistantTurnEventTable;
  core_build_message: CoreBuildMessageTable;
  core_build_turn: CoreBuildTurnTable;
  core_build_notice: CoreBuildNoticeTable;
  core_oauth_kv: CoreOAuthKvTable;
  core_vectors: CoreVectorsTable;
  core_contact_choice: CoreContactChoiceTable;
  core_contact_stop_token: CoreContactStopTokenTable;
  core_contact_suppression: CoreContactSuppressionTable;
  core_content_generation: CoreContentGenerationTable;
  core_conversation: CoreConversationTable;
  core_credit_note: CoreCreditNoteTable;
  core_credit_note_line: CoreCreditNoteLineTable;
  core_credit_note_refund: CoreCreditNoteRefundTable;
  core_customer: CoreCustomerTable;
  core_customer_email_change: CoreCustomerEmailChangeTable;
  core_customer_feed: CoreCustomerFeedTable;
  core_customer_invite: CoreCustomerInviteTable;
  core_customer_session: CoreCustomerSessionTable;
  core_customer_verification: CoreCustomerVerificationTable;
  core_dashboards: CoreDashboardsTable;
  core_demo_job: CoreDemoJobTable;
  core_demo_records: CoreDemoRecordsTable;
  core_device: CoreDeviceTable;
  core_device_guard: CoreDeviceGuardTable;
  core_device_session: CoreDeviceSessionTable;
  core_discount_use: CoreDiscountUseTable;
  core_document_counter: CoreDocumentCounterTable;
  core_duplicate_pair: CoreDuplicatePairTable;
  core_email_confirmation: CoreEmailConfirmationTable;
  core_embedding: CoreEmbeddingTable;
  core_embedding_queue: CoreEmbeddingQueueTable;
  core_entitlements: CoreEntitlementsTable;
  core_erase_request: CoreEraseRequestTable;
  core_erased_address: CoreErasedAddressTable;
  core_extension_fields: CoreExtensionFieldsTable;
  core_extension_kv: CoreExtensionKvTable;
  core_extension_objects: CoreExtensionObjectsTable;
  core_extension_proposals: CoreExtensionProposalsTable;
  core_extension_runs: CoreExtensionRunsTable;
  core_extension_settings: CoreExtensionSettingsTable;
  core_extension_versions: CoreExtensionVersionsTable;
  core_extensions: CoreExtensionsTable;
  core_extension_source: CoreExtensionSourceTable;
  core_extension_blob: CoreExtensionBlobTable;
  core_extension_version: CoreExtensionVersionTable;
  core_extension_working: CoreExtensionWorkingTable;
  core_extension_build: CoreExtensionBuildTable;
  core_extension_summary: CoreExtensionSummaryTable;
  core_field_options: CoreFieldOptionsTable;
  core_finance_counted: CoreFinanceCountedTable;
  core_finance_entry: CoreFinanceEntryTable;
  core_finance_entry_line: CoreFinanceEntryLineTable;
  core_finance_guard: CoreFinanceGuardTable;
  core_finance_period: CoreFinancePeriodTable;
  core_finance_row: CoreFinanceRowTable;
  core_idempotency_claim: CoreIdempotencyClaimTable;
  core_idempotency_key: CoreIdempotencyKeyTable;
  core_identify_lockout: CoreIdentifyLockoutTable;
  core_import_key: CoreImportKeyTable;
  core_install: CoreInstallTable;
  core_intake_link: CoreIntakeLinkTable;
  core_intake_link_token: CoreIntakeLinkTokenTable;
  core_integration_connection: CoreIntegrationConnectionTable;
  core_integration_event: CoreIntegrationEventTable;
  core_integration_vendor: CoreIntegrationVendorTable;
  core_invoice: CoreInvoiceTable;
  core_invoice_event: CoreInvoiceEventTable;
  core_invoice_line: CoreInvoiceLineTable;
  core_job_change_suggestion: CoreJobChangeSuggestionTable;
  core_journey: CoreJourneyTable;
  core_journey_entry: CoreJourneyEntryTable;
  core_journey_step_log: CoreJourneyStepLogTable;
  core_journey_version: CoreJourneyVersionTable;
  core_judge_usage: CoreJudgeUsageTable;
  core_leave_balance_entry: CoreLeaveBalanceEntryTable;
  core_leave_day: CoreLeaveDayTable;
  core_leave_request: CoreLeaveRequestTable;
  core_leave_type: CoreLeaveTypeTable;
  core_load_guard: CoreLoadGuardTable;
  core_location: CoreLocationTable;
  core_location_hours: CoreLocationHoursTable;
  core_own_hours: CoreOwnHoursTable;
  core_special_day: CoreSpecialDayTable;
  core_visit: CoreVisitTable;
  core_door: CoreDoorTable;
  core_door_plan: CoreDoorPlanTable;
  core_door_event: CoreDoorEventTable;
  core_media: CoreMediaTable;
  core_media_caption: CoreMediaCaptionTable;
  core_memory: CoreMemoryTable;
  core_memory_refs: CoreMemoryRefsTable;
  core_memory_settings: CoreMemorySettingsTable;
  core_meta: CoreMetaTable;
  core_native_handoff: CoreNativeHandoffTable;
  core_native_sign_in_confirm: CoreNativeSignInConfirmTable;
  core_note_guard: CoreNoteGuardTable;
  core_note_kind: CoreNoteKindTable;
  core_notification_delivery: CoreNotificationDeliveryTable;
  core_notification_preference: CoreNotificationPreferenceTable;
  core_notifications: CoreNotificationsTable;
  core_order: CoreOrderTable;
  core_order_adjustment: CoreOrderAdjustmentTable;
  core_gift_card: CoreGiftCardTable;
  core_gift_card_code: CoreGiftCardCodeTable;
  core_stored_value: CoreStoredValueTable;
  core_stored_value_entry: CoreStoredValueEntryTable;
  core_stored_value_lot: CoreStoredValueLotTable;
  core_order_checkout: CoreOrderCheckoutTable;
  core_order_delivery: CoreOrderDeliveryTable;
  core_order_grant: CoreOrderGrantTable;
  core_order_line: CoreOrderLineTable;
  core_order_payment: CoreOrderPaymentTable;
  core_order_refund: CoreOrderRefundTable;
  core_organisation: CoreOrganisationTable;
  core_organisation_addresses: CoreOrganisationAddressesTable;
  core_organisation_domains: CoreOrganisationDomainsTable;
  core_outbound_kind: CoreOutboundKindTable;
  core_outside_booking: CoreOutsideBookingTable;
  core_outside_class: CoreOutsideClassTable;
  core_outside_class_type: CoreOutsideClassTypeTable;
  core_outside_list: CoreOutsideListTable;
  core_outside_match: CoreOutsideMatchTable;
  core_outside_membership: CoreOutsideMembershipTable;
  core_outside_membership_type: CoreOutsideMembershipTypeTable;
  core_outside_person: CoreOutsidePersonTable;
  core_outside_settings: CoreOutsideSettingsTable;
  core_outside_staff: CoreOutsideStaffTable;
  core_outside_suppressed: CoreOutsideSuppressedTable;
  core_outside_suppressed_erase: CoreOutsideSuppressedEraseTable;
  core_outside_unlinked: CoreOutsideUnlinkedTable;
  core_party: CorePartyTable;
  core_pay_leave_line: CorePayLeaveLineTable;
  core_pay_line: CorePayLineTable;
  core_pay_period: CorePayPeriodTable;
  core_payment_event: CorePaymentEventTable;
  core_payout: CorePayoutTable;
  core_payout_failure: CorePayoutFailureTable;
  core_payout_line: CorePayoutLineTable;
  core_payout_sync: CorePayoutSyncTable;
  core_pending_action: CorePendingActionTable;
  core_pending_action_records: CorePendingActionRecordsTable;
  core_person: CorePersonTable;
  core_person_answer: CorePersonAnswerTable;
  core_person_birth_date: CorePersonBirthDateTable;
  core_person_carer: CorePersonCarerTable;
  core_person_code: CorePersonCodeTable;
  core_person_emails: CorePersonEmailsTable;
  core_person_link: CorePersonLinkTable;
  core_person_link_guard: CorePersonLinkGuardTable;
  core_person_stop: CorePersonStopTable;
  core_health_question: CoreHealthQuestionTable;
  core_health_check: CoreHealthCheckTable;
  core_health_sent: CoreHealthSentTable;
  core_health_decision: CoreHealthDecisionTable;
  core_health_mail: CoreHealthMailTable;
  core_health_wait: CoreHealthWaitTable;
  core_person_limit: CorePersonLimitTable;
  core_person_stop_mail: CorePersonStopMailTable;
  core_person_phones: CorePersonPhonesTable;
  core_person_pin: CorePersonPinTable;
  core_person_signal: CorePersonSignalTable;
  core_person_signature: CorePersonSignatureTable;
  core_person_tally: CorePersonTallyTable;
  core_phone_check: CorePhoneCheckTable;
  core_practitioner: CorePractitionerTable;
  core_practitioner_session: CorePractitionerSessionTable;
  core_practitioner_verification: CorePractitionerVerificationTable;
  core_preview_link: CorePreviewLinkTable;
  core_product_setup: CoreProductSetupTable;
  core_publish_ack: CorePublishAckTable;
  core_publish_schedule: CorePublishScheduleTable;
  core_publish_version: CorePublishVersionTable;
  core_published_media: CorePublishedMediaTable;
  core_published_text: CorePublishedTextTable;
  core_quote: CoreQuoteTable;
  core_quote_line: CoreQuoteLineTable;
  core_record_accept_guard: CoreRecordAcceptGuardTable;
  core_record_acceptance: CoreRecordAcceptanceTable;
  core_record_copy: CoreRecordCopyTable;
  core_note_share_seen: CoreNoteShareSeenTable;
  core_member_file: CoreMemberFileTable;
  core_member_file_day: CoreMemberFileDayTable;
  core_member_file_guard: CoreMemberFileGuardTable;
  core_member_file_turn: CoreMemberFileTurnTable;
  core_record_file: CoreRecordFileTable;
  core_record_file_guard: CoreRecordFileGuardTable;
  core_record_handover: CoreRecordHandoverTable;
  core_record_tags: CoreRecordTagsTable;
  core_recurrence_exception: CoreRecurrenceExceptionTable;
  core_recurrence_guard: CoreRecurrenceGuardTable;
  core_recurrence_occurrence: CoreRecurrenceOccurrenceTable;
  core_recurrence_series: CoreRecurrenceSeriesTable;
  core_release_cache: CoreReleaseCacheTable;
  core_restricted_value: CoreRestrictedValueTable;
  core_routine: CoreRoutineTable;
  core_routine_mail: CoreRoutineMailTable;
  core_sample_records: CoreSampleRecordsTable;
  core_saved_reply: CoreSavedReplyTable;
  core_screen_blob: CoreScreenBlobTable;
  core_screen_day: CoreScreenDayTable;
  core_screen_pair_lock: CoreScreenPairLockTable;
  core_screen_pairing: CoreScreenPairingTable;
  core_screen_settings: CoreScreenSettingsTable;
  core_screen_version: CoreScreenVersionTable;
  core_screen_version_file: CoreScreenVersionFileTable;
  core_screen_version_hold: CoreScreenVersionHoldTable;
  core_screen_version_upload: CoreScreenVersionUploadTable;
  core_search_docs: CoreSearchDocsTable;
  core_sellable_once: CoreSellableOnceTable;
  core_sellable_refund_due: CoreSellableRefundDueTable;
  core_session: CoreSessionTable;
  core_settings: CoreSettingsTable;
  core_setup: CoreSetupTable;
  core_slug_redirect: CoreSlugRedirectTable;
  core_staff_away: CoreStaffAwayTable;
  core_staff_feed: CoreStaffFeedTable;
  core_staff_guard: CoreStaffGuardTable;
  core_staff_hours: CoreStaffHoursTable;
  core_staff_not_worked: CoreStaffNotWorkedTable;
  core_staff_offer: CoreStaffOfferTable;
  core_staff_pay_basis: CoreStaffPayBasisTable;
  core_staff_qualification: CoreStaffQualificationTable;
  core_staff_run: CoreStaffRunTable;
  core_staff_time: CoreStaffTimeTable;
  core_stock_low: CoreStockLowTable;
  core_stock_level: CoreStockLevelTable;
  core_stock_movement: CoreStockMovementTable;
  core_storage_stats: CoreStorageStatsTable;
  core_subscription: CoreSubscriptionTable;
  core_subscription_change: CoreSubscriptionChangeTable;
  core_owed_payment: CoreOwedPaymentTable;
  core_owing_mail: CoreOwingMailTable;
  core_pending_charge: CorePendingChargeTable;
  core_subscription_checkout: CoreSubscriptionCheckoutTable;
  core_subscription_cool_off: CoreSubscriptionCoolOffTable;
  core_subscription_cool_off_action: CoreSubscriptionCoolOffActionTable;
  core_subscription_grant: CoreSubscriptionGrantTable;
  core_subscription_offer: CoreSubscriptionOfferTable;
  core_subscription_trial: CoreSubscriptionTrialTable;
  core_suggested_contact: CoreSuggestedContactTable;
  core_support_grants: CoreSupportGrantsTable;
  core_sync_item: CoreSyncItemTable;
  core_tags: CoreTagsTable;
  core_task: CoreTaskTable;
  core_task_links: CoreTaskLinksTable;
  core_campaign: CoreCampaignTable;
  core_campaign_recipient: CoreCampaignRecipientTable;
  core_follow_up: CoreFollowUpTable;
  core_follow_up_plan: CoreFollowUpPlanTable;
  core_text_message: CoreTextMessageTable;
  core_text_spend: CoreTextSpendTable;
  core_thing_share: CoreThingShareTable;
  core_thing_time: CoreThingTimeTable;
  core_time_entry: CoreTimeEntryTable;
  core_transition_history: CoreTransitionHistoryTable;
  core_update_runs: CoreUpdateRunsTable;
  core_user: CoreUserTable;
  core_user_home: CoreUserHomeTable;
  core_user_invite: CoreUserInviteTable;
  core_value_mark: CoreValueMarkTable;
  core_verification: CoreVerificationTable;
  core_views: CoreViewsTable;
  core_voice_device: CoreVoiceDeviceTable;
  core_voice_prefs: CoreVoicePrefsTable;
  core_voice_usage: CoreVoiceUsageTable;
  core_write_guard: CoreWriteGuardTable;
  core_written_policy: CoreWrittenPolicyTable;
  core_wrong_guess: CoreWrongGuessTable;
}
