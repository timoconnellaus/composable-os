// Typed access to core tables. Keep in step with ../migrations: a migration that changes a core
// table updates the matching interface here in the same commit.
import type { ColumnType, Generated } from "kysely";

/** SQLite stores dates as ISO-8601 text; Better Auth writes them, we read them back as strings. */
type DateColumn = ColumnType<string, string | Date, string | Date>;
/** SQLite has no boolean type: 0 or 1. */
type BoolColumn = ColumnType<number, number | boolean, number | boolean>;

export interface CoreMetaTable {
  key: string;
  value: string;
}

export interface CoreMigrationsTable {
  id: Generated<number>;
  name: string;
  applied_at: Generated<string>;
}

export interface CoreUserTable {
  id: string;
  name: string;
  email: string;
  email_verified: BoolColumn;
  image: string | null;
  created_at: DateColumn;
  updated_at: DateColumn;
  /** CRM role (migration 0002). Defaults to member; the first user becomes admin. */
  role: ColumnType<UserRole, UserRole | undefined, UserRole>;
  /** `extension` rows are extension principals (migration 0020); they never sign in. */
  kind: ColumnType<UserKind, UserKind | undefined, UserKind>;
  /** Migration 0170: a deactivated person cannot sign in or act. */
  deactivated_at: ColumnType<string | null, string | null | undefined, string | null>;
  /** Migration 0221 (ADR 0212): set on a support user, the grant it was created for. */
  support_grant_id: ColumnType<string | null, string | null | undefined, string | null>;
  /**
   * Migration 0451 (ADR 0436): a pack's fixed staff role (`ticketing.door`). While set, the
   * account may do only what the role lists.
   */
  pack_role: ColumnType<string | null, string | null | undefined, string | null>;
  /** JSON list of permissions a human admin granted (migration 0471, ADR 0449). */
  granted_permissions: ColumnType<string | null, string | null | undefined, string | null>;
}

export type UserKind = "human" | "extension";

export interface CoreSessionTable {
  id: string;
  user_id: string;
  token: string;
  expires_at: DateColumn;
  ip_address: string | null;
  user_agent: string | null;
  created_at: DateColumn;
  updated_at: DateColumn;
}

export interface CoreAccountTable {
  id: string;
  user_id: string;
  account_id: string;
  provider_id: string;
  access_token: string | null;
  refresh_token: string | null;
  id_token: string | null;
  access_token_expires_at: DateColumn | null;
  refresh_token_expires_at: DateColumn | null;
  scope: string | null;
  password: string | null;
  created_at: DateColumn;
  updated_at: DateColumn;
}

export interface CoreVerificationTable {
  id: string;
  identifier: string;
  value: string;
  expires_at: DateColumn;
  created_at: DateColumn;
  updated_at: DateColumn;
}

// --- Stage 1 (migrations 0002-0007) ------------------------------------------------------------

export type UserRole = "admin" | "member" | "viewer";
/** `chat`: a chat message in a conversation (migration 1050, stage 36). */
export type ActivityType = "note" | "email" | "call" | "meeting" | "system" | "chat";
export type ActivityAuthorActor = "human" | "assistant" | "mcp" | "automation" | "system";
export type TaskStatus = "open" | "done";
/** Who a staff-side call is made by: the actors the approval policy and the queue know. */
export type StaffActor = "human" | "assistant" | "mcp" | "automation" | "extension";
/** Every actor the audit log records: staff-side actors, customers and the public (migration 0400). */
/** `device`: an enrolled device holding a device role (stage 51, ADR 0781). */
export type AuditActor = StaffActor | "customer" | "public" | "device" | "practitioner";
export type AuditRisk =
  | "read"
  | "write"
  | "bulk-write"
  | "destructive"
  | "schema"
  | "extension"
  | "outbound";
export type AuditGateDecision = "auto" | "review" | "deny";
export type AuditOutcome = "ok" | "forbidden" | "denied" | "review" | "error";
export type AuditChangeAction = "create" | "update" | "delete" | "restore" | "erase" | "merge";

/** ISO-8601 UTC timestamp text written by the operation layer. */
type Timestamp = string;
/** A JSON document stored as text. */
type JsonText = string;
/** A column with a database default (or nullable): optional on insert. */
type Defaulted<T> = ColumnType<T, T | undefined, T>;

export interface CoreSettingsTable {
  key: string;
  value: JsonText;
  updated_at: Timestamp;
  updated_by: string | null;
}

/** Columns every soft-deletable core record shares. */
interface RecordColumns {
  id: string;
  created_at: Timestamp;
  updated_at: Timestamp;
  deleted_at: Defaulted<Timestamp | null>;
  deleted_by: Defaulted<string | null>;
}

export interface CorePersonTable extends RecordColumns {
  given_name: Defaulted<string | null>;
  family_name: Defaulted<string | null>;
  display_name: string;
  location: Defaulted<string | null>;
  timezone: Defaulted<string | null>;
  /** JSON array of `{ network, url, handle? }`. */
  social_profiles: Defaulted<JsonText>;
  avatar_key: Defaulted<string | null>;
  owner_id: Defaulted<string | null>;
  description: Defaulted<string | null>;
  created_by: Defaulted<string | null>;
  merged_into_id: Defaulted<string | null>;
  /**
   * Normalised display name for duplicate rules (stage 16, ADR 0247). Required on insert, so every
   * writer sets it; null for a name that has nothing to compare (an email standing in for one).
   */
  name_key: ColumnType<string | null, string | null, string | null>;
  /**
   * Migration 1171 (stage 53, ADR 0803): a birthday, day and month only (no year): both null or
   * both set, a day the month has. Set by `person.setBirthday` and `me.birthday.set` only.
   */
  birth_day: Defaulted<number | null>;
  birth_month: Defaulted<number | null>;
}

export interface CorePersonEmailsTable {
  id: string;
  person_id: string;
  email: string;
  label: Defaulted<string | null>;
  is_primary: Defaulted<number>;
  position: Defaulted<number>;
  /** Maintained by triggers from the person's deleted_at; never written by operations. */
  live: Defaulted<number>;
  created_at: Timestamp;
}

export interface CorePersonPhonesTable {
  id: string;
  person_id: string;
  number: string;
  number_normalised: string;
  label: Defaulted<string | null>;
  is_primary: Defaulted<number>;
  position: Defaulted<number>;
  created_at: Timestamp;
}

export interface CoreOrganisationTable extends RecordColumns {
  name: string;
  website: Defaulted<string | null>;
  industry: Defaulted<string | null>;
  parent_id: Defaulted<string | null>;
  avatar_key: Defaulted<string | null>;
  owner_id: Defaulted<string | null>;
  description: Defaulted<string | null>;
  created_by: Defaulted<string | null>;
  merged_into_id: Defaulted<string | null>;
  /** Normalised name for duplicate rules (stage 16, ADR 0247). Required on insert. */
  name_key: ColumnType<string | null, string | null, string | null>;
}

/** A likely duplicate pair found by the scan (stage 16, ADR 0247). a_id < b_id. */
export interface CoreDuplicatePairTable {
  object: "person" | "organisation";
  a_id: string;
  b_id: string;
  /** JSON array of rule ids. */
  rules: JsonText;
  /** JSON object: what each rule matched (organisation, domain, number). */
  details: Defaulted<JsonText>;
  status: Defaulted<"open" | "dismissed" | "merged">;
  created_at: Timestamp;
  updated_at: Timestamp;
  decided_at: Defaulted<Timestamp | null>;
  decided_by: Defaulted<string | null>;
}

export interface CoreOrganisationDomainsTable {
  id: string;
  organisation_id: string;
  domain: string;
  is_primary: Defaulted<number>;
  position: Defaulted<number>;
  /** Maintained by triggers from the organisation's deleted_at; never written by operations. */
  live: Defaulted<number>;
  created_at: Timestamp;
}

export interface CoreOrganisationAddressesTable {
  id: string;
  organisation_id: string;
  label: Defaulted<string | null>;
  line1: Defaulted<string | null>;
  line2: Defaulted<string | null>;
  city: Defaulted<string | null>;
  region: Defaulted<string | null>;
  postal_code: Defaulted<string | null>;
  country: Defaulted<string | null>;
  is_primary: Defaulted<number>;
  position: Defaulted<number>;
  created_at: Timestamp;
}

export interface CoreAffiliationTable extends RecordColumns {
  person_id: string;
  organisation_id: string;
  title: Defaulted<string | null>;
  role: Defaulted<string | null>;
  started_on: Defaulted<string | null>;
  ended_on: Defaulted<string | null>;
  is_current: Defaulted<number>;
  is_primary: Defaulted<number>;
  created_by: Defaulted<string | null>;
}

export interface CoreTagsTable {
  id: string;
  name: string;
  color: Defaulted<string | null>;
  created_at: Timestamp;
  created_by: Defaulted<string | null>;
}

export interface CoreRecordTagsTable {
  tag_id: string;
  object_type: string;
  record_id: string;
  created_at: Timestamp;
}

export interface CoreActivityTable extends RecordColumns {
  type: ActivityType;
  subject: Defaulted<string | null>;
  body: Defaulted<string | null>;
  payload: Defaulted<JsonText>;
  occurred_at: Timestamp;
  author_user_id: Defaulted<string | null>;
  author_actor: Defaulted<ActivityAuthorActor>;
  /** Migration 0111: 'email:<Message-ID>' or 'ical:<UID>' for synced activities (unique). */
  external_key: Defaulted<string | null>;
  /** Migration 0111: 'thread:<root Message-ID>' for synced email. */
  thread_key: Defaulted<string | null>;
  /** Migration 0111: set when marked private; only this user sees it. */
  private_to: Defaulted<string | null>;
  /** Migration 0111: R2 key of the full email body. */
  body_ref: Defaulted<string | null>;
  /** Migration 0111: what a synced activity discloses. */
  disclosure: Defaulted<"full" | "metadata" | null>;
  /** Migration 1430: the conversation (core_conversation) a message or a staff note belongs to. */
  conversation_id: Defaulted<string | null>;
  /** Migration 1230 (stage 56, ADR 0830), its words from 2100 (ADR 1940): who may read a note. Only a note is not `staff`. */
  level: Defaulted<NoteLevel>;
  /** Migration 1230: the note's kind (core_note_kind, migration 1232). Every note has one. */
  kind_id: Defaulted<string | null>;
  /** Migration 1230: when and by whom the note was shared with its client (stage 56 step 5). */
  shared_at: Defaulted<string | null>;
  shared_by: Defaulted<string | null>;
  /** Migration 1230: the customer account (cus_…) that sent it (stage 56 step 6). */
  from_customer: Defaulted<string | null>;
  /** Migration 1230: copied from its kind at write; never changed (stage 56 step 7). */
  evidence: Defaulted<0 | 1>;
  /** Migration 1230: the kind's template sections as filled in, JSON (stage 56 step 2). */
  sections: Defaulted<JsonText | null>;
}

/** Migration 1230 (stage 56, ADR 0830), its words from 2100 (ADR 1940): who may read a note. */
export type NoteLevel = "staff" | "carers" | "sensitive";

export interface CoreActivityLinksTable {
  activity_id: string;
  object_type: string;
  record_id: string;
}

export interface CoreTaskTable extends RecordColumns {
  title: string;
  notes: Defaulted<string | null>;
  due_at: Defaulted<string | null>;
  status: Defaulted<TaskStatus>;
  completed_at: Defaulted<Timestamp | null>;
  completed_by: Defaulted<string | null>;
  assignee_id: Defaulted<string | null>;
  created_by: Defaulted<string | null>;
}

export interface CoreTaskLinksTable {
  task_id: string;
  object_type: string;
  record_id: string;
}

export interface CoreViewsTable {
  id: string;
  user_id: string;
  object: string;
  name: string;
  /** JSON `{ type: "table", object, filter, sort, columns }`. */
  spec: JsonText;
  position: Defaulted<number>;
  /** 1: shared with the org (members view it; admins and the owner edit it). */
  shared: Defaulted<number>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/** Dashboards (migration 0080, ADR 0056): a dashboard spec owned by a user, optionally shared. */
export interface CoreDashboardsTable {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  shared: Defaulted<number>;
  /** JSON dashboard spec: filters, widgets and their layout. */
  spec: JsonText;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/** Each user's Home dashboard (migration 0080). No row: the shipped Overview. */
export interface CoreUserHomeTable {
  user_id: string;
  dashboard_id: string;
  updated_at: Timestamp;
}

/** Typed extension settings (migration 0080, ADR 0058). */
export interface CoreExtensionSettingsTable {
  extension_id: string;
  value: JsonText;
  updated_at: Timestamp;
  updated_by: string | null;
}

export interface CoreAuditTable {
  id: string;
  at: Timestamp;
  operation: string;
  risk: AuditRisk;
  actor: AuditActor;
  user_id: string | null;
  origin: JsonText;
  input: JsonText;
  result: JsonText | null;
  gate_decision: AuditGateDecision;
  outcome: AuditOutcome;
  error: JsonText | null;
  /** The pending action this row queued (outcome review) or applied (migration 0010). */
  pending_action_id: Defaulted<string | null>;
}

export interface CoreAuditChangesTable {
  id: Generated<number>;
  audit_id: string;
  object_type: string;
  record_id: string;
  action: AuditChangeAction;
  /** JSON `{ "<field>": { before, after } }`. */
  diff: JsonText;
  at: Timestamp;
}

/**
 * A sanctioned redaction of one audit row or field-change row (migration 0008, ADR 0019).
 * Append-only. Inserting one applies the canonical "[erased]" redaction to its target by trigger.
 */
export interface CoreAuditRedactionsTable {
  id: Generated<number>;
  audit_id: string | null;
  change_id: number | null;
  object_type: string;
  record_id: string;
  operation: string;
  user_id: string | null;
  at: Timestamp;
}

export interface CoreSearchDocsTable {
  id: Generated<number>;
  object_type: string;
  record_id: string;
  title: string;
  body: string;
}

/** The FTS5 index over core_search_docs. Query with `MATCH`; join back on `rowid = docs.id`. */
export interface CoreSearchTable {
  rowid: number;
  title: string;
  body: string;
  rank: number;
}

// --- rec_* read views (migration 0007). Read-only: never write to these. ----------------------

export interface CrmUsersView {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  pack_role: string | null;
  granted_permissions: string | null;
  image: string | null;
  created_at: string;
}

export interface CrmPeopleView {
  id: string;
  display_name: string;
  given_name: string | null;
  family_name: string | null;
  primary_email: string | null;
  /** JSON array of strings. */
  emails: JsonText;
  primary_phone: string | null;
  primary_affiliation_id: string | null;
  job_title: string | null;
  organisation_id: string | null;
  organisation_name: string | null;
  location: string | null;
  timezone: string | null;
  owner_id: string | null;
  avatar_key: string | null;
  /** JSON array of tag names. */
  tags: JsonText;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface CrmOrganisationsView {
  id: string;
  name: string;
  primary_domain: string | null;
  /** JSON array of strings. */
  domains: JsonText;
  website: string | null;
  industry: string | null;
  parent_id: string | null;
  parent_name: string | null;
  owner_id: string | null;
  avatar_key: string | null;
  current_people_count: number;
  /** JSON array of tag names. */
  tags: JsonText;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface CrmAffiliationsView {
  id: string;
  person_id: string;
  organisation_id: string;
  title: string | null;
  role: string | null;
  started_on: string | null;
  ended_on: string | null;
  is_current: number;
  is_primary: number;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface CrmActivitiesView {
  id: string;
  type: ActivityType;
  subject: string | null;
  body: string | null;
  payload: JsonText;
  occurred_at: Timestamp;
  author_user_id: string | null;
  author_actor: ActivityAuthorActor;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface CrmActivityLinksView {
  activity_id: string;
  object_type: string;
  record_id: string;
}

export interface CrmTasksView {
  id: string;
  title: string;
  notes: string | null;
  due_at: string | null;
  status: TaskStatus;
  completed_at: Timestamp | null;
  assignee_id: string | null;
  created_by: string | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface CrmTaskLinksView {
  task_id: string;
  object_type: string;
  record_id: string;
}

export interface CrmRecordTagsView {
  object_type: string;
  record_id: string;
  tag_id: string;
  tag: string;
}

export type ExtensionSource = "shipped" | "runtime";
export type ExtensionStatus = "active" | "disabled" | "quarantined";

/** Installed extensions (migration 0020). */
/** An extension in the workspace (migration 1750, stage 68 step 3): its head and flags. */
export interface CoreExtensionSourceTable {
  extension_id: string;
  head: string | null;
  changed: ColumnType<boolean, boolean | undefined, boolean>;
  ejected_at: ColumnType<string | null, string | Date | null | undefined, string | Date | null>;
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
  at: ColumnType<string, string | Date, string | Date>;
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
  stored_at: ColumnType<string, string | Date | undefined, string | Date>;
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
  status_reason: string | null;
  version: string;
  commit_oid: string;
  last_good_commit: string | null;
  manifest: string;
  failure_count: ColumnType<number, number | undefined, number>;
  user_id: string;
  installed_at: string;
  installed_by: string | null;
  updated_at: string;
  /**
   * The manifest as declared, parts and all (stage 78 step 5, migration 1810); null when it
   * declares no parts, and `manifest` is the declaration. `manifest` is what is live: the
   * declaration with the parts that are on merged in.
   */
  declared: ColumnType<string | null, string | null | undefined, string | null>;
  /**
   * The same declaration, its keys in the order the pack wrote them, which `declared` (jsonb) does
   * not keep (migration 2710): what a part turning on makes the live manifest from. Null on a row
   * written before it, until the pack is next installed.
   */
  declared_as_written: ColumnType<string | null, string | null | undefined, string | null>;
  /** The switchable parts the product turns on for it: a JSON array of part names. */
  features: ColumnType<string, string | undefined, string>;
  /** The parts on at its last install or reconcile: a JSON array of part names. */
  parts_on: ColumnType<string, string | undefined, string>;
}

export interface CoreExtensionVersionsTable {
  extension_id: string;
  commit_oid: string;
  version: string;
  manifest: string;
  installed_at: string;
  installed_by: string | null;
}

export interface CoreExtensionRunsTable {
  id: string;
  extension_id: string;
  commit_oid: string | null;
  kind: "tool" | "manifest" | "automation";
  name: string | null;
  actor: string | null;
  user_id: string | null;
  started_at: string;
  duration_ms: number;
  outcome: "ok" | "error" | "timeout";
  error: string | null;
  logs: ColumnType<string, string | undefined, string>;
  operations: ColumnType<string, string | undefined, string>;
  /** Migration 1765 (stage 69): the sandbox's numbers for the run. */
  sandbox_cold: ColumnType<boolean | null, boolean | null | undefined, boolean | null>;
  sandbox_init_ms: ColumnType<number | null, number | null | undefined, number | null>;
  sandbox_memory_mb: ColumnType<number | null, number | null | undefined, number | null>;
}

/** Migration 0130 (ADR 0130): an installed extension's automation. */
export interface CoreAutomationsTable {
  id: string;
  extension_id: string;
  key: string;
  label: string;
  trigger_type: string;
  trigger_object: string | null;
  spec: string;
  commit_oid: string | null;
  enabled: ColumnType<number, number | undefined, number>;
  paused_reason: string | null;
  paused_at: string | null;
  removed_at: string | null;
  /** A routine's owner (ADR 0343); null for an extension's automation. */
  owner_user_id: ColumnType<string | null, string | null | undefined, string | null>;
  scope: ColumnType<"org" | "personal", "org" | "personal" | undefined, "org" | "personal">;
  created_at: string;
  updated_at: string;
}

/** A personal routine (ADR 0343): what its core_automations row does not hold. */
export interface CoreRoutineTable {
  id: string;
  automation_id: string;
  owner_user_id: string;
  name: string;
  what: string;
  asked: string | null;
  asked_at: string | null;
  definition: string;
  draft_id: string | null;
  paused_until: string | null;
  last_delivered_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export type AutomationRunStatus =
  | "queued"
  | "running"
  | "waiting"
  | "review"
  | "completed"
  | "failed"
  | "cancelled"
  | "expired"
  | "skipped";

/** Migration 0130: one automation run (or test run). */
export interface CoreAutomationRunsTable {
  id: string;
  automation_id: string;
  extension_id: string;
  commit_oid: string | null;
  workflow_id: string | null;
  trigger: string;
  record_object: string | null;
  record_id: string | null;
  status: AutomationRunStatus;
  status_reason: string | null;
  test: ColumnType<number, number | undefined, number>;
  depth: ColumnType<number, number | undefined, number>;
  root_event_id: string | null;
  steps: ColumnType<string, string | undefined, string>;
  writes: ColumnType<number, number | undefined, number>;
  change_set_id: string | null;
  wait_until: string | null;
  retry_of: string | null;
  replay_of: string | null;
  report: string | null;
  error: string | null;
  started_at: string;
  updated_at: string;
  finished_at: string | null;
}

/** Migration 0130: records an automation run touched. */
export interface CoreAutomationRunRecordsTable {
  object_type: string;
  record_id: string;
  run_id: string;
  role: string;
  at: string;
}

/** Migration 0130: per-automation run and write counts per UTC hour (rails). */
export interface CoreAutomationCountersTable {
  automation_id: string;
  hour: string;
  runs: ColumnType<number, number | undefined, number>;
  writes: ColumnType<number, number | undefined, number>;
}

/** Migration 0131 (ADR 0132): the in-app notification centre. */
export interface CoreNotificationsTable {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  source: ColumnType<string, string | undefined, string>;
  dedupe_key: string | null;
  read_at: string | null;
  created_at: string;
  /** Migration 0851 (stage 44): shown to the person only, never to an AI acting for them. */
  human_only: ColumnType<number, number | undefined, number>;
}

/** Migration 0170 (ADR 0170): a person's consent that an automation uses a connection. */
export interface CoreAutomationBindingTable {
  automation_id: string;
  slot: string;
  gatekeeper: string;
  purpose: string;
  connection_id: string;
  bound_by: string;
  bound_at: string;
  revoked_at: string | null;
  revoked_by: string | null;
  revoke_reason: string | null;
}

/**
 * Migration 1755 (stage 68 step 5): the queue of our own, in the client's schema. A job: its kind,
 * a key for a one-off wake-up, its payload, when it is due, its claim and its state.
 */
export interface CoreJobsTable {
  id: string;
  kind: string;
  key: string | null;
  payload: ColumnType<unknown, string, string>;
  due_at: string;
  attempts: ColumnType<number, number | undefined, number>;
  claim: string | null;
  claim_expires_at: string | null;
  state: ColumnType<
    "waiting" | "done" | "dead",
    "waiting" | "done" | "dead" | undefined,
    "waiting" | "done" | "dead"
  >;
  last_error: string | null;
  created_at: string;
  finished_at: string | null;
}

/** Migration 1755: a schedule's firing, one per schedule and minute. */
export interface CoreScheduleFiringsTable {
  schedule: string;
  minute: string;
  fired_at: string;
}

/**
 * Migration 1757 (stage 68 step 6): a workflow instance of the engine of our own, in the client's
 * schema: its workflow, params, status, output or error, and the lease of the slice running it.
 */
export interface CoreWorkflowInstancesTable {
  id: string;
  workflow: string;
  params: ColumnType<unknown, string, string>;
  status: ColumnType<
    WorkflowInstanceStatus,
    WorkflowInstanceStatus | undefined,
    WorkflowInstanceStatus
  >;
  output: ColumnType<unknown, string | null | undefined, string | null>;
  error: string | null;
  lease: string | null;
  lease_expires_at: string | null;
  pending: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: string;
  updated_at: string;
  finished_at: string | null;
}

/** A workflow instance's status. */
export type WorkflowInstanceStatus =
  | "queued"
  | "running"
  | "waiting"
  | "complete"
  | "errored"
  | "terminated";

/** Migration 1757: a step a workflow instance has taken, by name. */
export interface CoreWorkflowStepsTable {
  instance_id: string;
  name: string;
  state: "waiting" | "done" | "failed";
  result: ColumnType<unknown, string | null | undefined, string | null>;
  error: ColumnType<unknown, string | null | undefined, string | null>;
  attempts: ColumnType<number, number | undefined, number>;
  wake_at: string | null;
  updated_at: string;
}

/**
 * Migration 1790 (stage 73 step 2): the connections process's plain state of a connection, by part
 * and key (its meta, a connect flow, the account record, each bound resource, hooks, sync).
 */
export interface CoreConnectionStateTable {
  connection_id: string;
  part: string;
  key: string;
  value: ColumnType<unknown, string, string>;
  updated_at: string;
}

/** Migration 1790: a connection's credentials, sealed with the connections process's key. */
export interface CoreConnectionSecretTable {
  connection_id: string;
  name: string;
  sealed: string;
  updated_at: string;
}

/**
 * Migration 1970 (ADR 1640): a customer's link to one record, by the hash of its token. Each
 * email has its own; `revoked_at` ends one for good.
 */
export interface CoreRecordLinkTable {
  id: string;
  object: string;
  record_id: string;
  token_hash: string;
  created_at: string;
  created_by: string;
  revoked_at: string | null;
}

/** Migration 1790: the action journal: each outbound action a gatekeeper submitted. */
export interface CoreConnectionActionTable {
  connection_id: string;
  resource_key: string;
  action: number;
  status: "pending" | "applied" | "rejected";
  body: ColumnType<unknown, string, string>;
  created_at: string;
  updated_at: string;
}

/** Migration 2010 (ADR 1690): address lookups made in a day, for everyone and for outside callers. */
export interface CoreAddressLookupDayTable {
  /** YYYY-MM-DD. */
  day: string;
  who: "all" | "outside";
  lookups: Generated<number>;
}

/** Migration 1790: an inbound event a gatekeeper verified, kept with its id until delivered. */
export interface CoreConnectionEventTable {
  connection_id: string;
  event_id: string;
  resource_key: string;
  vendor: string;
  type: string;
  payload: ColumnType<unknown, string, string>;
  received_at: string;
  delivered_at: string | null;
}

/** Migration 1757: an event sent to a workflow instance, kept until a wait takes it. */
export interface CoreWorkflowEventsTable {
  id: string;
  instance_id: string;
  type: string;
  payload: ColumnType<unknown, string | null | undefined, string | null>;
  received_at: string;
  taken_by: string | null;
}

/** Migration 0172 (ADR 0172): a person's notification channels per type and the digest. */
export interface CoreNotificationPreferenceTable {
  user_id: string;
  channels: ColumnType<string, string | undefined, string>;
  digest: ColumnType<number, number | undefined, number>;
  /** Migration 0210 (ADR 0206): the in-app daily digest, on by default. */
  digest_in_app: ColumnType<number, number | undefined, number>;
  updated_at: string;
}

/** Migration 0200: the in-app assistant's conversation list (ADR 0200). */
export interface CoreAssistantConversationTable {
  id: string;
  user_id: string;
  title: string;
  context: string | null;
  turns: ColumnType<number, number | undefined, number>;
  preview: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: ColumnType<string | null, string | null | undefined, string | null>;
}

/**
 * Migration 0270 (ADR 0019 / ADR 0200 amendments): the people and organisations (`per_…`,
 * `org_…`) and email addresses (`email:<sha256>`) an assistant conversation referenced, so an
 * erase can find the conversations to scrub.
 */
export interface CoreAssistantConversationRefsTable {
  conversation_id: string;
  ref: string;
}

/**
 * Migration 0350 (ADR 0340): one assistant thread per user. The thread itself is rows of its own
 * (migrations 1780 and 1782); this row is its bookkeeping (turns, unread, preview).
 */
export interface CoreAssistantThreadTable {
  id: string;
  user_id: string;
  turns: ColumnType<number, number | undefined, number>;
  unread: ColumnType<number, number | undefined, number>;
  preview: string | null;
  compaction: string | null;
  last_activity_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Migration 0350 (ADR 0340, ADR 0019 amendment): the people, organisations and email hashes a
 * thread referenced, so an erase can find the threads to scrub.
 */
export interface CoreAssistantThreadRefsTable {
  thread_id: string;
  ref: string;
}

/** Migration 0352 (ADR 0342): what each person's assistant remembers, and team lines. */
export interface CoreMemoryTable {
  id: string;
  /** The owner; null for team lines. */
  user_id: string | null;
  kind: "personal" | "shortcut" | "style" | "conditional" | "team";
  text: string;
  /** JSON `{ object, filter }` for conditional lines. */
  condition: string | null;
  condition_label: string | null;
  status: "active" | "proposed" | "paused";
  source_thread_id: string | null;
  source_message_seq: number | null;
  /** JSON: what checked the line before it was saved. */
  checked: string | null;
  author_id: string | null;
  /** JSON: team lines' changes, oldest first. */
  history: string | null;
  active_since: string | null;
  created_at: string;
  updated_at: string;
}

export type AgentJobState =
  | "awaiting_confirm"
  | "refused"
  | "queued"
  | "running"
  | "paused"
  | "done"
  | "stopped"
  | "failed"
  | "cancelled";

/** Migration 0371 (ADR 0344): one agent (a job, in code) and what stays when it is done. */
export interface CoreAgentJobTable {
  id: string;
  user_id: string;
  /** `extension`: a pack's own code (migration 1740; `plugin` before). */
  starter_kind: "user" | "routine" | "extension";
  starter_id: string;
  profile: string | null;
  role: string;
  title: string;
  brief: string;
  records: JsonText;
  access: JsonText;
  budget: JsonText;
  mode: "awaited" | "background";
  review_everything: Defaulted<number>;
  state: AgentJobState;
  judged: Defaulted<JsonText | null>;
  justification: Defaulted<string | null>;
  progress: Defaulted<JsonText | null>;
  steps: Defaulted<number>;
  spent_microusd: Defaulted<number>;
  fields_filled: Defaulted<number>;
  result: Defaulted<string | null>;
  error: Defaulted<string | null>;
  started_at: Defaulted<Timestamp | null>;
  finished_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/** Migration 0371: the people, organisations and email hashes a job names. */
export interface CoreAgentJobRefsTable {
  job_id: string;
  ref: string;
}

/** Migration 0352 (ADR 0342): the people, organisations and email hashes a memory line names. */
export interface CoreMemoryRefsTable {
  memory_id: string;
  ref: string;
}

/** Migration 0352 (ADR 0342): memory paused per person (no row: on). */
export interface CoreMemorySettingsTable {
  user_id: string;
  paused: ColumnType<number, number | undefined, number>;
  updated_at: string;
}

/**
 * Migration 0330 (ADR 0320): erased people's addresses, as `sha256:<hex>` of the lower-cased
 * address (never the address), so sync does not collect them again.
 */
export interface CoreErasedAddressTable {
  hash: string;
  object_type: "person" | "organisation";
  erased_at: string;
  erased_by: string | null;
}

/**
 * Migration 0401 (stage 22, ADR 0402): a customer account, a Person who can sign in. Never a
 * core_user. Better Auth's user model for customers (packages/auth/src/customer-auth.ts).
 */
export interface CoreCustomerTable {
  id: string;
  /** Null until the first sign-in links it, and while link_state is `needs_merge`. */
  person_id: Defaulted<string | null>;
  email: string;
  email_verified: Defaulted<number>;
  status: Defaulted<CustomerStatus>;
  link_state: Defaulted<CustomerLinkState>;
  created_at: DateColumn;
  updated_at: DateColumn;
  last_sign_in_at: Defaulted<string | null>;
}
export type CustomerStatus = "active" | "disabled";
export type CustomerLinkState = "linked" | "needs_merge";

/** Migration 0401: a customer's session. No client address and no user agent, by design. */
export interface CoreCustomerSessionTable {
  id: string;
  customer_id: string;
  token: string;
  expires_at: DateColumn;
  created_at: DateColumn;
  updated_at: DateColumn;
}

/** Migration 0401: a customer's one-time sign-in code (hashed). */
export interface CoreCustomerVerificationTable {
  id: string;
  identifier: string;
  value: string;
  expires_at: DateColumn;
  created_at: DateColumn;
  updated_at: DateColumn;
}

/**
 * Migration 0730 (stage 43 step 3, ADR 0581): a practitioner account, an outside person the
 * business invited, with their own sign-in. Never a core_user and never a core_customer. Better
 * Auth's user model for practitioners (packages/auth/src/practitioner-auth.ts).
 */
export interface CorePractitionerTable {
  id: string;
  person_id: string;
  email: string;
  email_verified: Defaulted<number>;
  name: string;
  discipline: string;
  practice_id: Defaulted<string | null>;
  status: Defaulted<PractitionerStatus>;
  invited_by: string;
  invited_at: string;
  activated_at: Defaulted<string | null>;
  ended_at: Defaulted<string | null>;
  ended_by: Defaulted<string | null>;
  ended_reason: Defaulted<string | null>;
  last_sign_in_at: Defaulted<string | null>;
  created_at: DateColumn;
  updated_at: DateColumn;
}
export type PractitionerStatus = "invited" | "active" | "ended";

/** Migration 0730: a practitioner's session. No client address and no user agent, by design. */
export interface CorePractitionerSessionTable {
  id: string;
  practitioner_id: string;
  token: string;
  expires_at: DateColumn;
  created_at: DateColumn;
  updated_at: DateColumn;
}

/** Migration 0730: a practitioner's one-time sign-in code (hashed). */
export interface CorePractitionerVerificationTable {
  id: string;
  identifier: string;
  value: string;
  expires_at: DateColumn;
  created_at: DateColumn;
  updated_at: DateColumn;
}

/**
 * Migration 0990 (stage 48, ADR 0712): a request to change an account's sign-in address, waiting
 * for the code emailed to the new address. One open per account; the code only as a hash.
 */
export interface CoreCustomerEmailChangeTable {
  id: string;
  customer_id: string;
  new_email: string;
  /** The new address's mailbox (`mailboxKey`), for counting requests only. */
  new_mailbox: string;
  old_email: string;
  /** `customer`, or the staff user id of the admin who started it. */
  started_by: string;
  code_hash: string;
  expires_at: string;
  tries_left: Defaulted<number>;
  created_at: string;
  confirmed_at: Defaulted<string | null>;
  ended_at: Defaulted<string | null>;
  end_reason: Defaulted<CustomerEmailChangeEnd | null>;
}
export type CustomerEmailChangeEnd = "replaced" | "cancelled" | "tries" | "in_use" | "unsent";

/** Migration 0401: an address staff invited to sign up. */
export interface CoreCustomerInviteTable {
  email: string;
  invited_by: string;
  invited_at: string;
}

/**
 * Migration 0410 (stage 23, ADR 0416): a write over the HTTP surface that committed, by its
 * Idempotency-Key. Inserted in the write's own batch.
 */
export interface CoreIdempotencyKeyTable {
  scope: string;
  idempotency_key: string;
  operation: string;
  input_hash: string;
  claim: string;
  status: number | null;
  response: string | null;
  created_at: string;
}

/** Migration 0410: a key whose call is running, so a second call with it waits. */
/** Migration 0411 (stage 23, ADR 0419): a native app's session. Token hashes only. */
export interface CoreDeviceSessionTable {
  id: string;
  audience: "staff" | "customer";
  user_id: string | null;
  customer_id: string | null;
  device_name: string;
  access_hash: string;
  access_expires_at: string;
  refresh_hash: string;
  used_refresh_hashes: Defaulted<string>;
  created_at: string;
  last_used_at: string;
  /** The refresh token just rotated past, hashed (migration 1505: the lost answer's grace). */
  previous_refresh_hash: Defaulted<string | null>;
  previous_rotated_at: Defaulted<string | null>;
  /** That rotation's answer, sealed under a key only the previous refresh token gives. */
  successor_sealed: Defaulted<string | null>;
  /** When the session last had an answer again (at most once in 24 hours). */
  grace_answered_at: Defaulted<string | null>;
}

/** A staff invite (migration 0490, ADR 0455). */
export interface CoreUserInviteTable {
  id: string;
  /** Lower case. */
  email: string;
  role: UserRole;
  pack_role: string | null;
  /** JSON list of permission names, or null. */
  granted_permissions: string | null;
  invited_by: string;
  created_at: string;
  updated_at: string;
  expires_at: string;
  accepted_at: string | null;
  accepted_user_id: string | null;
  revoked_at: string | null;
  revoked_by: string | null;
  /** Migration 2660 (ADR 2461): invited as a manager, and the locations they will work at. */
  manager: Defaulted<boolean>;
  /** JSON list of location ids, or null for everywhere. */
  locations: Defaulted<string | null>;
}

/** A pending confirmation of a staff account's own address (migration 0492, ADR 0457). */
export interface CoreEmailConfirmationTable {
  user_id: string;
  email: string;
  code_hash: string;
  attempts: ColumnType<number, number | undefined, number>;
  created_at: string;
  expires_at: string;
}

/** The one-time token of /native/staff-sign-in's confirm page (migration 0492, ADR 0457). */
export interface CoreNativeSignInConfirmTable {
  token_hash: string;
  user_id: string;
  redirect_uri: string;
  challenge: string;
  state: string;
  created_at: string;
  expires_at: string;
}

/** A one-time code for native staff sign-in through the system browser (migration 0490). */
export interface CoreNativeHandoffTable {
  code_hash: string;
  user_id: string;
  challenge: string;
  redirect_uri: string;
  created_at: string;
  expires_at: string;
}

/** Wrong guesses per client address, group and hour (migration 1450, ADR 0940). */
export interface CoreWrongGuessTable {
  /** SHA-256 of who (an account, or an address's key), the order and the group: never an address. */
  guess_key: string;
  window_start: string;
  wrong: Generated<number>;
  /** Set when the caller went over: their codes are refused until then. */
  locked_until: string | null;
}

/** Files of a client's screen versions, by hash (migration 1490, ADR 0961): stored once each. */
export interface CoreScreenBlobTable {
  sha256: string;
  size: number;
  /** Where its bytes are in the files binding: `screens/<sha256>/<the version that stored it>`. */
  object_key: string;
  stored_at: string;
  last_put_at: string;
}

/** A screen version, open while its files are put, then sealed and never changed (migration 1490). */
export interface CoreScreenVersionTable {
  id: string;
  /** What it is the built output of: only `web` (a client's web app) for now. */
  kind: "web";
  state: "open" | "sealed";
  created_at: string;
  created_by: string;
  expires_at: string | null;
  sealed_at: string | null;
  sealed_by: string | null;
  /** The canonical manifest (`canonicalScreenVersionManifest`, `@composable-os/sdk`). */
  manifest: string | null;
  manifest_sha256: string | null;
  entry: string | null;
  contract: string | null;
  build_tool: string | null;
  file_count: number | null;
  total_bytes: number | null;
}

/** A sealed screen version's files: exactly its manifest's (migration 1490). */
export interface CoreScreenVersionFileTable {
  version_id: string;
  path: string;
  sha256: string;
  size: number;
  /** Decided by the host from the path's extension, never taken from the upload. */
  content_type: string;
}

/** The files an open screen version has been sent (migration 1490). */
export interface CoreScreenVersionUploadTable {
  version_id: string;
  sha256: string;
  size: number;
  received_at: string;
}

/** A sealed screen version kept whatever its age: published, or published lately (migration 1490). */
export interface CoreScreenVersionHoldTable {
  version_id: string;
  reason: string;
  until: string | null;
  created_at: string;
}

/** What one day added to a client's screen versions: begun, and bytes newly stored (migration 1490). */
export interface CoreScreenDayTable {
  day: string;
  versions: Generated<number>;
  bytes: Generated<number>;
}

export interface CoreIdempotencyClaimTable {
  scope: string;
  idempotency_key: string;
  operation: string;
  input_hash: string;
  claim: string;
  claimed_at: string;
}

/**
 * Migration 0402 (stage 22, ADR 0402): a request to erase a Person, made when a customer deletes
 * their account. Staff erase the person (status `erased`) or decline with a reason.
 */
export interface CoreEraseRequestTable {
  id: string;
  person_id: string;
  customer_id: Defaulted<string | null>;
  requested_at: string;
  due_at: string;
  status: Defaulted<EraseRequestStatus>;
  decline_reason: Defaulted<string | null>;
  closed_at: Defaulted<string | null>;
  closed_by: Defaulted<string | null>;
  last_notified_at: Defaulted<string | null>;
}
export type EraseRequestStatus = "open" | "erased" | "declined";

/** Migration 0440 (stage 26, ADR 0430): a record's capacity counter. */
export interface CoreCapacityTable {
  object_type: string;
  record_id: string;
  /** Null: unlimited. */
  places: Defaulted<number | null>;
  held: Defaulted<number>;
  taken: Defaulted<number>;
  pool_object_type: Defaulted<string | null>;
  pool_record_id: Defaulted<string | null>;
  updated_at: string;
  /**
   * Migration 2090 (ADR 1930): set on a thing sold that is counted as the record its pool names, to
   * the place its sales come off first.
   */
  sold_from: Defaulted<string | null>;
}

/** Migration 0440: places claimed from a counter (and its pool) for an order line or booking. */
export interface CoreCapacityClaimTable {
  id: string;
  object_type: string;
  record_id: string;
  pool_object_type: Defaulted<string | null>;
  pool_record_id: Defaulted<string | null>;
  quantity: number;
  state: Defaulted<CapacityClaimState>;
  for_type: string;
  for_id: string;
  created_at: string;
  updated_at: string;
  confirmed_at: Defaulted<string | null>;
  released_at: Defaulted<string | null>;
}
export type CapacityClaimState = "held" | "confirmed" | "released";

/**
 * Migration 0930 (stage 37, ADR 0680): the stock ledger. Every change of a stock record's count,
 * append-only (no update, delete or replace), each at a place ('default' until several).
 */
export interface CoreStockMovementTable {
  id: string;
  object_type: string;
  record_id: string;
  place: Defaulted<string>;
  /** Signed: in is positive, out negative. */
  quantity: number;
  kind: StockMovementKind;
  source_type: string;
  source_id: string;
  /** The staff account; null when the host made it (a paid order's sale). */
  by_user: string | null;
  at: string;
  note: string | null;
  /** Minor units, for what was received. */
  unit_cost: number | null;
}

/**
 * How many of a record each place holds (migration 1960, stage 105): the ledger's sum for the
 * record at the place, kept by the database on every ledger insert. Nothing else writes one.
 */
export interface CoreStockLevelTable {
  object_type: string;
  record_id: string;
  place: string;
  on_hand: number;
  updated_at: string;
}
/**
 * Migration 0931 (stage 37, ADR 0681): a stock record at or below its reorder level now, and the
 * crossing its low-stock notice was told for.
 */
export interface CoreStockLowTable {
  object_type: string;
  record_id: string;
  crossing: string;
  since: string;
  told_at: string | null;
}
export type StockMovementKind =
  | "opening"
  | "received"
  | "sold"
  | "returned"
  | "written_off"
  | "counted"
  | "adjusted"
  | "used"
  | "moved_out"
  | "moved_in";

/**
 * Migration 0650 (ADR 0540): a family link. While live (`ended_at` null) the guardian, signed in
 * as a customer, reads and acts for the dependant where an object's customer declaration opts in.
 */
export interface CorePersonLinkTable {
  id: string;
  kind: Defaulted<"guardian">;
  guardian_id: string;
  dependant_id: string;
  note: Defaulted<string | null>;
  created_by: string;
  created_at: string;
  ended_at: Defaulted<string | null>;
  ended_by: Defaulted<string | null>;
  end_reason: Defaulted<string | null>;
  kept_at: Defaulted<string | null>;
  told_at: Defaulted<string | null>;
}

/** A kind of proof a business takes (migration 2500, ADR 2300): Student, Senior, a company. */
export interface CoreProofKindTable {
  id: string;
  name: string;
  ask: Defaulted<string | null>;
  lasts: Defaulted<"months" | "until">;
  months: Defaulted<number | null>;
  until_month: Defaulted<number | null>;
  until_day: Defaulted<number | null>;
  state: Defaulted<"open" | "closed">;
  created_at: string;
  created_by: Defaulted<string | null>;
  updated_at: string;
  updated_by: Defaulted<string | null>;
}

/** One person's proof (ADR 2301): it counts while approved and its day has not passed. */
export interface CorePersonProofTable {
  id: string;
  person_id: string;
  kind_id: string;
  state: "waiting" | "approved" | "refused" | "ended";
  sent_by: "person" | "guardian" | "staff";
  sent_at: string;
  good_until: Defaulted<string | null>;
  decided_by: Defaulted<string | null>;
  decided_at: Defaulted<string | null>;
  words: Defaulted<string | null>;
  told_at: Defaulted<string | null>;
  rev: Defaulted<number>;
}

/** A person's postcode, for what is for locals (ADR 2300). Never on core_person. */
export interface CorePersonPostcodeTable {
  person_id: string;
  postcode: string;
  given_by: "person" | "guardian" | "staff";
  set_by: Defaulted<string | null>;
  set_at: string;
}

/** The emails about proof and a price that will change (ADRs 2301 and 2302), sent once each. */
export interface CoreOfferMailTable {
  id: string;
  person_id: string;
  what: "proof_approved" | "proof_refused" | "proof_ending" | "price_changing";
  about_id: string;
  detail: Defaulted<string | null>;
  to_address: string;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: Defaulted<number>;
  next_at: Defaulted<string | null>;
  claimed_at: Defaulted<string | null>;
  sent_at: Defaulted<string | null>;
  pending_action_id: Defaulted<string | null>;
  error: Defaulted<string | null>;
  created_at: string;
}

/** What a membership is paid instead of its usual price, and why (ADR 2302). */
export interface CoreSubscriptionDealTable {
  subscription_id: string;
  source: "offer" | "price";
  kind: Defaulted<"code" | "automatic" | null>;
  discount_object: Defaulted<string | null>;
  discount_id: Defaulted<string | null>;
  title: string;
  off_kind: Defaulted<"percent" | "amount" | "price" | null>;
  off_value: Defaulted<number | null>;
  plan_id: string;
  price_id: Defaulted<string | null>;
  amount: number;
  interval: "week" | "month" | "year";
  interval_count: number;
  usual_amount: number;
  usual_price_id: Defaulted<string | null>;
  usual_interval: "week" | "month" | "year";
  usual_interval_count: number;
  payments: Defaulted<number | null>;
  holds: Defaulted<string | null>;
  steps: Defaulted<string | null>;
  child: Defaulted<number | null>;
  next: Defaulted<string | null>;
  state: "opened" | "running" | "over";
  check_at: Defaulted<string | null>;
  told_amount: Defaulted<number | null>;
  created_at: string;
  updated_at: string;
}

/** Migration 2260 (ADR 2060): a hold on one Person, live from `starts_at` until it ends, by the clock. */
export interface CorePersonStopTable {
  id: string;
  person_id: string;
  kind: "staff" | "health" | "suspended" | "missed" | "owing" | "other";
  covers: "bookings" | "door" | "both";
  /** What the person reads. */
  words: string | null;
  /** Private: only a person with `people:hold` reads it. */
  note: string | null;
  starts_at: string;
  ends_at: string | null;
  set_by: string | null;
  set_at: string;
  ended_at: Defaulted<string | null>;
  ended_by: Defaulted<string | null>;
  rev: Defaulted<number>;
}

/** Migration 2570 (ADR 2370). What a yes does, question by question. */
export interface CoreHealthQuestionTable {
  document_id: string;
  question_key: string;
  does: "tell" | "read" | "letter" | "days";
  days: Defaulted<number | null>;
  only_records: Defaulted<string>;
  updated_at: string;
  updated_by: Defaulted<string | null>;
}

/** Migration 2570 (ADR 2370). One thing to look at about one Person, and what came of it. No answer is in it. */
export interface CoreHealthCheckTable {
  id: string;
  person_id: Defaulted<string | null>;
  source: "form" | "hurt";
  document_id: Defaulted<string | null>;
  acceptance_id: Defaulted<string | null>;
  need: "read" | "letter" | "form" | "days";
  only_records: Defaulted<string>;
  state: "open" | "ok";
  opened_at: string;
  opened_by: Defaulted<string | null>;
  note: Defaulted<string | null>;
  waiting_since: Defaulted<string | null>;
  ends_at: Defaulted<string | null>;
  asked: Defaulted<string | null>;
  coach_line: Defaulted<string | null>;
  good_until: Defaulted<string | null>;
  decided_by: Defaulted<string | null>;
  decided_at: Defaulted<string | null>;
  told_at: Defaulted<string | null>;
  reminded_at: Defaulted<string | null>;
  erased_at: Defaulted<string | null>;
  keep_until: Defaulted<string | null>;
  rev: Defaulted<number>;
}

/** Migration 2570 (ADR 2370). What the Person sent for it: a letter, or their own words. */
export interface CoreHealthSentTable {
  id: string;
  check_id: string;
  file_id: Defaulted<string | null>;
  words: Defaulted<string | null>;
  sent_at: string;
  sent_by: Defaulted<string | null>;
}

/** Migration 2570 (ADR 2370). Each thing staff said about it, kept. */
export interface CoreHealthDecisionTable {
  id: string;
  check_id: string;
  what: "ok" | "limits" | "more";
  good_until: Defaulted<string | null>;
  coach_line: Defaulted<string | null>;
  asked: Defaulted<string | null>;
  by_user: string;
  at: string;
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
  attempts: Defaulted<number>;
  next_at: Defaulted<string | null>;
  claimed_at: Defaulted<string | null>;
  sent_at: Defaulted<string | null>;
  pending_action_id: Defaulted<string | null>;
  error: Defaulted<string | null>;
  created_at: string;
}

/** Migration 2570 (ADR 2370). A membership not charged until its holder can train. */
export interface CoreHealthWaitTable {
  subscription_id: string;
  terms: string;
  state: "waiting" | "started" | "over";
  created_at: string;
  asked_at: Defaulted<string | null>;
  error: Defaulted<string | null>;
  starts_at: Defaulted<string | null>;
}

/** Migration 2430 (ADR 2230): what a parent asked of their family that staff read or answer. */
export interface CoreFamilyRequestTable {
  id: string;
  guardian_id: string;
  kind: "add" | "remove" | "sign_in";
  person_id: Defaulted<string | null>;
  given_name: Defaulted<string | null>;
  family_name: Defaulted<string | null>;
  birth_date: Defaulted<string | null>;
  email: Defaulted<string | null>;
  note: Defaulted<string | null>;
  state: "waiting" | "done" | "refused";
  created_at: string;
  decided_at: Defaulted<string | null>;
  decided_by: Defaulted<string | null>;
}

/** Migration 2430 (ADR 2232): a parent or guardian signs for a child. */
export interface CoreGuardianSigningTable {
  id: string;
  person_id: string;
  by: "guardian" | "link" | "paper";
  state: "waiting" | "signed" | "cancelled";
  guardian_id: Defaulted<string | null>;
  signer_name: string;
  signer_email: Defaulted<string | null>;
  relationship: Defaulted<string | null>;
  statement: Defaulted<string | null>;
  token_hash: Defaulted<string | null>;
  expires_at: Defaulted<string | null>;
  signed_on: Defaulted<string | null>;
  signed_at: Defaulted<string | null>;
  recorded_by: Defaulted<string | null>;
  created_at: string;
}

/** Migration 2430 (ADR 2233): a child too old for their plan on a birthday. */
export interface CoreAgeStepTable {
  id: string;
  subscription_id: string;
  person_id: string;
  plan_id: string;
  plan_title: string;
  birthday: string;
  age: number;
  what: "move" | "end" | "ask";
  happens_at: string;
  to_plan_id: Defaulted<string | null>;
  to_plan_title: Defaulted<string | null>;
  to_price_id: Defaulted<string | null>;
  to_amount: Defaulted<number | null>;
  to_interval: Defaulted<SubscriptionInterval | null>;
  to_interval_count: Defaulted<number | null>;
  state: "told" | "done" | "kept" | "cancelled";
  answered_by: Defaulted<string | null>;
  answered_at: Defaulted<string | null>;
  resume_asked_at: Defaulted<string | null>;
  created_at: string;
  updated_at: string;
}

/** Migration 2430 (ADRs 2232 to 2234): the emails about a family, sent once each. */
export interface CoreFamilyMailTable {
  id: string;
  what: "sign" | "signed" | "added" | "too_old" | "turning_18" | "turned_18" | "guest";
  child_id: string;
  person_id: Defaulted<string | null>;
  subject_id: string;
  to_address: string;
  token: Defaulted<string | null>;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: Defaulted<number>;
  next_at: Defaulted<string | null>;
  claimed_at: Defaulted<string | null>;
  sent_at: Defaulted<string | null>;
  pending_action_id: Defaulted<string | null>;
  error: Defaulted<string | null>;
  created_at: string;
}

/** Migration 2600 (ADR 2400): one thing staff did about one Person who broke a house rule. */
export interface CoreWarningTable {
  id: string;
  person_id: string;
  does: "note" | "warn" | "suspend" | "end" | "fee";
  rule_object: string | null;
  rule_id: string | null;
  /** The house rule's words as they were, or a set fee's name. */
  about: string | null;
  /** Private: only a person on the staff with `people:hold` reads it. */
  note: string | null;
  /** What they were told; null: nobody was. */
  told: string | null;
  given_by: string | null;
  given_at: string;
  starts_at: string | null;
  ends_at: string | null;
  stop_id: string | null;
  /** While it stands, what they hold stays paused. */
  stops_payments: Defaulted<boolean>;
  ending: "due" | "done" | null;
  /** Subscription id to "sent", "unknown" or the id of the approval its end waits for. */
  asked: Defaulted<string>;
  barred: Defaulted<boolean>;
  let_back_at: Defaulted<string | null>;
  let_back_by: Defaulted<string | null>;
  charge_id: string | null;
  amount: number | null;
  currency: string | null;
  ended_at: Defaulted<string | null>;
  ended_by: Defaulted<string | null>;
  taken_back_at: Defaulted<string | null>;
  taken_back_by: Defaulted<string | null>;
  taken_back_why: Defaulted<string | null>;
}

/** Migration 2600: the person's side of a warning, and what staff answered. */
export interface CoreWarningMessageTable {
  id: string;
  warning_id: string;
  by_staff: boolean;
  author_id: string | null;
  words: string;
  at: string;
}

/** Migration 2600 (ADR 2401): a booking a suspension or an ending took. */
export interface CoreWarningBookingTable {
  warning_id: string;
  object: string;
  record_id: string;
  title: string;
  starts_at: string;
  zone: string;
  how: "given_back" | "lost";
  /** The booking made in its place once it was taken back. */
  again_id: Defaulted<string | null>;
}

/** Migration 2600: one email about a warning. */
export interface CoreWarningMailTable {
  id: string;
  warning_id: string;
  person_id: string;
  what: "given" | "answer" | "taken_back";
  to_address: string;
  subject: string;
  words: string;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: Defaulted<number>;
  next_at: string | null;
  claimed_at: Defaulted<string | null>;
  sent_at: Defaulted<string | null>;
  pending_action_id: Defaulted<string | null>;
  error: Defaulted<string | null>;
  created_at: string;
}

/** Migration 2260 (ADR 2063): what one Person can book, until a moment. */
export interface CorePersonLimitTable {
  person_id: string;
  only_records: Defaulted<string>;
  hours: Defaulted<string>;
  ends_at: string | null;
  set_by: string | null;
  set_at: string;
  ended_at: Defaulted<string | null>;
  ended_by: Defaulted<string | null>;
  rev: Defaulted<number>;
}

/** Migration 2260 (ADR 2062): one email of a hold, when it starts and when it is over. */
export interface CorePersonStopMailTable {
  id: string;
  stop_id: string;
  person_id: string;
  what: "started" | "over";
  to_address: string;
  words: string | null;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: Defaulted<number>;
  next_at: string | null;
  claimed_at: Defaulted<string | null>;
  sent_at: Defaulted<string | null>;
  pending_action_id: Defaulted<string | null>;
  error: Defaulted<string | null>;
  created_at: string;
}

/** A section of a note kind's template (migration 1232). */
export interface NoteKindSection {
  key: string;
  label: string;
  hint: string | null;
  required: boolean;
}

/** Migration 1232 (stage 56 step 2, ADR 0833): a kind of note and its template. */
export interface CoreNoteKindTable {
  id: string;
  /** The shipped kinds' stable key; null for a business's own. */
  key: Defaulted<"note" | "session" | "sensitive" | "from_client" | null>;
  name: string;
  default_level: Defaulted<NoteLevel>;
  lowest_level: Defaulted<NoteLevel>;
  /** JSON: NoteKindSection[]. */
  sections: Defaulted<JsonText>;
  /** Read by record files (stage 56 step 3). */
  files_allowed: Defaulted<0 | 1>;
  /** Read by erase and retention (stage 56 step 7). */
  evidence: Defaulted<0 | 1>;
  retention_years: Defaulted<number | null>;
  active: Defaulted<0 | 1>;
  position: Defaulted<number>;
  created_by: Defaulted<string | null>;
  created_at: string;
  updated_by: Defaulted<string | null>;
  updated_at: string;
}

/**
 * Migration 1233 (stage 56 step 3, ADR 0834): a photo or PDF attached to a note, kept privately
 * in R2 at `key` (`files/<id>`). Unattached (`note_id` null) until its note is saved.
 */
export interface CoreNoteShareSeenTable {
  activity_id: string;
  customer_id: string;
  seen_at: string;
}

export interface CoreRecordFileTable {
  id: string;
  note_id: Defaulted<string | null>;
  key: string;
  name: string;
  type: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  bytes: number;
  width: Defaulted<number | null>;
  height: Defaulted<number | null>;
  sha256: string;
  uploaded_by: string;
  created_at: string;
  attached_at: Defaulted<string | null>;
  /** Migration 1910 (ADR 0834, amended): the record it belongs to, and its file field. */
  object_type: Defaulted<string | null>;
  record_id: Defaulted<string | null>;
  field: Defaulted<string | null>;
}

/**
 * Migration 2300 (stage 150, ADR 2100): a picture or a private file a member added, or a picture
 * staff added to what members read.
 */
export interface CoreMemberFileTable {
  id: string;
  use: "shared" | "private" | "profile";
  person_id: Defaulted<string | null>;
  customer_id: Defaulted<string | null>;
  user_id: Defaulted<string | null>;
  type: "image/jpeg" | "application/pdf";
  key: string;
  bytes: number;
  width: Defaulted<number | null>;
  height: Defaulted<number | null>;
  small_key: Defaulted<string | null>;
  small_bytes: Defaulted<number>;
  object_type: Defaulted<string | null>;
  record_id: Defaulted<string | null>;
  field: Defaulted<string | null>;
  attached_at: Defaulted<string | null>;
  hidden_at: Defaulted<string | null>;
  asked_at: Defaulted<string | null>;
  asked_by: Defaulted<string | null>;
  reviewed_at: Defaulted<string | null>;
  created_at: string;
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
  making_at: string | null;
}

/**
 * Migration 1830 (stage 89 step 5, ADR 1141): a person or an organisation on a record, in a role
 * the record's object declares (`parties: { roles }`).
 */
export interface CorePartyTable {
  id: string;
  object_type: string;
  record_id: string;
  person_id: Defaulted<string | null>;
  organisation_id: Defaulted<string | null>;
  role: string;
  note: Defaulted<string | null>;
  added_by: Defaulted<string | null>;
  created_at: string;
}

/** Migration 1231 (stage 56, ADR 0831): a staff account that looks after a Person. */
export interface CorePersonCarerTable {
  id: string;
  person_id: string;
  user_id: string;
  set_by: string;
  started_at: string;
  ended_at: Defaulted<string | null>;
  ended_by: Defaulted<string | null>;
}

/** Migration 1170 (stage 53 step 3, ADR 0800): a journey and its working copy. */
export interface CoreJourneyTable {
  id: string;
  name: string;
  kind: "service" | "promotional";
  status: Defaulted<"draft" | "live" | "paused" | "archived">;
  owner_id: Defaulted<string | null>;
  /** The working copy: JSON, checked by the host (`journeys/definition.ts`). */
  draft: string;
  draft_rev: Defaulted<number>;
  draft_updated_at: string;
  draft_updated_by: string;
  draft_updated_via: Defaulted<string>;
  draft_ai: Defaulted<number>;
  current_version_id: Defaulted<string | null>;
  starter: Defaulted<string | null>;
  created_at: string;
  created_by: string;
  status_at: Defaulted<string | null>;
  status_by: Defaulted<string | null>;
}

/** Migration 1170 (ADR 0800): a published version; the database refuses any update or delete. */
export interface CoreJourneyVersionTable {
  id: string;
  journey_id: string;
  number: number;
  definition: string;
  summary: string;
  hash: string;
  draft_rev: number;
  drafted_by: "person" | "assistant";
  published_at: string;
  published_by: string;
  requested_by: Defaulted<string | null>;
  requested_via: Defaulted<string | null>;
}

/** Migration 1170 (ADR 0800): one Person on one journey. */
export interface CoreJourneyEntryTable {
  id: string;
  journey_id: string;
  version_id: string;
  person_id: string;
  state: Defaulted<"active" | "waiting" | "held" | "finished" | "stopped">;
  step: string;
  next_at: Defaulted<string | null>;
  entered_at: string;
  entered_by: "signal" | "scan" | "birthday" | "person";
  entered_by_user: Defaulted<string | null>;
  cause_standing: "person" | "host" | "ai";
  cause_record: Defaulted<string | null>;
  ended_at: Defaulted<string | null>;
  stopped_by: Defaulted<string | null>;
  stop_reason: Defaulted<string | null>;
}

/** Migration 1170 (ADR 0800): what happened at a step of an entry; never words. */
export interface CoreJourneyStepLogTable {
  id: string;
  entry_id: string;
  step: string;
  at: string;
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
  detail: Defaulted<string | null>;
}

/** Migration 1410 (stage 65 step 3, ADR 0922): the booking-system copy's one row of settings. */
export interface CoreOutsideSettingsTable {
  id: number;
  source: Defaulted<"file">;
  enabled: Defaulted<number>;
  /** JSON array of outside type refs; null: every type of kind `membership`. */
  member_types: Defaulted<string | null>;
  manage_url: Defaulted<string | null>;
  book_url: Defaulted<string | null>;
  largest_age_days: Defaulted<number>;
  mappings: Defaulted<string>;
  updated_by: Defaulted<string | null>;
  updated_at: Defaulted<string | null>;
}

/** Migration 1410: one loaded list (counts only). */
export interface CoreOutsideListTable {
  id: string;
  kind: "members" | "timetable";
  source: "file";
  exported_on: string;
  loaded_by: string;
  loaded_at: string;
  row_count: Defaulted<number>;
  refused_count: Defaulted<number>;
  kept_count: Defaulted<number>;
  mapping: Defaulted<string>;
  state: Defaulted<"current" | "replaced" | "removed">;
  ended_at: Defaulted<string | null>;
  /** Migration 1413: when the admins were told it is 3 days from the largest age, and past it. */
  told_soon_at: Defaulted<string | null>;
  told_old_at: Defaulted<string | null>;
}

/** Migration 1410: an outside person kept from the current members list, and their link. */
export interface CoreOutsidePersonTable {
  ref: string;
  list_id: string;
  address: string | null;
  address_folded: string | null;
  given_name: string | null;
  family_name: string | null;
  member_status: "member" | "not_member" | "suspended" | "expired" | "ended" | "declined";
  active: number;
  why_kept: "member" | "pass" | "booked" | "staff";
  person_id: string | null;
  link_how: "address" | "staff" | null;
  link_by: string | null;
  link_why: string | null;
  linked_at: string | null;
}

/** Migration 1410. */
export interface CoreOutsideMembershipTypeTable {
  ref: string;
  list_id: string;
  name: string;
  kind: "membership" | "pass";
  active: number;
}

/** Migration 1410. */
export interface CoreOutsideMembershipTable {
  ref: string;
  list_id: string;
  person_ref: string;
  type_ref: string;
  name: string;
  kind: "membership" | "pass";
  status: "live" | "paused" | "ended" | "cancelled";
  from_date: string | null;
  until_date: string | null;
  uses_total: number | null;
  uses_left: number | null;
  renews: number;
}

/** Migration 1410. */
export interface CoreOutsideClassTypeTable {
  ref: string;
  list_id: string;
  name: string;
  description: string | null;
  active: number;
}

/** Migration 1410. */
export interface CoreOutsideClassTable {
  ref: string;
  list_id: string;
  class_type_ref: string;
  title: string;
  starts_at: string;
  ends_at: string;
  location_name: string | null;
  staff_ref: string | null;
  places: number | null;
  booked: number;
  waiting: number;
  cancelled: number;
}

/** Migration 1410. */
export interface CoreOutsideBookingTable {
  ref: string;
  list_id: string;
  class_ref: string;
  person_ref: string;
  state: "booked" | "waiting" | "attended" | "late_cancelled" | "no_show" | "cancelled";
}

/** Migration 1410: a coach as the booking system names them, and their link to a staff account. */
export interface CoreOutsideStaffTable {
  ref: string;
  list_id: string;
  display_name: string;
  address: string | null;
  active: number;
  user_id: string | null;
  link_how: "address" | "staff" | null;
  link_by: string | null;
  link_why: string | null;
  linked_at: string | null;
}

/** Migration 1410: an outside person or coach waiting for a person to link them. */
export interface CoreOutsideMatchTable {
  kind: "person" | "staff";
  ref: string;
  why: "several_people" | "shared_address" | "no_address";
  candidates: Defaulted<string>;
  created_at: string;
}

/** Migration 1410: staff's "nobody here" for an outside ref, by hash. */
export interface CoreOutsideUnlinkedTable {
  kind: "person" | "staff";
  hash: string;
  unlinked_by: string;
  unlinked_at: string;
}

/** Migration 1410: an erased Person's outside ref and address, by hash. */
export interface CoreOutsideSuppressedTable {
  hash: string;
  kind: "ref" | "address";
  created_at: string;
  /** Migration 1412: a keyed hash of a constant under the salt the row was keyed with. */
  fingerprint: string | null;
}

/** Migration 1412: each erase that suppressed a hash (consent lifts exactly that erase's refs). */
export interface CoreOutsideSuppressedEraseTable {
  hash: string;
  erase_id: string;
  kind: "ref" | "address";
  /** 1: this erase suppressed it; 0: it considered it and left it (someone else holds it). */
  suppressed: Generated<number>;
}

/** Migration 0850 (stage 44, ADR 0640): an agreement document and its working copy. */
export interface CoreAgreementDocumentTable {
  id: string;
  kind: "terms" | "waiver" | "health" | "guardian" | "other";
  state: Defaulted<"draft" | "live" | "retired">;
  draft_title: string;
  draft_body: Defaulted<string | null>;
  draft_tick_label: Defaulted<string | null>;
  draft_child_tick_label: Defaulted<string | null>;
  draft_questions: Defaulted<string | null>;
  draft_how: Defaulted<"typed" | "drawn">;
  draft_who: Defaulted<"participant" | "payer">;
  draft_for: Defaulted<"everyone" | "dependants">;
  draft_ask_again_months: Defaulted<number | null>;
  draft_rev: Defaulted<number>;
  draft_updated_at: string;
  draft_updated_by: string;
  draft_updated_via: Defaulted<string>;
  current_version_id: Defaulted<string | null>;
  agree_from: Defaulted<number>;
  created_at: string;
  created_by: string;
  retired_at: Defaulted<string | null>;
  retired_by: Defaulted<string | null>;
}

/** Migration 0850 (ADR 0640): a published version; the database refuses any update or delete. */
export interface CoreAgreementVersionTable {
  id: string;
  document_id: string;
  number: number;
  title: string;
  body: string;
  tick_label: string;
  child_tick_label: Defaulted<string | null>;
  questions: string | null;
  how: "typed" | "drawn";
  who: "participant" | "payer";
  for_whom: "everyone" | "dependants";
  ask_again_months: number | null;
  change: "first" | "small" | "agree_again";
  effective_from: string;
  published_at: string;
  published_by: string;
  draft_rev: number;
  hash: string;
}

/** Migration 0850 (ADR 0641): a document attached to an agreement point. */
export interface CoreAgreementPointTable {
  document_id: string;
  point: string;
  attached_at: string;
  attached_by: string;
}

/** Migration 0850 (ADR 0640): the one counter every change to what is due bumps. */
export interface CoreAgreementRevTable {
  id: number;
  rev: Defaulted<number>;
}

/**
 * Migration 0851 (stage 44 step 2, ADR 0642): one record that a person agreed to one version. The
 * database refuses any change but setting its Person (settlement, merge) and clearing who it
 * names (erase).
 */
export interface CoreAgreementAcceptanceTable {
  id: string;
  document_id: string;
  version_id: string;
  shown_hash: string;
  context: Defaulted<string | null>;
  person_id: string | null;
  by: "self" | "guardian" | "guest" | "paper";
  agent_person_id: Defaulted<string | null>;
  account_id: Defaulted<string | null>;
  order_id: Defaulted<string | null>;
  subscription_checkout: Defaulted<string | null>;
  email: Defaulted<string | null>;
  how: "typed" | "drawn" | "paper";
  typed_name: string | null;
  /** `link`: the quote's customer by its emailed link (stage 35 step 6, migration 1032). */
  channel: "web" | "app" | "paper" | "desk" | "link";
  desk_session_id: Defaulted<string | null>;
  accepted_at: string;
  signed_on: Defaulted<string | null>;
  recorded_by: Defaulted<string | null>;
  signed_by: Defaulted<string | null>;
  note: Defaulted<string | null>;
  erased_at: Defaulted<string | null>;
  signing_id: Defaulted<string | null>;
  /** Migration 2580 (ADR 2380): the last day it counts, YYYY-MM-DD; null is for ever. */
  ends_on: Defaulted<string | null>;
  /** The link a guest signed it from (ADR 2381). */
  link_id: Defaulted<string | null>;
}

/** Migration 2580 (stage 178, ADR 2380): what a business changes about a document without a new version. */
export interface CoreAgreementRuleTable {
  document_id: string;
  lasts_months: Defaulted<number | null>;
  asks: string;
  witness_from: Defaulted<string | null>;
  part_of: Defaulted<string | null>;
  updated_at: string;
  updated_by: string;
}

/** Migration 2580 (ADR 2380): the locations a document is asked at; no row is all of them. */
export interface CoreAgreementPlaceTable {
  document_id: string;
  location_id: string;
}

/** Migration 2580 (ADR 2380): the member of staff who witnessed an acceptance. */
export interface CoreAgreementWitnessTable {
  acceptance_id: string;
  user_id: string;
  typed_name: string;
  witnessed_at: string;
}

/** Migration 2580 (ADR 2381): a link a guest signs from. */
export interface CoreAgreementLinkTable {
  id: string;
  person_id: string;
  as: "guest" | "watching";
  state: "waiting" | "signed" | "cancelled";
  email: Defaulted<string | null>;
  token_hash: Defaulted<string | null>;
  expires_at: string;
  signed_at: Defaulted<string | null>;
  sent_by: string;
  created_at: string;
}

/** `core_guest_visit` (migration 2610, ADR 2410): one time a member brings one person. */
export interface CoreGuestVisitTable {
  id: string;
  /** Who brings them; null once erased. */
  member_id: Defaulted<string | null>;
  person_id: string;
  first_name: string;
  last_name: Defaulted<string | null>;
  email: Defaulted<string | null>;
  mobile: Defaulted<string | null>;
  location_id: string;
  /** The location's own day, YYYY-MM-DD. */
  day: string;
  starts_at: Timestamp;
  ends_at: Timestamp;
  /** What they come to (a class); null for a plain visit. */
  object_type: Defaulted<string | null>;
  record_id: Defaulted<string | null>;
  /** What it is of: its class type, or a room. */
  thing_type: Defaulted<string | null>;
  thing_id: Defaulted<string | null>;
  /** The booking of who brings them. */
  host_type: Defaulted<string | null>;
  host_id: Defaulted<string | null>;
  /** The guest's own booking. */
  booking_type: Defaulted<string | null>;
  booking_id: Defaulted<string | null>;
  state: "coming" | "came" | "missed" | "cancelled";
  pay: "free" | "pass" | "price" | "none" | "room";
  amount: Defaulted<number | null>;
  currency: Defaulted<string | null>;
  /** The plan whose free one it is. */
  plan_id: Defaulted<string | null>;
  pass_type: Defaulted<string | null>;
  pass_id: Defaulted<string | null>;
  /** What they gave, as codes; JSON text. */
  codes: Defaulted<string>;
  token_hash: Defaulted<string | null>;
  token_until: Defaulted<Timestamp | null>;
  links_sent: Defaulted<number>;
  /** Merged with somebody else: the link the member was given ended. */
  link_ended: Defaulted<boolean>;
  ready_at: Defaulted<Timestamp | null>;
  by_user: Defaulted<string | null>;
  /** JSON text: the rules staff let past. */
  passed: Defaulted<string>;
  reason: Defaulted<string | null>;
  cancelled_at: Defaulted<Timestamp | null>;
  cancelled_why: Defaulted<"member" | "staff" | "booking" | "class" | "late" | null>;
  settled_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/** Migration 2610 (ADR 2412): the host's own emails about guests. */
export interface CoreGuestMailTable {
  id: string;
  what: "link" | "off" | "off_member";
  visit_id: string;
  to_address: string;
  token: Defaulted<string | null>;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: Defaulted<number>;
  next_at: Defaulted<Timestamp | null>;
  claimed_at: Defaulted<Timestamp | null>;
  sent_at: Defaulted<Timestamp | null>;
  pending_action_id: Defaulted<string | null>;
  error: Defaulted<string | null>;
  created_at: Timestamp;
}

/** Migration 2690 (stage 189): a member's own link. */
export interface CoreFriendLinkTable {
  code: string;
  person_id: string;
  created_at: Timestamp;
}

/** Migration 2690 (stage 189): one friend who used a member's link. */
export interface CoreReferralTable {
  id: string;
  member_id: Defaulted<string | null>;
  person_id: Defaulted<string | null>;
  first_name: string;
  email: Defaulted<string | null>;
  email_key: Defaulted<string | null>;
  mobile_key: Defaulted<string | null>;
  state: "invited" | "joined" | "given" | "left" | "late" | "second" | "not_new";
  terms: string;
  used_at: Timestamp;
  join_by: Timestamp;
  held_type: Defaulted<string | null>;
  held_id: Defaulted<string | null>;
  plan: Defaulted<string | null>;
  joined_at: Defaulted<Timestamp | null>;
  ready_at: Defaulted<Timestamp | null>;
  capped: Defaulted<boolean>;
  settled_at: Defaulted<Timestamp | null>;
  check_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/** Migration 2690 (stage 189): a number of visits or years somebody reached. */
export interface CoreMilestoneTable {
  id: string;
  person_id: string;
  unit: "visits" | "years";
  reached: number;
  at: Timestamp;
  shout: "none" | "waiting" | "said" | "let_go";
  seen_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
}

/** Migration 2690 (stage 189): what somebody is given for a friend or a milestone. */
export interface CoreRewardTable {
  id: string;
  person_id: string;
  why: "friend" | "joined" | "milestone";
  referral_id: Defaulted<string | null>;
  milestone_id: Defaulted<string | null>;
  what: "credit" | "off" | "free" | "words" | "visit";
  amount: Defaulted<number | null>;
  currency: Defaulted<string | null>;
  count: Defaulted<number | null>;
  unit: Defaulted<"week" | "month" | "payment" | null>;
  words: Defaulted<string | null>;
  state: "waiting" | "done" | "taken_back" | "let_go";
  left_amount: Defaulted<number | null>;
  entry_id: Defaulted<string | null>;
  subscription_id: Defaulted<string | null>;
  moved_from: Defaulted<Timestamp | null>;
  moved_to: Defaulted<Timestamp | null>;
  approval_id: Defaulted<string | null>;
  asked_at: Defaulted<Timestamp | null>;
  asks: Defaulted<number>;
  asked_amount: Defaulted<number | null>;
  answer: Defaulted<"sent" | "pending" | "unknown" | "refused" | null>;
  done_at: Defaulted<Timestamp | null>;
  taken_by: Defaulted<string | null>;
  taken_why: Defaulted<string | null>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/** Migration 2690 (stage 189): the part of a reward that comes off one payment. */
export interface CorePaymentOffTable {
  id: string;
  reward_id: string;
  subscription_id: string;
  amount: number;
  currency: string;
  title: string;
  tax_code: Defaulted<string | null>;
  state: "waiting" | "taken" | "removed";
  claimed_at: Defaulted<Timestamp | null>;
  provider_ref: Defaulted<string | null>;
  invoice_ref: Defaulted<string | null>;
  order_id: Defaulted<string | null>;
  looked_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
  settled_at: Defaulted<Timestamp | null>;
}

/** Migration 2690 (stage 189): a visit a member gives away. */
export interface CoreFreeVisitTable {
  id: string;
  code: string;
  member_id: Defaulted<string | null>;
  turn: string;
  pass: string;
  until: Timestamp;
  first_name: Defaulted<string | null>;
  person_id: Defaulted<string | null>;
  codes: Defaulted<string>;
  held_type: Defaulted<string | null>;
  held_id: Defaulted<string | null>;
  used_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
}

/** Migration 2690 (stage 189): the host's own emails about rewards. */
export interface CoreRewardMailTable {
  id: string;
  what: "link" | "given" | "milestone" | "visit" | "second";
  about_id: string;
  person_id: Defaulted<string | null>;
  to_address: string;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: Defaulted<number>;
  next_at: Defaulted<Timestamp | null>;
  claimed_at: Defaulted<Timestamp | null>;
  sent_at: Defaulted<Timestamp | null>;
  pending_action_id: Defaulted<string | null>;
  error: Defaulted<string | null>;
  created_at: Timestamp;
}

/** Migration 2580 (stage 178): the host's own emails about waivers. */
export interface CoreWaiverMailTable {
  id: string;
  what: "link" | "ends";
  person_id: string;
  to_person_id: Defaulted<string | null>;
  subject_id: string;
  to_address: string;
  token: Defaulted<string | null>;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: Defaulted<number>;
  next_at: Defaulted<string | null>;
  claimed_at: Defaulted<string | null>;
  sent_at: Defaulted<string | null>;
  pending_action_id: Defaulted<string | null>;
  error: Defaulted<string | null>;
  created_at: string;
}

/** Migration 2580 (ADR 2382): one answer about photos; the newest counts. */
export interface CorePhotoConsentTable {
  id: string;
  person_id: string;
  use: "app" | "ads";
  answer: boolean;
  by: "self" | "guardian" | "staff";
  by_person_id: Defaulted<string | null>;
  by_user_id: Defaulted<string | null>;
  answered_at: string;
}

/** Migration 2580 (ADR 2383): whom to call. In no `rec_*` view. */
export interface CoreEmergencyContactTable {
  person_id: string;
  first_name: string;
  last_name: string;
  relation: string;
  phone: string;
  updated_at: string;
  updated_by: "self" | "guardian" | "staff";
}

/** Migration 2580 (ADR 2383): what a coach needs to know about a child. In no `rec_*` view. */
export interface CoreCareDetailTable {
  person_id: string;
  allergies: Defaulted<string | null>;
  medicine: Defaulted<string | null>;
  collect: Defaulted<string | null>;
  updated_at: string;
  updated_by: "guardian" | "staff";
}

/** Migration 0851 (ADR 0642): a drawn signature's strokes, beside its acceptance. */
export interface CoreAgreementSignatureTable {
  acceptance_id: string;
  strokes: string;
}

/** Migration 0851 (ADR 0643): a health form's answers. Health information. */
export interface CoreAgreementAnswerTable {
  acceptance_id: string;
  answers: string;
  any_yes: 0 | 1;
  entered_by: Defaulted<string | null>;
}

/**
 * Migration 1190 (ADR 0811): a restricted field's value, apart from its record. In no view; read
 * by its author and through `record.readRestricted` only.
 */
export interface CoreRestrictedValueTable {
  object_type: string;
  record_id: string;
  field: string;
  value: string;
  written_at: string;
}

/**
 * Migration 2240 (stage 144, ADR 2040): a person's full date of birth, in a table of its own that
 * no rec_* view, export, search or query reads. `packages/core/src/ages` is the one reader. The day
 * and month are core_person's too (ADR 0803) and are set with it.
 */
export interface CorePersonBirthDateTable {
  person_id: string;
  /** YYYY-MM-DD. */
  birth_date: string;
  given_by: "person" | "guardian" | "staff";
  set_by: string | null;
  set_at: string;
}

/** Migration 0851 (ADR 0642): a Person staff marked as a minor. */
export interface CoreAgreementMinorTable {
  person_id: string;
  set_by: string;
  set_at: string;
}

/**
 * Migration 0858 (stage 44 step 6, ADR 0649): one Person signing on the business's enrolled
 * tablet, in a session a person on the staff started. The code and the token as HMACs only.
 */
/** A hand-over on the business's phone (migration 1071, ADR 0753): one record, one use. */
export interface CoreRecordHandoverTable {
  id: string;
  object: string;
  record_id: string;
  point: string;
  started_by: string;
  customer_present: Defaulted<number>;
  person_id: string | null;
  email: string | null;
  started_at: string;
  ends_at: string;
  token_hash: string | null;
  opened_at: Defaulted<string | null>;
  session_hash: Defaulted<string | null>;
  ended_at: Defaulted<string | null>;
  end_reason: Defaulted<"accepted" | "declined" | "replaced" | "expired" | "erased" | null>;
}

/** An acceptance of a record (migration 1071, ADR 0753): nobody changes what it says. */
export interface CoreRecordAcceptanceTable {
  id: string;
  object: string;
  record_id: string;
  point: string;
  decision: "accepted" | "declined";
  fingerprint: string;
  /** The canonical JSON of what was shown. */
  snapshot: string;
  document_id: string | null;
  version_id: string | null;
  person_id: string | null;
  by: "self" | "customer" | "present" | "office";
  how: "typed" | "drawn" | "office";
  channel: "handover" | "link" | "account" | "office";
  typed_name: string | null;
  /** A drawn signature's JSON. */
  signature: string | null;
  note: string | null;
  handover_id: string | null;
  started_by: string | null;
  recorded_by: string | null;
  account_id: Defaulted<string | null>;
  email: string | null;
  accepted_at: string;
  erased_at: Defaulted<string | null>;
}

/** The copy of an acceptance of a record (migration 1071): only how sending went changes. */
export interface CoreRecordCopyTable {
  acceptance_id: string;
  to_address: string | null;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: Defaulted<number>;
  queued_at: string;
  next_at: string | null;
  claimed_at: Defaulted<string | null>;
  sent_at: Defaulted<string | null>;
  pending_action_id: Defaulted<string | null>;
  error: Defaulted<string | null>;
}

export interface CoreAgreementDeskSessionTable {
  id: string;
  person_id: string | null;
  /** A JSON list of the live dependants' Person ids the signer agrees for. */
  dependant_ids: Defaulted<string>;
  device_id: string;
  claimed_device_id: Defaulted<string | null>;
  started_by: string;
  started_at: string;
  email: string | null;
  code_hash: string | null;
  code_expires_at: string;
  token_hash: Defaulted<string | null>;
  claimed_at: Defaulted<string | null>;
  last_activity_at: Defaulted<string | null>;
  last_heartbeat_at: Defaulted<string | null>;
  ended_at: Defaulted<string | null>;
  end_reason: Defaulted<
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
  erased_at: Defaulted<string | null>;
}

/**
 * Migration 1130 (stage 51 step 1, ADR 0780): a device a human admin enrolled as the business's
 * own, for one use. Its enrolment code and credentials as HMACs only.
 */
export interface CoreDeviceTable {
  id: string;
  name: string;
  use: "signing" | "role" | "till" | "screen";
  role: string | null;
  enrolled_by: string;
  enrolled_at: string;
  enrol_code_hash: string | null;
  enrol_expires_at: string;
  claimed_at: Defaulted<string | null>;
  credential_hash: Defaulted<string | null>;
  pending_credential_hash: Defaulted<string | null>;
  previous_credential_hash: Defaulted<string | null>;
  rotated_at: Defaulted<string | null>;
  last_seen_at: Defaulted<string | null>;
  claim_user_agent: Defaulted<string | null>;
  claim_address: Defaulted<string | null>;
  last_user_agent: Defaulted<string | null>;
  last_address: Defaulted<string | null>;
  /** A JSON list of { kind: "browser" | "network", at }. */
  flags: Defaulted<string>;
  bad_codes: Defaulted<number>;
  bad_codes_since: Defaulted<string | null>;
  locked_until: Defaulted<string | null>;
  revoked_at: Defaulted<string | null>;
  revoked_by: Defaulted<string | null>;
  revoke_reason: Defaulted<"admin" | "clone" | "lapsed" | null>;
  /** Migration 1630 (stage 83 step 4): a screen's view (`<pack>.<view>`), its arguments (JSON). */
  showing_view: Defaulted<string | null>;
  showing_args: Defaulted<string | null>;
  /** Who set it: a staff user's id, or the screen's own device id (a view it chose itself). */
  showing_by: Defaulted<string | null>;
  showing_at: Defaulted<string | null>;
  /** Migration 1880: a view running over the one it shows (a timer), kept as `showing` is. */
  over_view: Defaulted<string | null>;
  over_args: Defaulted<string | null>;
  over_by: Defaulted<string | null>;
  over_at: Defaulted<string | null>;
}

/** Migration 1630 (stage 83 step 4, ADR 1032): a TV asking to be paired as a screen. */
export interface CoreScreenPairingTable {
  id: string;
  code_hash: string;
  secret_hash: string;
  /** HMAC of the network address it asked from, for the per-address limit: never the address. */
  address_key: string | null;
  created_at: string;
  expires_at: string;
  device_id: Defaulted<string | null>;
  paired_by: Defaulted<string | null>;
  paired_at: Defaulted<string | null>;
}

/**
 * Migration 1631 (stage 83 step 5): a screen's settings. Its home view and arguments (JSON), its
 * idle hours (local HH:MM, the business's zone) and the interval a carousel turns at.
 */
export interface CoreScreenSettingsTable {
  device_id: string;
  home_view: Defaulted<string | null>;
  home_args: Defaulted<string | null>;
  idle_from: Defaulted<string | null>;
  idle_until: Defaulted<string | null>;
  interval_seconds: Defaulted<number>;
  updated_by: string;
  updated_at: string;
}

/** Migration 1630: wrong pairing codes an admin typed, and their lock-out. */
export interface CoreScreenPairLockTable {
  user_id: string;
  bad_codes: Defaulted<number>;
  bad_codes_since: Defaulted<string | null>;
  locked_until: Defaulted<string | null>;
}

/**
 * Migration 2080 (stage 44, ADR 1900): one time a person under 18 asked their parents or guardians
 * to agree (`guardian`), or asked staff to link one (`business`, migration 2100). At most one of each kind is open.
 */
export interface CoreAgreementAskTable {
  id: string;
  person_id: string;
  kind: "guardian" | "business";
  /** A JSON list: the ids of the documents that stopped them. Done when none of these is due. */
  documents: Defaulted<string>;
  /** The record they were on when they asked: it words the message once nothing is due. */
  about_object: string | null;
  about_id: string | null;
  asked_at: string;
  again_at: string | null;
  checked_at: string;
  /** When nothing was due for them any more. */
  done_at: string | null;
}

/** Migration 2080 (ADR 0643 as amended): a paper form recorded for a minor. */
export interface CoreAgreementMinorFormTable {
  acceptance_id: string;
}

/** Migration 2080 (ADR 1900): one email of an ask, to a guardian (`ask`) or the asker (`told`). */
export interface CoreAgreementAskMailTable {
  id: string;
  ask_id: string;
  what: "ask" | "told";
  person_id: string;
  to_address: string;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: Defaulted<number>;
  next_at: string | null;
  claimed_at: Defaulted<string | null>;
  sent_at: Defaulted<string | null>;
  pending_action_id: Defaulted<string | null>;
  error: Defaulted<string | null>;
  created_at: string;
}

/**
 * Migration 0854 (stage 44 step 4, ADR 0645): the copy of one acceptance, the host's own mail,
 * kept beside it so the acceptance itself never changes. Made by trigger when a person agrees (and
 * when a guest's acceptance settles), or by `agreement.copy.send` for paper. Who it goes to never
 * changes once written.
 */
export interface CoreAgreementCopyTable {
  acceptance_id: string;
  to_address: string | null;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  /** The idempotency key of the current try (`agreement-copy:<acceptance id>` first). */
  send_key: string;
  attempts: number;
  queued_at: string;
  next_at: string | null;
  claimed_at: string | null;
  sent_at: string | null;
  pending_action_id: string | null;
  error: string | null;
  /** Paper: the staff user who pressed "Email a copy". */
  requested_by: string | null;
  /**
   * Migration 0855 (stage 44 step 8, ADR 0646): the email gatekeeper still holds something of an
   * erased acceptance's copy (a waiting send, its history line): the host asks it to scrub them.
   */
  scrub_due_at: Defaulted<string | null>;
  /** When a scrub was first owed (never changes): after 30 days the purge may go ahead. */
  scrub_owed_since: Defaulted<string | null>;
  /**
   * Why the last scrub was not done: every gatekeeper left is gone (`unreachable`), one exists
   * but needs re-authorising (`inactive`), or one failed.
   */
  scrub_error: Defaulted<"unreachable" | "inactive" | "failed" | null>;
  /** The gatekeepers (as `via` names them) the last scrub finished on, as a JSON list. */
  scrub_done: Defaulted<string | null>;
  /** Since when every gatekeeper left has been gone: the purge's 30 days count from here. */
  scrub_gone_since: Defaulted<string | null>;
  /** When the gatekeeper confirmed the scrub. */
  scrubbed_at: Defaulted<string | null>;
  /** The gatekeepers a send reached, as a JSON list of `<connection id> <resource key>`. */
  via: Defaulted<string | null>;
  /**
   * Migration 0857 (ADR 0648): a child's paper form, sent to the parent or guardian staff picked
   * (a live guardian of the child at the insert; the address is theirs). Null for every other
   * copy, and once that guardian is erased.
   */
  guardian_id: Defaulted<string | null>;
  /** When that guardian was erased: their address left the row then. */
  guardian_erased_at: Defaulted<string | null>;
  /**
   * When the guardian's link to the child stopped being live before the copy went (ended, or
   * either Person to the Trash): it was cancelled and its address cleared then.
   */
  guardian_ended_at: Defaulted<string | null>;
}

/**
 * Migration 0855 (stage 44 step 8, ADR 0646): a kept acceptance a person on the staff holds for a
 * dispute or a claim; the retention purge passes it by until the hold is released.
 */
export interface CoreAgreementHoldTable {
  acceptance_id: string;
  held_by: string;
  held_at: string;
}

/**
 * Migration 0690 (ADR 0560): a refund the host owes on a record bought through `sellable.moves`
 * (a drop-in booking cancelled in time, or its class cancelled). The minute cron asks for it.
 */
export interface CoreSellableRefundDueTable {
  id: string;
  order_id: string;
  object_type: string;
  record_id: string;
  payment_ref: Defaulted<string | null>;
  amount: Defaulted<number | null>;
  entered: string;
  reason: string;
  state: Defaulted<"due" | "asking" | "asked" | "done" | "lapsed" | "skipped">;
  attempt: Defaulted<number>;
  note: Defaulted<string | null>;
  created_at: string;
  updated_at: string;
}

/** Migration 0750 (ADR 0590): one routine email the host was asked to send. */
export interface CoreRoutineMailTable {
  id: string;
  kind: string;
  message: string;
  extension_id: string;
  record_object: string;
  record_id: string;
  /** Migration 0910 (ADR 0670): the channel this row goes on. */
  channel: Defaulted<"email" | "text" | "push">;
  recipient: string;
  recipient_rule: "person" | "guardian" | "order";
  recipient_person_id: Defaulted<string | null>;
  recipient_key: string;
  about_person_id: Defaulted<string | null>;
  /** Null for a host kind's row (migration 0910): host code asked for it, not an automation. */
  automation_id: string | null;
  run_id: string | null;
  trigger_type: string;
  triggered_by: Defaulted<string | null>;
  idempotency_key: string;
  routine: number;
  ordinary: Defaulted<number>;
  claimed_at: Defaulted<string | null>;
  held_reason: Defaulted<string | null>;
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
  connection_id: Defaulted<string | null>;
  subject: Defaulted<string | null>;
  body: Defaulted<string | null>;
  calendar: Defaulted<string | null>;
  related: Defaulted<string | null>;
  sources: Defaulted<string | null>;
  pending_action_id: Defaulted<string | null>;
  error: Defaulted<string | null>;
  /** A text's segments and cost (migration 0910). */
  segments: Defaulted<number | null>;
  cost_minor: Defaulted<number | null>;
  provider_ref: Defaulted<string | null>;
  delivered_at: Defaulted<string | null>;
  /** Quiet hours (ADR 0676): a waiting text or push goes at this moment. */
  wait_until: Defaulted<string | null>;
  /** The kind's moment for the record: a text or push not sent by then is `expired`. */
  until_at: Defaulted<string | null>;
  /**
   * Migration 1010 (ADR 0723): what a form-link slot's personal link is made for when the email
   * is sent (JSON), never the token.
   */
  form_link: Defaulted<string | null>;
  /** Migration 2280 (ADR 2081): the push row a text waits for ("text only without the app"). */
  after_push_id: Defaulted<string | null>;
  created_at: string;
  updated_at: string;
}

/** Migration 1950 (stage 103 step 2, ADR 1370): a step's follow-ups, a person's words. */
export interface CoreFollowUpPlanTable {
  key: string;
  /** JSON: the items, each `{ id, after, kind, words, assigneeId? }`. */
  items: ColumnType<unknown, string, string>;
  stop_on_reply: Defaulted<number>;
  /** Migration 1952: 0 when the texts are about the person's own matter and need no yes. */
  marketing: Defaulted<number>;
  updated_at: string;
  updated_by: string | null;
}

/** Migration 1950: one follow-up lined up for one card, read by the minute's step when due. */
export interface CoreFollowUpTable {
  seq: Generated<number>;
  id: string;
  plan_key: string;
  item_id: string;
  /** The card and its round. */
  group_key: string;
  person_id: string;
  kind: "text" | "task";
  words: string;
  assignee_id: Defaulted<string | null>;
  owner_id: Defaulted<string | null>;
  label: Defaulted<string | null>;
  about: Defaulted<string | null>;
  record_object: Defaulted<string | null>;
  record_id: Defaulted<string | null>;
  /** The one text that answers the enquiry: it needs no yes to offers by text. */
  answers: Defaulted<number>;
  stop_on_reply: Defaulted<number>;
  due_at: string;
  wait_until: Defaulted<string | null>;
  status: "due" | "held" | "sending" | "sent" | "done" | "not_sent";
  reason: Defaulted<string | null>;
  detail: Defaulted<string | null>;
  text_id: Defaulted<string | null>;
  task_id: Defaulted<string | null>;
  settled_at: Defaulted<string | null>;
  settled_by: Defaulted<string | null>;
  /** 1: not sent only because nobody had asked; a yes makes it due again (migration 2030). */
  on_yes: Defaulted<number>;
  /** The record its words are about, whose blanks the host fills (migration 2050). */
  subject_object: Defaulted<string | null>;
  subject_id: Defaulted<string | null>;
  created_at: string;
  updated_at: string;
}

/** Migration 1953 (stage 103 step 7, ADR 1370): one text written once for many people. */
export interface CoreCampaignTable {
  seq: Generated<number>;
  id: string;
  name: string;
  words: string;
  sent_by: string;
  sent_at: string;
  created_at: string;
}

/** Migration 1953: one person a campaign named, and what became of their text. */
export interface CoreCampaignRecipientTable {
  campaign_id: string;
  person_id: string;
  outcome: "pending" | "sending" | "sent" | "left_out" | "failed";
  reason: Defaulted<string | null>;
  detail: Defaulted<string | null>;
  text_id: Defaulted<string | null>;
  settled_at: Defaulted<string | null>;
}

/** Migration 1890 (stage 98 step 1, ADR 1320): one text to or from a person, whatever sent it. */
export interface CoreTextMessageTable {
  seq: Generated<number>;
  id: string;
  person_id: Defaulted<string | null>;
  direction: "in" | "out";
  body: string;
  source: "person" | "staff" | "campaign" | "follow_up" | "program";
  source_ref: Defaulted<string | null>;
  source_label: Defaulted<string | null>;
  author_user_id: Defaulted<string | null>;
  status: "scheduled" | "sending" | "sent" | "delivered" | "failed" | "received";
  error: Defaulted<string | null>;
  keyword: Defaulted<"stop" | "start" | "help" | null>;
  segments: Defaulted<number>;
  cost_minor: Defaulted<number | null>;
  /** The salted hash the consent register keeps a number as. */
  number_hash: string;
  /** Only on a reply matched to nobody. */
  from_number: Defaulted<string | null>;
  external_key: string;
  provider_ref: Defaulted<string | null>;
  send_after: Defaulted<string | null>;
  occurred_at: string;
  delivered_at: Defaulted<string | null>;
  created_at: string;
  updated_at: string;
}

/** Migration 0911 (ADR 0672): the month's spend on texts, against the text limit. */
export interface CoreTextSpendTable {
  /** `YYYY-MM` in the business's zone. */
  month: string;
  segments: Defaulted<number>;
  estimated_minor: Defaulted<number>;
  reported_minor: Defaulted<number>;
  updated_at: string;
}

/** Migration 0911 (ADR 0673): a code sent to a Person's number, and whether it was typed back. */
export interface CorePhoneCheckTable {
  id: string;
  person_id: string;
  /** International form. */
  number: string;
  number_hash: string;
  how: Defaulted<"code">;
  started_at: string;
  checked_at: Defaulted<string | null>;
  tries: Defaulted<number>;
}

/**
 * Migration 0913 (ADR 0675): the consent register, one row per contact choice, never changed
 * (person_id moves on a merge). The latest row for (Person, channel, scope) is in force.
 */
export interface CoreContactChoiceTable {
  seq: Generated<number>;
  id: string;
  person_id: string;
  channel: "email" | "text" | "push";
  /** A purpose (`follow_up`, `news_and_offers`) or a routine kind (`bookings.reminder`). */
  scope: string;
  value: "on" | "off" | "yes" | "no";
  at: string;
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
    | "merge"
    | "terms";
  by_id: string | null;
  reason: string | null;
  wording: string | null;
}

/** Migration 0913 (ADR 0675): a stop link's token, only its SHA-256, naming what it stops. */
export interface CoreContactStopTokenTable {
  token_hash: string;
  person_id: string;
  channel: "email" | "text" | "push";
  scope: string;
  created_at: string;
}

/**
 * Migration 1010 (ADR 0723): a personal link, one Person's one use of one form (optionally about
 * one record), made by the host; used once and before it expires (a trigger refuses the rest).
 */
export interface CoreIntakeLinkTable {
  id: string;
  person_id: string;
  form_object: string;
  form_id: string | null;
  record_object: string | null;
  record_id: string | null;
  made_for: string;
  once_days: number | null;
  expires_at: string;
  used_at: string | null;
  submission_id: string | null;
  used_by: string | null;
  used_with: "email" | "account" | null;
  created_at: string;
}

/** Migration 1010 (ADR 0723): the SHA-256 of one email's token for a personal link. */
export interface CoreIntakeLinkTokenTable {
  token_hash: string;
  link_id: string;
  sent_to: string;
  created_at: string;
}

/**
 * Migration 0913 (ADR 0675, taking migration 0911's core_text_stop): a salted hash of an address
 * or number that asked to stop, kept after erase; START deletes a number's.
 */
export interface CoreContactSuppressionTable {
  channel: "email" | "text";
  value_hash: string;
  how: "stop_reply" | "provider_unsubscribed";
  at: string;
}

/** Migration 0750 (ADR 0590): who stands behind a record field's current value. */
export interface CoreValueMarkTable {
  object_type: string;
  record_id: string;
  field: string;
  value_hash: string;
  standing: "person" | "customer" | "public" | "default" | "host" | "ai";
  by_id: string | null;
  at: string;
}

/**
 * Migration 1175 (stage 53, ADR 0802): the last time a Person had a journey signal, one row per
 * Person and signal, written by the host in the write's batch.
 */
export interface CorePersonSignalTable {
  person_id: string;
  signal: string;
  last_at: string;
  object_type: string;
  record_id: string;
  standing: "person" | "customer" | "public" | "default" | "host" | "ai";
  bulk: number;
}

/**
 * Migration 1610 (stage 82, ADR 1020): how many times a Person had a counted signal on one of the
 * business's days, and how many of those came from bulk writes.
 */
export interface CorePersonTallyTable {
  person_id: string;
  signal: string;
  day: string;
  n: number;
  bulk: number;
}

/** Migration 1610: a Person's latest answer to a choice question a form marks a fact. */
export interface CorePersonAnswerTable {
  person_id: string;
  question_key: string;
  value: string;
  form_object: string;
  form_id: string;
  at: string;
}

/** Migration 1171: a birthday write's guard (stage 53, ADR 0803); its trigger stores nothing. */
export interface CoreBirthdayGuardTable {
  person_id: string;
  birth_day: number | null;
  birth_month: number | null;
}

/** Migration 0650: a guardian's write's guard; its trigger stores nothing. */
export interface CorePersonLinkGuardTable {
  guardian_id: string;
  dependant_id: string;
}

/** Migration 0560 (ADR 0500): a series of the `recurring` behaviour, and when it next runs. */
export interface CoreRecurrenceSeriesTable {
  object_type: string;
  record_id: string;
  next_run_at: string;
  generated_until: Defaulted<string | null>;
  version: Defaulted<number>;
  updated_at: string;
}

/** Migration 0560: a guard on what a batch was planned from (never holds a row). */
export interface CoreWriteGuardTable {
  kind: "claimed" | "claimant" | "series" | "full" | "unmoved" | "held_cap" | "agreements";
  object_type: string;
  record_id: string;
  expected: number;
}

/**
 * Migration 1092 (stage 49, ADR 0763): a guard that one client's booked shifts do not overlap,
 * counted inside the write's batch (never holds a row).
 */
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

/** Migration 0560: one record a series made, keyed on the series and its local date. */
export interface CoreRecurrenceOccurrenceTable {
  series_object: string;
  series_id: string;
  local_date: string;
  object_type: string;
  record_id: string;
  edited_at: Defaulted<string | null>;
  created_at: string;
  /** Migration 0810: bumped by a hand write to the record and by a change of its series. */
  version: Defaulted<number>;
}

/** Migration 0810: guards on occurrences' versions (stores nothing; its trigger checks). */
export interface CoreRecurrenceGuardTable {
  kind: "occurrence" | "occurrences";
  object_type: string;
  record_id: string;
  from_date: string | null;
  expected: number;
}

/**
 * Migration 0810 (stage 45 step 1, ADR 0620): a copied field a generated record keeps as its own.
 * The series writes the record's other fields and never this one, until it is cleared.
 */
export interface CoreRecurrenceExceptionTable {
  object_type: string;
  record_id: string;
  field: string;
  set_by: string;
  set_at: string;
}

/**
 * Migration 0811 (stage 45, ADR 0621): a live, covered shift's time claim, kept by triggers on the
 * staffed object's table. The database refuses two overlapping claims of one account.
 */
export interface CoreStaffTimeTable {
  object_type: string;
  record_id: string;
  account_id: string;
  /** Unix seconds, half-open, widened by the margins. */
  starts: number;
  ends: number;
  /** Migration 1091 (ADR 0760): seconds the claim was widened by before and after the shift. */
  margin_before: Generated<number>;
  margin_after: Generated<number>;
}

/** A thing taken by the place (ADR 2180): how many people a record brings, of how many places. */
export interface CoreThingShareTable {
  object_type: string;
  record_id: string;
  thing_object: string;
  thing_record: string;
  /** Unix seconds with the margins, half-open. */
  starts: number;
  ends: number;
  people: number;
  places: number;
}

/**
 * Migration 1095 (stage 49, ADR 0765): a live occupant's claim on a thing (a room), kept by
 * triggers on the declaring object's table. The database refuses two overlapping claims of one
 * thing, whatever objects hold them.
 */
export interface CoreThingTimeTable {
  object_type: string;
  record_id: string;
  thing_object: string;
  thing_record: string;
  /** Unix seconds with the margins, half-open. */
  starts: number;
  ends: number;
}

/** Migration 0811 (stage 45, ADR 0622): who may do which kind of work. */
export interface CoreStaffQualificationTable {
  account_id: string;
  kind_object: string;
  kind_record: string;
  set_by: string;
  set_at: string;
}

/** Migration 2660 (stage 186, ADR 2460): a certificate the business asks its staff for. */
export interface CoreCertificateTable {
  id: string;
  name: string;
  needed: Defaulted<boolean>;
  lasts_months: Defaulted<number | null>;
  created_at: string;
  updated_at: string;
  updated_by: Defaulted<string | null>;
  removed_at: Defaulted<string | null>;
}

/** Migration 2660 (ADR 2460): who needs one: a kind of work with its record, or `role`. */
export interface CoreCertificateNeedTable {
  certificate_id: string;
  object_type: string;
  record_id: string;
}

/** Migration 2660 (ADR 2460): a certificate a member of the staff holds. In no `rec_*` view. */
export interface CoreStaffCertificateTable {
  id: string;
  account_id: string;
  certificate_id: string;
  number: Defaulted<string | null>;
  from_date: Defaulted<string | null>;
  until_date: Defaulted<string | null>;
  file_id: Defaulted<string | null>;
  shown: Defaulted<boolean>;
  added_by: string;
  added_at: string;
  checked_by: Defaulted<string | null>;
  checked_at: Defaulted<string | null>;
  /** JSON list of the days before its end a reminder went at. */
  reminded: Defaulted<string>;
  updated_at: string;
}

/** Migration 2660 (ADR 2461): the accounts called managers. */
export interface CoreStaffManagerTable {
  account_id: string;
  set_by: string;
  set_at: string;
}

/** Migration 2660 (ADR 2461): where an account works; none is everywhere. */
export interface CoreUserLocationTable {
  account_id: string;
  location_id: string;
  set_by: string;
  set_at: string;
}

/** Migration 0811 (stage 45, ADR 0622): when someone said they cannot work. */
export interface CoreStaffAwayTable {
  id: string;
  account_id: string;
  kind: "leave" | "regular" | "other";
  note: string | null;
  starts_at: string | null;
  ends_at: string | null;
  weekdays: string | null;
  start_time: string | null;
  end_time: string | null;
  from_date: string | null;
  until_date: string | null;
  zone: string;
  set_by: string;
  set_at: string;
  /** Migration 1271 (stage 58, ADR 0853): the leave request whose approval wrote it, or null. */
  leave_request: ColumnType<string | null, string | null | undefined, string | null>;
}

/** Migration 1271 (stage 58 step 4, ADR 0853): a kind of leave the business offers. */
export interface CoreLeaveTypeTable {
  id: string;
  name: string;
  unit: "hours" | "days";
  keeps_balance: number;
  below_zero: "warn" | "refuse";
  paid: number;
  active: Generated<number>;
  position: Generated<number>;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
}

/** Migration 1271 (stage 58 step 4, ADR 0853): one ask for time off. */
export interface CoreLeaveRequestTable {
  id: string;
  account_id: string;
  type_id: string;
  start_date: string;
  end_date: string;
  start_time: string | null;
  end_time: string | null;
  zone: string;
  starts_at: string;
  ends_at: string;
  state: "requested" | "approved" | "declined" | "cancelled";
  note: string | null;
  asked_by: string;
  asked_at: string;
  decided_by: string | null;
  decided_at: string | null;
  why: string | null;
  updated_at: string;
}

/** Migration 1271 (stage 58 step 4, ADR 0853): a date of a leave request and its amounts. */
export interface CoreLeaveDayTable {
  request_id: string;
  date: string;
  asked: number;
  approved: number | null;
}

/** Migration 1271 (stage 58 step 4, ADR 0853): one entry of the balance ledger (insert only). */
export interface CoreLeaveBalanceEntryTable {
  id: string;
  account_id: string;
  type_id: string;
  amount: number;
  why: "set" | "adjust" | "approved" | "cancelled";
  request_id: string | null;
  note: string | null;
  made_by: string;
  made_at: string;
}

/**
 * Migration 1090 (stage 49 step 3, ADR 0762): when someone takes appointments. A weekly rule in
 * local time (overnight when the end is at or before the start), or extra hours as a range of
 * instants; optionally only for some kinds of work (`only_for`, a JSON list of `{object, id}`).
 * In no rec_* view.
 */
export interface CoreStaffHoursTable {
  id: string;
  account_id: string;
  /** `day` (migration 1961): hours on the local date `from_date`, in place of that day's weekly ones. */
  kind: "weekly" | "extra" | "day";
  weekdays: string | null;
  start_time: string | null;
  end_time: string | null;
  from_date: string | null;
  until_date: string | null;
  starts_at: string | null;
  ends_at: string | null;
  zone: string;
  only_for: string | null;
  set_by: string;
  set_at: string;
  /** Migration 1961: the unpaid break inside the entry's hours, in minutes. */
  break_minutes: Generated<number>;
  /** Migration 2480: where they can be booked then; null: anywhere. */
  location: Defaulted<string | null>;
}

/**
 * Migration 1030 (stage 35 step 2, ADR 0730): a numbering series for quotes, invoices or credit
 * notes. The next number only goes up; every change moves `version` by one (compare-and-set).
 */
export interface CoreDocumentCounterTable {
  series: "quote" | "invoice" | "credit_note";
  prefix: string;
  next_number: number;
  version: number;
  updated_at: string | null;
  updated_by: string | null;
}

/** The columns quotes, invoices and credit notes share (migration 1030, ADR 0730). */
interface DocumentColumns {
  id: string;
  number: Defaulted<string | null>;
  number_seq: Defaulted<number | null>;
  currency: string;
  tax_mode: "exclusive" | "inclusive";
  person_id: Defaulted<string | null>;
  organisation_id: Defaulted<string | null>;
  bill_to_name: Defaulted<string | null>;
  bill_to_address: Defaulted<string | null>;
  bill_to_tax_number: Defaulted<string | null>;
  bill_to_email: Defaulted<string | null>;
  net_total: Defaulted<number>;
  tax_total: Defaulted<number>;
  total: Defaulted<number>;
  tax_by_rate: Defaulted<string>;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  version: Defaulted<number>;
}

/** Migration 1030: a quote. Once sent, the database refuses any change to what it says. */
export interface CoreQuoteTable extends DocumentColumns {
  state: Defaulted<"draft" | "sent" | "accepted" | "declined" | "expired" | "withdrawn">;
  site_address: Defaulted<string | null>;
  about_object: Defaulted<string | null>;
  about_id: Defaulted<string | null>;
  title: Defaulted<string | null>;
  notes: Defaulted<string | null>;
  valid_until: Defaulted<string | null>;
  deposit_kind: Defaulted<"none" | "amount" | "percent">;
  deposit_value: Defaulted<number | null>;
  replaces_quote_id: Defaulted<string | null>;
  acceptance_id: Defaulted<string | null>;
  sent_at: Defaulted<string | null>;
  accepted_at: Defaulted<string | null>;
  declined_at: Defaulted<string | null>;
  decline_reason: Defaulted<string | null>;
  withdrawn_at: Defaulted<string | null>;
  expired_at: Defaulted<string | null>;
  /** Migration 1032: the SHA-256 of the link's token, given at send; never the token itself. */
  token_hash: Defaulted<string | null>;
}

/** Migration 1030: an invoice. Once issued, the database refuses any change to what it says. */
export interface CoreInvoiceTable extends DocumentColumns {
  state: Defaulted<"draft" | "issued" | "sent" | "part_paid" | "paid" | "credited" | "void">;
  kind: Defaulted<"standard" | "deposit" | "final">;
  site_address: Defaulted<string | null>;
  about_object: Defaulted<string | null>;
  about_id: Defaulted<string | null>;
  title: Defaulted<string | null>;
  notes: Defaulted<string | null>;
  quote_id: Defaulted<string | null>;
  order_id: Defaulted<string | null>;
  payment_terms_days: number;
  issued_on: Defaulted<string | null>;
  due_on: Defaulted<string | null>;
  issued_at: Defaulted<string | null>;
  sent_at: Defaulted<string | null>;
  allow_part_payments: Defaulted<number>;
  reminders_paused: Defaulted<number>;
  reminders_paused_reason: Defaulted<string | null>;
  business: Defaulted<string | null>;
}

/** Migration 1030: a credit note against an invoice. Once issued, never changed. */
export interface CoreCreditNoteTable extends DocumentColumns {
  state: Defaulted<"draft" | "issued">;
  invoice_id: string;
  reason: Defaulted<string | null>;
  settle: Defaulted<"reduce" | "refund" | "both">;
  issued_on: Defaulted<string | null>;
  issued_at: Defaulted<string | null>;
  business: Defaulted<string | null>;
}

/** The columns every document line has (migration 1030). */
interface DocumentLineColumns {
  id: string;
  position: number;
  description: string;
  quantity_milli: number;
  unit: Defaulted<string | null>;
  unit_price: number;
  tax_key: Defaulted<string | null>;
  tax_label: Defaulted<string | null>;
  tax_rate: Defaulted<number>;
  line_net: number;
  line_tax: number;
  line_total: number;
  created_at: string;
}

/** The columns of a quote's or an invoice's line that a credit note's line does not have. */
interface PricedLineColumns extends DocumentLineColumns {
  discount_kind: Defaulted<"amount" | "percent" | null>;
  discount_value: Defaulted<number | null>;
  discount_reason: Defaulted<string | null>;
  discount: Defaulted<number>;
  source_object: Defaulted<string | null>;
  source_id: Defaulted<string | null>;
  source_category: Defaulted<string | null>;
  source_price: Defaulted<number | null>;
}

/** Migration 1030: a quote's line; changed only while the quote is a draft. */
export interface CoreQuoteLineTable extends PricedLineColumns {
  quote_id: string;
  source: "record" | "custom";
}

/** Migration 1030: an invoice's line; changed only while the invoice is a draft. */
export interface CoreInvoiceLineTable extends PricedLineColumns {
  invoice_id: string;
  source: "record" | "custom" | "deduction";
  deducts_invoice_id: Defaulted<string | null>;
}

/** Migration 1030: a credit note's line; changed only while the credit note is a draft. */
export interface CoreCreditNoteLineTable extends DocumentLineColumns {
  credit_note_id: string;
  credits_line_id: Defaulted<string | null>;
}

/**
 * Migration 1070 (stage 39 step 8, ADR 0757): a record of a `billable` object taken by an invoice,
 * once (the primary key). Made with its draft line, deleted when the line leaves the draft or the
 * invoice releases it (a void, a credit note for the whole line); never changed.
 */
export interface CoreBillableClaimTable {
  object: string;
  record_id: string;
  invoice_id: string;
  invoice_line_id: string;
  of_object: string;
  of_id: string;
  created_at: string;
  created_by: string | null;
}

/**
 * Migration 1030 (decision 11 of stage 35): the document event log, read by `seq`. Insert only:
 * the database refuses any update or delete, and a row below the newest.
 */
export interface CoreInvoiceEventTable {
  seq: Generated<number>;
  document_kind: "quote" | "invoice" | "credit_note";
  document_id: string;
  invoice_id: string | null;
  event:
    | "issued"
    | "sent"
    | "payment_applied"
    | "payment_reversed"
    | "credited"
    | "refund_confirmed"
    | "paid_back"
    | "voided";
  payment_id: string | null;
  method: string | null;
  amount: number | null;
  currency: string | null;
  at: string;
  by_user: string | null;
}

/**
 * Migration 1270 (stage 58 step 1, ADR 0850): one stretch of time a staff member worked, the one
 * record of time worked. Times are unix seconds; `ends` is null while open. The database refuses
 * two overlapping entries of one account and a second open one.
 */
export interface CoreTimeEntryTable {
  id: string;
  account_id: string;
  starts: number;
  ends: number | null;
  break_minutes: Generated<number>;
  zone: string;
  local_date: string;
  against_object: string | null;
  against_record: string | null;
  how: "clocked" | "entered" | "by_approver";
  how_why: string | null;
  state: "open" | "waiting" | "approved" | "rejected";
  finish_missing: Generated<number>;
  recorded_starts: number | null;
  recorded_ends: number | null;
  recorded_break_minutes: number | null;
  approved_by: string | null;
  approved_at: string | null;
  rejected_why: string | null;
  /**
   * Migration 1273 (stage 58 step 2, ADR 0851): the host never approves it on a match ('person':
   * an approver's entry, a missing finish entered; 'approver': sent back or reopened, and never
   * withdrawn by its person).
   */
  held: "person" | "approver" | null;
  /** Migration 1273 (stage 58 step 2, ADR 0851): why an approver reopened it, while it waits. */
  reopened_why: string | null;
  note: string | null;
  start_key: string | null;
  made_by: string;
  created_at: string;
  updated_at: string;
}

/**
 * Migration 0812 (stage 45, ADR 0623): a shift offered for someone else to take. It leaves `open`
 * once; the database refuses every later move, so exactly one take wins.
 */
export interface CoreStaffOfferTable {
  id: string;
  object_type: string;
  record_id: string;
  from_account: string | null;
  made_by: string;
  to_account: string | null;
  /** The shift's start, unix seconds, kept current while open. */
  starts: number;
  /** The shift's kind (object and record), kept current while open. */
  kind_object: string | null;
  kind_record: string | null;
  state: "open" | "taken" | "withdrawn" | "cancelled" | "lapsed";
  made_at: string;
  taken_by: string | null;
  taken_at: string | null;
  ended_at: string | null;
  ended_by: string | null;
  why: string | null;
}

/**
 * Migration 0814 (stage 45 step 5, ADR 0628): a staff account's private calendar feed, by the
 * SHA-256 of its token (never the token), and the tool that made it.
 */
export interface CoreStaffFeedTable {
  account_id: string;
  token_hash: string;
  tool: string;
  created_at: string;
}

/** Migration 1050 (stage 36, ADR 0740): a conversation in the shared inbox. */
export interface CoreConversationTable {
  id: string;
  person_id: string | null;
  sender_address: Defaulted<string | null>;
  sender_hash: Defaulted<string | null>;
  channel: "email" | "chat";
  inbox_address: Defaulted<string | null>;
  subject: Defaulted<string | null>;
  status: Defaulted<"open" | "waiting" | "closed">;
  assignee_id: Defaulted<string | null>;
  category: Defaulted<string | null>;
  about_object: Defaulted<string | null>;
  about_id: Defaulted<string | null>;
  private_at: Defaulted<Timestamp | null>;
  private_by: Defaulted<string | null>;
  sender_unverified: Defaulted<number>;
  opened_at: Timestamp;
  last_inbound_at: Defaulted<Timestamp | null>;
  last_reply_at: Defaulted<Timestamp | null>;
  first_reply_at: Defaulted<Timestamp | null>;
  reply_due_at: Defaulted<Timestamp | null>;
  snoozed_until: Defaulted<Timestamp | null>;
  closed_at: Defaulted<Timestamp | null>;
  closed_by: Defaulted<string | null>;
  created_at: Timestamp;
  updated_at: Timestamp;
  version: Defaulted<number>;
  /**
   * Migration 2390 (ADR 2193): `app` is a person's one chat with the business, `direct` a private
   * chat with one staff account (`with_user_id`), left out of every read but the chat's own.
   */
  kind: Defaulted<"inbox" | "app" | "direct">;
  with_user_id: Defaulted<string | null>;
  person_read_at: Defaulted<Timestamp | null>;
  staff_read_at: Defaulted<Timestamp | null>;
}

/** Migration 2390 (ADR 1070): an admin opened one private chat to read it, and why. */
export interface CoreChatOpeningTable {
  id: string;
  conversation_id: string;
  admin_id: string;
  admin_name: string;
  reason: string;
  opened_at: Timestamp;
  ends_at: Timestamp;
  ended_at: Defaulted<Timestamp | null>;
}

/** Migration 2390 (ADR 1070): words from a private chat that one of its two sent the business. */
export interface CoreChatReportTable {
  id: string;
  conversation_id: string;
  person_id: string;
  user_id: string;
  reported_by: "person" | "staff";
  note: Defaulted<string | null>;
  messages: JsonText;
  created_at: Timestamp;
  answered_at: Defaulted<Timestamp | null>;
  answered_by: Defaulted<string | null>;
}

/**
 * Migration 1051 (stage 36 step 3, ADR 0749): a saved reply, a staff member's own (owner_id) or
 * shared by the inbox (owner_id null). `channels` and `slots` are JSON lists.
 */
export interface CoreSavedReplyTable {
  id: string;
  title: string;
  body: string;
  channels: string;
  owner_id: string | null;
  slots: Defaulted<string>;
  archived_at: Defaulted<Timestamp | null>;
  created_by: Defaulted<string | null>;
  updated_by: Defaulted<string | null>;
  created_at: Timestamp;
  updated_at: Timestamp;
  version: Defaulted<number>;
  /** Migration 1891 (stage 98 step 4): a product's starter, and when a screen starts with it. */
  starter_key: Defaulted<string | null>;
  starter_title: Defaulted<string | null>;
  starter_body: Defaulted<string | null>;
  ready_when: Defaulted<string | null>;
}

/**
 * Migration 1350 (stage 62 step 1, ADR 0890): a customer account's private calendar feed, by the
 * SHA-256 of its token (never the token).
 */
export interface CoreCustomerFeedTable {
  customer_id: string;
  token_hash: string;
  created_at: string;
}

/**
 * Migration 1135 (stage 51 step 3, ADR 0783): what identifies a Person at a check-in tablet. An
 * `app` code's secret (encrypted, for one sign-in) or a `card`'s code (an HMAC only). Never in a
 * rec_* view.
 */
export interface CorePersonCodeTable {
  id: string;
  person_id: string;
  kind: "app" | "card";
  code_hmac: string | null;
  label: string | null;
  issued_by: string | null;
  secret_enc: string | null;
  device_session_id: string | null;
  customer_session_id: string | null;
  guardian_id: string | null;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  revoked_by: string | null;
}

/** Migration 1135: a Person's PIN, as a slow hash, and its wrong tries over a day. */
export interface CorePersonPinTable {
  person_id: string;
  hash: string;
  salt: string;
  iterations: number;
  set_at: string;
  failed_count: Generated<number>;
  failed_since: string | null;
  disabled_at: string | null;
}

/** Migration 1135: a device's failed identifications this minute, per entry. No Person. */
export interface CoreIdentifyLockoutTable {
  device_id: string;
  entry: "name" | "code";
  window_started_at: string;
  failures: number;
  locked_until: string | null;
}

/** Migration 0815 (stage 45 step 4b, ADR 0650): a checklist template. Not personal. */
export interface CoreChecklistTable {
  id: string;
  name: string;
  purpose: string | null;
  active: number;
  version: number;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
  /**
   * Migration 0816 (ADR 0651): its standing schedule, if it has one: the ISO weekdays it is due
   * (JSON, 1 Monday … 7 Sunday), the local time it is due by (HH:MM), and who may do it.
   */
  days: ColumnType<string | null, string | null | undefined, string | null>;
  due_by: ColumnType<string | null, string | null | undefined, string | null>;
  doers_kind: ColumnType<
    "staff" | "role" | "grant" | null,
    "staff" | "role" | "grant" | null | undefined,
    "staff" | "role" | "grant" | null
  >;
  doers_value: ColumnType<string | null, string | null | undefined, string | null>;
}

/** Migration 0815: a template's steps as they are now (position from 0). */
export interface CoreChecklistStepTable {
  checklist_id: string;
  position: number;
  text: string;
  required: number;
  asks_note: number;
}

/**
 * Migration 0815: a run of a template on one record, its steps copied as they were (JSON). The
 * database refuses every change of a closed run, and of its ticks.
 */
export interface CoreChecklistRunTable {
  id: string;
  object_type: string;
  record_id: string;
  checklist_id: string;
  version: number;
  name: string;
  steps: string;
  account_id: string | null;
  /** Unix seconds, kept current while open. */
  opens: number;
  closes: number;
  state: "open" | "done" | "missed" | "cancelled";
  made_at: string;
  /** The record left its live states after the run opened: when, and by a rosterer or the host. */
  ended_at: string | null;
  ended_by: string | null;
  closed_at: string | null;
  closed_by: string | null;
  closed_why: string | null;
  missed_steps: string | null;
  /** Migration 0816 (ADR 0651): a day run's copy of who may do it; null on a record's run. */
  doers_kind: ColumnType<
    "staff" | "role" | "grant" | null,
    "staff" | "role" | "grant" | null | undefined,
    "staff" | "role" | "grant" | null
  >;
  doers_value: ColumnType<string | null, string | null | undefined, string | null>;
  /** A day run's due-by time (unix seconds), or null. */
  due_at: ColumnType<number | null, number | null | undefined, number | null>;
}

/**
 * Migration 0815: one tick of a run's step, keeping who ticked it and for whom. Never changed or
 * removed: a later tick of the step is a new row, and the latest counts.
 */
export interface CoreChecklistTickTable {
  id: string;
  run_id: string;
  position: number;
  state: "done" | "not_done" | "cleared";
  why: string | null;
  note: string | null;
  ticked_by: string;
  ticked_for: string;
  on_behalf: number;
  on_behalf_why: string | null;
  ticked_at: string;
}

/** Migration 0815: a correction someone who rosters added beside a closed run. */
export interface CoreChecklistNoteTable {
  id: string;
  run_id: string;
  text: string;
  written_by: string;
  written_at: string;
}

/** Migration 0812 (stage 45, ADR 0624): a batch's count guard; nothing is stored. */
export interface CoreStaffGuardTable {
  expected: number;
  actual: number;
}

/** Migration 0813 (stage 45 step 6, ADR 0627): who is counted for pay, from a local date. */
export interface CoreStaffPayBasisTable {
  account_id: string;
  from_date: string;
  basis: "by_time" | "by_class" | "not_counted";
  set_by: string;
  set_at: string;
}

/** Migration 0813 (stage 45 step 6, ADR 0627): a shift marked not worked, with why. */
export interface CoreStaffNotWorkedTable {
  object_type: string;
  record_id: string;
  /** The shift's start when marked, unix seconds. */
  starts: number;
  reason: string;
  marked_by: string;
  marked_at: string;
}

/** Migration 0813 (stage 45 step 6, ADR 0627): one version of one locked pay period. */
export interface CorePayPeriodTable {
  id: string;
  start_date: string;
  end_date: string;
  zone: string;
  /** Local midnights as unix seconds, half-open. */
  starts: number;
  ends: number;
  version: number;
  state: "locking" | "locked" | "reopened";
  locked_by: string;
  locked_at: string;
  reopened_by: string | null;
  reopened_at: string | null;
  reopen_reason: string | null;
}

/** Migration 0813 (stage 45 step 6, ADR 0627): one shift counted in a locked pay period. */
export interface CorePayLineTable {
  period_id: string;
  n: number;
  account_id: string;
  name: string;
  email: string;
  basis: "by_time" | "by_class";
  object_type: string;
  record_id: string;
  kind_object: string | null;
  kind_record: string | null;
  kind_name: string;
  title: string;
  place: string | null;
  starts: number;
  ends: number;
  local_date: string;
  local_start: string;
  local_end: string;
  shift_minutes: number;
  before_minutes: number;
  after_minutes: number;
  counted_minutes: number;
  counted: number;
  not_worked_reason: string | null;
  list_taken: number | null;
  marked_by: string | null;
  flagged: number;
  /**
   * Migration 1272 (stage 58 step 3, ADR 0852): where its minutes came from. A line locked before
   * it reads as a roster line, nothing recorded.
   */
  source: Generated<"roster" | "entry">;
  /** Shift plus set-up and pack-down minutes; null on a line locked before migration 1272. */
  rostered_minutes: number | null;
  recorded_minutes: Generated<number>;
  break_minutes: Generated<number>;
  /** How many approved entries it counts. */
  entries: Generated<number>;
  /** 1: a by-time shift with no approved entry, counted from the roster and for review. */
  not_recorded: Generated<number>;
  /** Who approved its entries (names). */
  approved_by: string | null;
}

/** Migration 1272 (stage 58 step 3, ADR 0852): one approved leave day in a locked pay period. */
export interface CorePayLeaveLineTable {
  period_id: string;
  n: number;
  account_id: string;
  name: string;
  email: string;
  request_id: string;
  local_date: string;
  type_id: string;
  type_name: string;
  paid: number;
  unit: "hours" | "days";
  /** Minutes for an hours type, hundredths of a day for a days type. */
  amount: number;
  approved_by: string | null;
}

/** Migration 1150 (stage 52 step 1, ADR 0790): one version of one closed month. */
export interface CoreFinancePeriodTable {
  id: string;
  /** `YYYY-MM`. */
  month: string;
  start_date: string;
  end_date: string;
  zone: string;
  /** Local midnights as unix seconds, half-open. */
  starts: number;
  ends: number;
  version: number;
  state: "closing" | "closed" | "reopened";
  closed_by: string;
  closed_at: string;
  entry_count: number;
  line_count: number;
  row_count: number;
  reopened_by: string | null;
  reopened_at: string | null;
  reopen_reason: string | null;
}

/** Migration 1150 (stage 52 step 1, ADR 0791): one book entry of a closed version. */
export interface CoreFinanceEntryTable {
  period_id: string;
  entry_key: string;
  n: number;
  kind: "day" | "payout" | "held" | "late";
  date: string;
  belongs_to: string | null;
  fingerprint: string;
}

/** Migration 1150 (stage 52 step 1, ADR 0791): one line of a book entry. */
export interface CoreFinanceEntryLineTable {
  period_id: string;
  entry_key: string;
  n: number;
  heading: string;
  side: "debit" | "credit";
  amount: number;
  tax_code: string | null;
  tax_country: string | null;
  method: string | null;
  category: string | null;
}

/** Migration 1150 (stage 52 step 1, ADR 0790): a report's row as a version closed it. */
export interface CoreFinanceRowTable {
  period_id: string;
  report: "sales" | "tax" | "refunds" | "payouts" | "owed" | "held" | "unearned" | "members";
  n: number;
  person_id: string | null;
  name: string | null;
  email: string | null;
  /** JSON: the row's amounts, dates and order ids, never a name. */
  data: string;
}

/** Migration 1150 (stage 52 step 1, ADR 0790): a source a version counted. */
export interface CoreFinanceCountedTable {
  source_kind: string;
  source_id: string;
  period_id: string;
  month: string;
}

/** Migration 1150 (stage 52 step 1, ADR 0790): the close's guard; nothing is stored. */
export interface CoreFinanceGuardTable {
  expected: number;
  actual: number;
}

/** Migration 1151 (stage 52 step 4, ADR 0793): a payout the provider sent to the bank. */
export interface CorePayoutTable {
  provider: string;
  ref: string;
  amount: number;
  currency: string;
  arrival_date: string;
  status: "paid" | "failed";
  itemised: number;
  line_count: number;
  lines_net: number;
  unreadable_lines: Generated<number>;
  created_at: string;
  read_at: string;
}

/** Migration 1151: one movement a payout settled. */
export interface CorePayoutLineTable {
  provider: string;
  ref: string;
  payout_ref: string;
  kind: "payment" | "refund" | "dispute" | "adjustment" | "fee" | "payout_reversal";
  amount: number;
  fee: number;
  currency: string;
  payment_ref: string | null;
  refund_ref: string | null;
  reversal_of: string | null;
  occurred_at: string;
}

/** Migration 1151: a recorded payout the provider later reported failed. */
export interface CorePayoutFailureTable {
  provider: string;
  payout_ref: string;
  date: string;
  seen_at: string;
}

/** Migration 1151: where the daily payout read is. */
export interface CorePayoutSyncTable {
  provider: string;
  account: string;
  pass_date: string;
  last_ok_date: string | null;
  pending: string | null;
  done: number;
  since: string;
  cursor: string | null;
  reading: string | null;
  line_cursor: string | null;
  state: "ok" | "unavailable" | "failing";
  reason: string | null;
  failures: Generated<number>;
  next_at: string;
  version: number;
  updated_at: string;
}

/** Migration 0812 (stage 45, ADR 0624): the local date the roster's daily work last ran. */
export interface CoreStaffRunTable {
  name: string;
  last_date: string;
}

/** Migration 0533 (stage 32b, ADR 0493): an allowance holder's terms, kept from its record. */
export interface CoreAllowanceTable {
  object_type: string;
  record_id: string;
  person_id: string | null;
  /** Null: unlimited. */
  uses: number | null;
  per: AllowancePer;
  zone: string;
  valid_from: string | null;
  valid_until: string | null;
  from_date: Defaulted<string | null>;
  until_date: Defaulted<string | null>;
  live: number;
  trashed: Defaulted<number>;
  prev_per: Defaulted<AllowancePer | null>;
  prev_zone: Defaulted<string | null>;
  applies_from: Defaulted<string | null>;
  updated_at: string;
}
export type AllowancePer = "total" | "week" | "month";

/** Migration 0533: a holder's count of uses in one period, refused past its limit. */
export interface CoreAllowancePeriodTable {
  object_type: string;
  record_id: string;
  period: string;
  per: AllowancePer;
  zone: string;
  starts_at: string;
  ends_at: string;
  uses: number | null;
  used: Defaulted<number>;
  rekeyed: Defaulted<number>;
  updated_at: string;
}

/** Migration 0533: one use a spender spent from a holder, and when it was given back. */
export interface CoreAllowanceUseTable {
  id: string;
  object_type: string;
  record_id: string;
  period: string;
  zone: string;
  spender_type: string;
  spender_id: string;
  person_id: string;
  at: string;
  at_date: string;
  spent_at: string;
  spent_by: "staff" | "customer" | "host";
  returned_at: Defaulted<string | null>;
  returned_by: Defaulted<"staff" | "customer" | "host" | null>;
  moved_from: Defaulted<string | null>;
  /** Migration 2320 (ADR 2120): how many uses it is, one unless its spender declares more. */
  units: Defaulted<number>;
}

/** Migration 0310 (ADR 0246): an assignment rule, ordered per object. */
export interface CoreAssignmentRuleTable {
  id: string;
  object_type: string;
  name: string;
  position: number;
  enabled: number;
  /** JSON array of { field, op, value?, via? }. */
  conditions: string;
  method: "roundRobin" | "user";
  /** JSON array of user ids. */
  user_ids: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

/** Migration 0310: a round-robin rule's rotation index (CHECK next_index >= 0 guards it). */
export interface CoreAssignmentStateTable {
  rule_id: string;
  next_index: number;
  updated_at: string | null;
}

/** Migration 0310: the owner used when no rule matches, per object. */
export interface CoreAssignmentFallbackTable {
  object_type: string;
  user_id: string | null;
  updated_at: string;
  updated_by: string;
}

/** Migration 0310: admin-edited options of an extension select field (`editableOptions`). */
export interface CoreFieldOptionsTable {
  object_type: string;
  field: string;
  /** JSON array of { value, label, color? }. */
  options: string;
  updated_at: string;
  updated_by: string;
}

/** Migration 0330 (ADR 0320): R2 objects to delete after a commit, drained with retries. */
export interface CoreBlobDeletionTable {
  key: string;
  queued_at: string;
  attempts: ColumnType<number, number | undefined, number>;
  last_error: string | null;
}

/**
 * Migration 2280 (stage 148, ADR 2080): a phone the business's app is signed in on, one per device
 * session, which says whose it is. The token never leaves the host but to the push gatekeeper.
 */
export interface CorePushDeviceTable {
  id: string;
  session_id: string;
  platform: "ios" | "android";
  token: string;
  token_hash: string;
  app_version: Defaulted<string | null>;
  created_at: string;
  seen_at: string;
}

/**
 * Migration 0172: one external delivery (email / Slack), keyed for exactly-once sending. Migration
 * 0210 (ADR 0206) adds `inApp` for a daily digest that went to the app only.
 */
export interface CoreNotificationDeliveryTable {
  key: string;
  kind: "notification" | "escalation" | "digest" | "route";
  channel: "email" | "slack" | "push" | "inApp";
  user_id: string | null;
  status: "waiting" | "sending" | "sent" | "pending" | "failed" | "skipped";
  detail: string | null;
  created_at: string;
}

export interface CoreExtensionKvTable {
  extension_id: string;
  key: string;
  value: string;
  updated_at: string;
}

/** Migration 0030: what a reviewer sees for an extension proposal (ADR 0041). */
export interface CoreExtensionProposalsTable {
  action_id: string;
  extension_id: string;
  commit_oid: string;
  base_commit: string | null;
  source: "shipped" | "runtime";
  version: string;
  message: string;
  diff: string;
  impact: string;
  check_result: string;
  ai_summary: string | null;
  ai_model: string | null;
  /** Migration 0250 (ADR 0230): the authoring.intent check, JSON, or null when none ran. */
  intent_check: string | null;
  created_by: string;
  created_at: string;
}

export type ExtensionSchemaStatus = "active" | "hidden";

export interface CoreExtensionObjectsTable {
  name: string;
  extension_id: string;
  local_name: string;
  table_name: string;
  status: ExtensionSchemaStatus;
  hidden_at: string | null;
  definition: string;
  created_at: string;
  updated_at: string;
}

export interface CoreExtensionFieldsTable {
  id: Generated<number>;
  extension_id: string;
  object: string;
  local_name: string;
  name: string;
  table_name: string;
  column_name: string | null;
  type: string;
  definition: string;
  status: ExtensionSchemaStatus;
  hidden_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Every core table and rec_* view, keyed by name. Extension (`x_*`) tables are never listed here.
 */
export type ChangeSetState = "open" | "committed" | "closed";
export type PendingActionStatus =
  | "pending"
  | "applied"
  | "failed"
  | "skipped"
  | "rejected"
  | "expired";

/** A group of pending actions reviewed together (migration 0010, ADR 0022). */
export interface CoreChangeSetTable {
  id: string;
  title: string | null;
  session_id: string | null;
  client_id: string | null;
  client_name: string | null;
  user_id: string;
  actor: StaffActor;
  origin: JsonText;
  explicit: Defaulted<number>;
  state: Defaulted<ChangeSetState>;
  created_at: Timestamp;
  updated_at: Timestamp;
  committed_at: Defaulted<Timestamp | null>;
  closed_at: Defaulted<Timestamp | null>;
}

/** One queued operation call (migration 0010). */
export interface CorePendingActionTable {
  id: string;
  change_set_id: string;
  operation: string;
  risk: AuditRisk;
  input: JsonText;
  reason: string;
  actor: StaffActor;
  user_id: string;
  origin: JsonText;
  granted_permissions: JsonText | null;
  bulk_size: Defaulted<number>;
  preview: JsonText;
  simulated: JsonText;
  provisional: Defaulted<JsonText>;
  depends_on: Defaulted<JsonText>;
  status: Defaulted<PendingActionStatus>;
  status_reason: Defaulted<string | null>;
  error: Defaulted<JsonText | null>;
  bindings: Defaulted<JsonText | null>;
  result: Defaulted<JsonText | null>;
  request_audit_id: Defaulted<string | null>;
  applied_audit_id: Defaulted<string | null>;
  decided_by: Defaulted<string | null>;
  decided_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
  expires_at: Timestamp;
  /** Migration 0063: set when input, preview and simulated were dropped for `summary`. */
  compacted_at: Defaulted<Timestamp | null>;
  summary: Defaulted<JsonText | null>;
  /** Migration 0110: outbound items (ADR 0051): the connection, facet and gatekeeper action. */
  connection_id: Defaulted<string | null>;
  facet_key: Defaulted<string | null>;
  gk_action: Defaulted<number | null>;
  action_kind: Defaulted<string | null>;
  /** Migration 0205 (ADR 0204): why the gate routed it to review; null: never auto-approved. */
  review_source: Defaulted<ReviewSource | null>;
  /** Migration 0256 (ADR 0238): the judge's check of an outbound message (outbound.message). */
  outbound_check: Defaulted<string | null>;
  /** Migration 0370 (ADR 0345): which approval claimed it, so it applies once. */
  execution_id: Defaulted<string | null>;
  execution_at: Defaulted<Timestamp | null>;
  /** Migration 0370: how the person decided. */
  decided_via: Defaulted<ApprovalVia | null>;
}

/** How a person gave an approval (ADR 0345). */
export type ApprovalVia = "tap" | "typed" | "spoken";

export interface CorePendingActionRecordsTable {
  action_id: string;
  object_type: string;
  record_id: string;
  action: string;
}

/** An OAuth authorization a user gave an MCP client (migration 0011). */
/**
 * Migration 1780 (stage 72 step 2): the assistant thread's messages, one thread per person, in
 * place of the AssistantAgent Durable Object's SQLite (`PostgresMessageStore` in core).
 */
export interface CoreAssistantMessageTable {
  user_id: string;
  seq: number;
  turn: number;
  role: string;
  via: string;
  parts: ColumnType<unknown, string, string>;
  playout: ColumnType<unknown, string | null | undefined, string | null>;
  search_text: string | null;
  words: ColumnType<string, never, never>;
  created_at: string;
  deleted_at: string | null;
}

/**
 * Migration 1781 (stage 72 step 4): an agent's working state between slices, in place of the
 * AgentJob Durable Object's SQLite.
 */
export interface CoreAgentJobWorkTable {
  job_id: string;
  phase: string;
  spec: ColumnType<unknown, string, string>;
  usage: ColumnType<unknown, string, string>;
  grant_usage: ColumnType<unknown, string, string>;
  filled: ColumnType<number, number | undefined, number>;
  lease: string | null;
  lease_expires_at: string | null;
  awaited_until: string | null;
  updated_at: string;
}

/** Migration 1781 (stage 72 step 4): an agent's conversation, in order. */
export interface CoreAgentJobMessageTable {
  job_id: string;
  seq: number;
  message: ColumnType<unknown, string, string>;
}

/**
 * Migration 1782 (stage 72 step 3): a turn of a person's assistant thread, in place of the
 * AssistantAgent Durable Object's `thread_turns`.
 */
export interface CoreAssistantTurnTable {
  user_id: string;
  turn: number;
  status: string;
  error: string | null;
  model: string | null;
  prefix_hash: string | null;
  started_at: string;
  finished_at: string | null;
}

/** Migration 1782 (stage 72 step 3): a thread's small values by name (`thread_meta` before). */
export interface CoreAssistantMetaTable {
  user_id: string;
  key: string;
  value: string;
}

/** Migration 1782 (stage 72 step 3): a running turn's events, for another process's sockets. */
export interface CoreAssistantTurnEventTable {
  user_id: string;
  turn: number;
  seq: number;
  event: ColumnType<unknown, string, string>;
}

/** Migration 1782 (stage 72 step 3): the builder chat's messages (stage 87, ADR 1090). */
export interface CoreBuildMessageTable {
  seq: number;
  turn: number;
  role: string;
  via: string;
  parts: ColumnType<unknown, string, string>;
  created_at: string;
  deleted_at: string | null;
}

/** Migration 1782 (stage 72 step 3): a builder turn, who asked, what they pointed at, its changes. */
export interface CoreBuildTurnTable {
  turn: number;
  status: string;
  error: string | null;
  by_user: string;
  by_name: string;
  pointed: ColumnType<unknown, string | undefined, string>;
  checklist: ColumnType<unknown, string | undefined, string>;
  started_at: string;
  finished_at: string | null;
}

/** Migration 1782 (stage 72 step 3): the months whose 80% notice the builder has given. */
export interface CoreBuildNoticeTable {
  month: string;
  said_at: string;
}

/**
 * Migration 1756 (stage 68 step 4): Code Mode's lease, one per user at a time (in place of the
 * CodeModeGate Durable Object).
 */
export interface CoreCodeModeLeaseTable {
  user_id: string;
  token: string;
  expires_at: string;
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

/**
 * Migration 1756 (stage 68 step 4): the MCP OAuth provider's key-value store (in place of
 * OAUTH_KV): a key, its value, the metadata a listing returns and when it expires.
 */
export interface CoreOAuthKvTable {
  key: string;
  value: string;
  metadata: ColumnType<unknown, string | null | undefined, string | null>;
  expires_at: string | null;
}

export interface CoreConnectedAppTable {
  id: string;
  user_id: string;
  client_id: string;
  client_name: string;
  client_uri: Defaulted<string | null>;
  redirect_host: Defaulted<string | null>;
  /** JSON array of scopes. */
  scopes: JsonText;
  grant_id: Defaulted<string | null>;
  created_at: Timestamp;
  last_used_at: Defaulted<Timestamp | null>;
  revoked_at: Defaulted<Timestamp | null>;
  revoked_by: Defaulted<string | null>;
  revoke_reason: Defaulted<string | null>;
}

/** Hourly counts of successful non-human reads (migration 0060, ADR 0090). */
export interface CoreAuditReadCountsTable {
  hour: string;
  actor: AuditActor;
  user_id: string;
  caller: Defaulted<string>;
  operation: string;
  count: Defaulted<number>;
  simulated: Defaulted<number>;
  first_at: Timestamp;
  last_at: Timestamp;
}

/** Append-only markers that authorise an audit retention purge (migration 0061, ADR 0090). */
export interface CoreAuditPurgesTable {
  id: Generated<number>;
  cutoff: Timestamp;
  retention_years: number;
  audit_id: string | null;
  user_id: string | null;
  at: Timestamp;
}

/** The storage gauge's cached measurement, one row (migration 0065). */
export interface CoreStorageStatsTable {
  id: number;
  size_bytes: number | null;
  tables: JsonText;
  measured_at: Timestamp;
}

// --- Stage 6a: integrations (migrations 0110-0112) -----------------------------------------------

export type ConnectionScope = "personal" | "org";
export type SharingLevel = "full" | "metadata" | "none";
export type ConnectionStatus = "connecting" | "active" | "expired" | "error" | "disconnected";

/** Gatekeepers an admin enabled (migration 0110). */
export interface CoreIntegrationVendorTable {
  vendor: string;
  enabled: Defaulted<number>;
  mode: Defaulted<"off" | "optional" | "on" | null>;
  updated_at: Timestamp;
  updated_by: Defaulted<string | null>;
}

/** The UI's mirror of a connection; its integration host DO is the authority (migration 0110). */
export interface CoreIntegrationConnectionTable {
  id: string;
  vendor: string;
  scope: ConnectionScope;
  owner_user_id: string;
  title: string;
  account_label: Defaulted<string | null>;
  sharing_level: Defaulted<SharingLevel>;
  status: Defaulted<ConnectionStatus>;
  error: Defaulted<string | null>;
  resources: Defaulted<JsonText>;
  sync: Defaulted<JsonText>;
  created_at: Timestamp;
  updated_at: Timestamp;
  connected_at: Defaulted<Timestamp | null>;
  disconnected_at: Defaulted<Timestamp | null>;
  last_sync_at: Defaulted<Timestamp | null>;
}

/** Outbound action kinds and their auto-approval (migration 0110, ADR 0051). */
export interface CoreOutboundKindTable {
  tag: string;
  vendor: string;
  label: string;
  auto_approvable: Defaulted<number>;
  auto_approve: Defaulted<number>;
  first_seen_at: Timestamp;
  updated_at: Timestamp;
  updated_by: Defaulted<string | null>;
}

/** Inbound webhook and sync events for stage 5 (migration 0110). */
export interface CoreIntegrationEventTable {
  id: string;
  source: "webhook" | "sync";
  connection_id: Defaulted<string | null>;
  type: string;
  external_id: Defaulted<string | null>;
  payload: JsonText;
  occurred_at: Timestamp;
  created_at: Timestamp;
  consumed_at: Defaulted<Timestamp | null>;
}

/** A message or event seen in one mailbox or calendar (migration 0111). */
export interface CoreSyncItemTable {
  connection_id: string;
  provider_id: string;
  external_key: string;
  kind: "email" | "meeting";
  activity_id: Defaulted<string | null>;
  /** Migration 0112: when the message was sent or the event starts (delete reconciliation). */
  occurred_at: Defaulted<Timestamp | null>;
  updated_at: Timestamp;
}

/** Suggested contacts (migration 0111, ADR 0052). */
export interface CoreSuggestedContactTable {
  email: string;
  domain: string;
  name: Defaulted<string | null>;
  message_count: Defaulted<number>;
  first_seen_at: Timestamp;
  last_seen_at: Timestamp;
  status: Defaulted<"open" | "added" | "dismissed">;
  person_id: Defaulted<string | null>;
  decided_by: Defaulted<string | null>;
  decided_at: Defaulted<Timestamp | null>;
}

/** Job-change suggestions from mail signals (migration 0111). */
export interface CoreJobChangeSuggestionTable {
  id: string;
  person_id: string;
  signal: "bounce" | "signature" | "domain";
  dedupe_key: string;
  evidence: JsonText;
  proposal: JsonText;
  status: Defaulted<"open" | "applied" | "dismissed">;
  created_at: Timestamp;
  decided_by: Defaulted<string | null>;
  decided_at: Defaulted<Timestamp | null>;
}

/** The last signature seen from a known person (migration 0111). */
export interface CorePersonSignatureTable {
  person_id: string;
  email: string;
  signature_hash: string;
  company: Defaulted<string | null>;
  title: Defaulted<string | null>;
  seen_at: Timestamp;
}

/**
 * The transition engine's history (migration 0420, ADR 0425; `core_stage_history` before it): one
 * position a record has been in. `left_at` is null for the current one. A stage row holds the
 * stage record's id and open, won or lost; a state row holds the state's value, no group, and
 * `open` or `final`.
 */
export interface CoreTransitionHistoryTable {
  id: string;
  object_type: string;
  record_id: string;
  form: Generated<"stages" | "states">;
  position_id: string;
  group_id: string | null;
  position_type: "open" | "won" | "lost" | "final";
  entered_at: Timestamp;
  left_at: Timestamp | null;
  entered_by: string | null;
  /** Who made the move: staff, a customer, or platform code. */
  entered_as: Generated<"staff" | "customer" | "host">;
}

/** Migration 0421 (ADR 0426): an order. Amounts are integers in the currency's minor unit. */
export type OrderState = "pending" | "part_paid" | "paid" | "cancelled" | "expired" | "refunded";
export interface CoreOrderTable {
  id: string;
  /** Null when the address matched several people, and after the person is erased. */
  person_id: string | null;
  email: string | null;
  currency: string;
  total: number;
  /** The sum of the verified payments applied. */
  paid: Generated<number>;
  state: Generated<OrderState>;
  pay: Generated<"full" | "deposit">;
  deposit: Defaulted<number | null>;
  balance_due_at: Defaulted<Timestamp | null>;
  expires_at: Defaulted<Timestamp | null>;
  placed_as: "customer" | "public" | "staff";
  provider: Defaulted<string | null>;
  provider_ref: Defaulted<string | null>;
  /** SHA-256 of a guest's token for this one order. */
  access_hash: Defaulted<string | null>;
  access_until: Defaulted<Timestamp | null>;
  paid_at: Defaulted<Timestamp | null>;
  cancelled_at: Defaulted<Timestamp | null>;
  refunded_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
  updated_at: Timestamp;
  /** Counts updates; a write from a stale read fails (trigger core_order_stale). */
  version: Generated<number>;
  /** Migration 0422: what has gone back to the buyer, the sum of the confirmed refunds. */
  refunded: Generated<number>;
  /** Migration 0422: SHA-256 of the confirmation email's token for this one order. */
  email_link_hash: Defaulted<string | null>;
  /** Migration 0516: the provider's tax on the applied payments (ADR 0479). */
  tax_amount: Generated<number>;
  /** Migration 0516: the tax the provider said went back with refunds. */
  tax_refunded: Generated<number>;
  /** Migration 0516: the country the latest taxed payment was charged for. */
  tax_country: Defaulted<string | null>;
  /** Migration 0530: a subscription period's order (ADR 0486): its subscription, period, invoice. */
  subscription_id: Defaulted<string | null>;
  period_start: Defaulted<Timestamp | null>;
  period_end: Defaulted<Timestamp | null>;
  invoice_ref: Defaulted<string | null>;
  /** Migration 0530: a period paid other than as agreed, recorded for what was paid. */
  period_flag: Defaulted<"paid_less" | "paid_more" | "not_as_agreed" | null>;
  /**
   * Migration 0856 (ADR 0647): when the provider took a period's payment (its verified event's
   * time), as against `paid_at` (when the host processed it). Null: not a period's order.
   */
  provider_paid_at: Defaulted<Timestamp | null>;
  /** Migration 0950: the sum of the order's adjustments; `total` is after them (ADR 0690). */
  discount: Generated<number>;
  /**
   * Migration 0932 (ADR 0682): where an order with goods is sold, worked out by the host from its
   * delivery when it starts, never changed. Null: no goods.
   */
  channel: Defaulted<"online" | "in_person" | null>;
  /**
   * Migration 1031 (stage 35, ADR 0731): the invoice that started the order, fixed once written.
   * Null for every other order.
   */
  invoice_id: Defaulted<string | null>;
  /**
   * Migration 1031 (ADR 0735): what credit notes took off what was still owed. The balance is
   * `total - paid - credited`; only an invoice's order has one, and it never goes down.
   */
  credited: Generated<number>;
  /** Migration 2480: the location it belongs to; null: made before, the main one. */
  location: Defaulted<string | null>;
  /** Migration 2650 (ADR 2452): the location a desk sale was made at; null: `location`. */
  sold_at: Defaulted<string | null>;
  for_person_id: Defaulted<string | null>;
}

/**
 * Migration 0932 (stage 37, ADR 0682): an order's delivery, its kind and a post delivery's
 * address. In no rec_* view; read one order at a time. The buyer's erase blanks the address.
 */
export interface CoreOrderDeliveryTable {
  order_id: string;
  line_id: string;
  kind: "post" | "collect" | "here";
  name: string | null;
  line1: string | null;
  line2: string | null;
  city: string | null;
  region: string | null;
  postcode: string | null;
  country: string | null;
  created_at: Timestamp;
  erased_at: Defaulted<Timestamp | null>;
  /** Migration 0953: the option's own price and its free-over amount, as priced at the start. */
  price: Defaulted<number | null>;
  free_over: Defaulted<number | null>;
}

export interface CoreOrderLineTable {
  id: string;
  order_id: string;
  position: number;
  /** What is bought: a sellable object's registry name and the record's id. */
  object_type: string;
  record_id: string;
  title: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  created_at: Timestamp;
  /** Migration 0516: the provider's tax on this line's share of each payment. */
  tax_amount: Generated<number>;
  /** Migration 0516: the product tax code it was last charged at. */
  tax_code: Defaulted<string | null>;
  /** Migration 0950: the line's share of the order's adjustments; its net is the difference. */
  line_discount: Generated<number>;
  /** Migration 2310 (stage 151): a plan paid once, upfront: its price and how long it gives. */
  price_id: Defaulted<string | null>;
  lasts_unit: Defaulted<"weeks" | "months" | null>;
  lasts: Defaulted<number | null>;
  /** Migration 2620 (stage 182): the first day of what it grants, when its buyer picked one. */
  first_day: Defaulted<string | null>;
}

/**
 * Money off an order (stage 34, ADR 0690, migration 0950): on a line, or on the whole order and
 * spread over its lines. Never changed, except marked removed once and a reason blanked by erase.
 */
export interface CoreOrderAdjustmentTable {
  id: string;
  order_id: string;
  /** Null: the whole order, spread over its lines in proportion. */
  line_id: string | null;
  /** Migration 1031: `prepaid` and `rounding` are the host's, on an invoice's order (ADR 0731). */
  kind: "code" | "automatic" | "staff" | "referral" | "prepaid";
  source_object: Defaulted<string | null>;
  source_id: Defaulted<string | null>;
  /** A staff adjustment: the user who gave it. */
  given_by: Defaulted<string | null>;
  reason: Defaulted<string | null>;
  /** Asked as a percentage, when it was. */
  percent: Defaulted<number | null>;
  /** Positive minor units. */
  amount: number;
  /** The pending action it waited in, when it did. */
  approval: Defaulted<string | null>;
  created_at: Timestamp;
  removed_at: Defaulted<Timestamp | null>;
  removed_by: Defaulted<string | null>;
}

/**
 * Migration 1031 (stage 35 step 5, ADR 0735): what an issued credit note gives back on one payment
 * of its invoice's order. A provider's payment names the refund asked for in the credit note's
 * batch; a recorded one is owed until a person records it paid back (`refund_id`, `paid_back_at`).
 */
export interface CoreCreditNoteRefundTable {
  id: string;
  credit_note_id: string;
  order_id: string;
  provider: string;
  payment_ref: string;
  method: "provider" | "recorded";
  amount: number;
  refund_id: Defaulted<string | null>;
  paid_back_at: Defaulted<Timestamp | null>;
  /** A provider's refund asked again after one rejected, expired or failed: 2, 3, … */
  attempt: Defaulted<number>;
  /** A provider's: when the provider confirmed its refund. */
  confirmed_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
}

/**
 * A discount's use by an order (stage 34 step 4, ADR 0693, migration 0953): held from the order's
 * start, used when it is paid, released when it ends unpaid or its code is changed. The limits are
 * copied from the discount (and code) record so the database refuses a use past them.
 */
export interface CoreDiscountUseTable {
  id: string;
  discount_object: string;
  discount_id: string;
  code_object: string | null;
  code_id: string | null;
  kind: "code" | "automatic";
  person_id: string | null;
  order_id: string | null;
  state: "held" | "used" | "released";
  amount: number;
  max_uses: number | null;
  max_per_person: number | null;
  code_max_uses: number | null;
  created_at: Timestamp;
  updated_at: Timestamp;
  /** A membership's (ADR 2302): its subscription, instead of an order. */
  subscription_id: Defaulted<string | null>;
  /** A membership's held use counts until its page can no longer be paid. */
  expires_at: Defaulted<string | null>;
  /** Something given instead of money off, in words; and the record the host made for it. */
  gift: Defaulted<string | null>;
  gift_object: Defaulted<string | null>;
  gift_id: Defaulted<string | null>;
  gift_given_at: Defaulted<string | null>;
  /** The record made for it, void when the order is refunded in full. */
  gift_record_id: Defaulted<string | null>;
}

/** A record a paid order line granted (stage 27, ADR 0435, migration 0450). */
export interface CoreOrderGrantTable {
  /** The granted record: its object's registry name and its id. */
  object_type: string;
  record_id: string;
  order_id: string;
  line_id: string;
  /** The host's unguessable code, when the grant declares one. Unique. */
  code: string | null;
  created_at: Timestamp;
  /** Migration 2310 (stage 151): when what an upfront plan gave ends by itself. */
  ends_at: Defaulted<Timestamp | null>;
}

/** Who one unit of an order's line is for (stage 183, ADR 2433, migration 2630). */
export interface CoreOrderPersonTable {
  id: string;
  order_id: string;
  line_id: string;
  unit: number;
  kind: "self" | "child" | "guest";
  /** Null for a visitor, and for a guest until it is paid. */
  person_id: string | null;
  name: string | null;
  email: string | null;
  /** The buyer's Person, else `email:` and the address. */
  booked_by: string;
  of_object: string;
  of_id: string;
  most_each: number | null;
  most_family: number | null;
  most_others: number | null;
  state: "held" | "going" | "gone";
  /** What it gave, once paid. */
  object_type: Defaulted<string | null>;
  record_id: Defaulted<string | null>;
  token_hash: Defaulted<string | null>;
  token_until: Defaulted<Timestamp | null>;
  links_sent: Defaulted<number>;
  /** Merged with somebody else: the link the buyer was given ended, and there is no other. */
  link_ended: Defaulted<boolean>;
  signed_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/** A place given up, once, and what it gave back (stage 183, ADR 2434, migration 2630). */
export interface CorePullOutTable {
  object_type: string;
  record_id: string;
  order_id: string;
  line_id: string;
  gives: "money" | "credit" | "nothing";
  amount: number;
  paid: number;
  currency: string;
  why: "buyer" | "staff" | "called_off";
  by_user: string | null;
  reason: string | null;
  created_at: Timestamp;
}

/** A verified payment the provider reported, once per provider event. */
export interface CoreOrderPaymentTable {
  provider: string;
  event_id: string;
  order_id: string;
  amount: number;
  currency: string;
  outcome: "applied" | "mismatch" | "late";
  payment_ref: Defaulted<string | null>;
  received_at: Timestamp;
  /** Migration 0422: a late payment staff honoured, or that was refunded. */
  resolved: Defaulted<"honoured" | "refunded" | null>;
  resolved_at: Defaulted<Timestamp | null>;
  /** Migration 0516: the provider's tax on this payment, and its country. Null: not taxed. */
  tax_amount: Defaulted<number | null>;
  tax_country: Defaulted<string | null>;
  /** Migration 0530: the subscription invoice this payment paid. */
  invoice_ref: Defaulted<string | null>;
  /**
   * Migration 0952 (ADR 0694): how it was paid. `provider` rows are the provider's verified
   * payments; the others are the host's (provider `host`), made by `applyOtherPayment`.
   */
  method: Defaulted<PaymentMethod>;
  /** A recorded payment: how, who received it, the day they did, and the payer's reference. */
  recorded_kind: Defaulted<RecordedKind | null>;
  recorded_by: Defaulted<string | null>;
  received_on: Defaulted<string | null>;
  reference: Defaulted<string | null>;
  voucher_id: Defaulted<string | null>;
  stored_value_id: Defaulted<string | null>;
  /** A reversal: the event id of the host's row it undoes (its amount negated), and why. */
  reverses: Defaulted<string | null>;
  reason: Defaulted<string | null>;
}

/** Migration 0952 (ADR 0694): the ways an order's payment is made. */
export type PaymentMethod = "provider" | "recorded" | "voucher" | "stored_value";
/** How a recorded payment was paid. */
export type RecordedKind = "transfer" | "cash" | "cheque" | "card_machine" | "other";

/** Migration 2350 (ADR 2150): money a person has with the business (`credit`), or a gift card's. */
export interface CoreStoredValueTable {
  id: string;
  kind: "credit" | "gift_card";
  person_id: Defaulted<string | null>;
  currency: string;
  balance: Defaulted<number>;
  main: ColumnType<number, number | boolean | undefined, number | boolean>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/** Migration 2350: one amount put in, and what is left of it. Kept by the entries' trigger. */
export interface CoreStoredValueLotTable {
  id: string;
  stored_value_id: string;
  remaining: number;
  expires_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
}

/** Migration 2350: what happened to stored value, append only. Amounts out are negative. */
export interface CoreStoredValueEntryTable {
  id: string;
  stored_value_id: string;
  lot_id: string;
  kind: "issue" | "hold" | "spend" | "release" | "refund" | "expire" | "void";
  amount: number;
  rule: "staff" | "refund" | "order" | "gift_card" | "bought" | "expired" | "erased" | "reward";
  order_id: Defaulted<string | null>;
  payment_id: Defaulted<string | null>;
  refund_id: Defaulted<string | null>;
  from_id: Defaulted<string | null>;
  expires_at: Defaulted<Timestamp | null>;
  by_user: Defaulted<string | null>;
  approval: Defaulted<string | null>;
  why: Defaulted<string | null>;
  created_at: Timestamp;
}

/** Migration 2350 (ADR 2152): a gift card; its money is the stored value row of the same id. */
export interface CoreGiftCardTable {
  id: string;
  order_id: string;
  amount: number;
  state: "unpaid" | "live" | "void";
  buyer_person_id: Defaulted<string | null>;
  from_name: Defaulted<string | null>;
  to_name: Defaulted<string | null>;
  to_email: Defaulted<string | null>;
  message: Defaulted<string | null>;
  send_on: string;
  mail: "none" | "queued" | "sending" | "sent" | "failed" | "cancelled";
  mail_key: Defaulted<string | null>;
  mail_attempts: Defaulted<number>;
  mail_next_at: Defaulted<Timestamp | null>;
  mail_claimed_at: Defaulted<Timestamp | null>;
  mail_error: Defaulted<string | null>;
  sent_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/** Migration 2350: the hashes of the codes that open a gift card. */
export interface CoreGiftCardCodeTable {
  code_hash: string;
  gift_card_id: string;
  created_at: Timestamp;
  stopped_at: Defaulted<Timestamp | null>;
}

/** Migration 0422: a checkout the host opened on the provider's page for an order. */
export interface CoreOrderCheckoutTable {
  provider: string;
  ref: string;
  order_id: string;
  amount: number;
  currency: string;
  kind: "full" | "deposit" | "balance" | "part";
  created_at: Timestamp;
  /** Migration 0516: the taxed lines sent to the provider (JSON). Null: not taxed. */
  tax_lines: Defaulted<string | null>;
  /** Migration 2350: the credit the page was opened with; it asks for the rest. */
  credit: Defaulted<number>;
}

/** Migration 0422: a verified payment or refund event the gatekeeper delivered. */
export interface CorePaymentEventTable {
  provider: string;
  event_id: string;
  kind: "payment" | "refund" | "subscription";
  connection_id: Defaulted<string | null>;
  /** The event as JSON: ids, amounts and the currency. */
  payload: string;
  received_at: Timestamp;
  applied_at: Defaulted<Timestamp | null>;
  outcome: Defaulted<string | null>;
  attempts: Generated<number>;
}

/** Migration 0422: a refund staff asked for, or the provider confirmed. */
export interface CoreOrderRefundTable {
  id: string;
  order_id: string;
  provider: string;
  payment_ref: Defaulted<string | null>;
  amount: number;
  currency: string;
  reason: Defaulted<string | null>;
  status: "requested" | "confirmed";
  pending_action_id: Defaulted<string | null>;
  requested_by: Defaulted<string | null>;
  requested_at: Defaulted<Timestamp | null>;
  provider_refund_ref: Defaulted<string | null>;
  event_id: Defaulted<string | null>;
  confirmed_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
  /** Migration 0516: the tax this refund gave back, when the provider said. */
  tax_amount: Defaulted<number | null>;
  /** Migration 0530: a credit note's tax that arrived before the refund's confirmation. */
  reported_tax: Defaulted<number | null>;
  /** Migration 0952: the way it went back; a recorded one, how a person paid it back. */
  method: Defaulted<PaymentMethod>;
  recorded_kind: Defaulted<RecordedKind | null>;
  reference: Defaulted<string | null>;
}

/** Migration 0530 (ADR 0485): a subscription's state, mirrored from the provider's. */
export type SubscriptionState =
  | "incomplete"
  | "expired"
  | "trialing"
  | "active"
  | "past_due"
  | "unpaid"
  | "paused"
  | "ended";
export type SubscriptionInterval = "week" | "month" | "year";

/** Migration 2400 (ADR 2201): one amount for one person's next payment. */
export interface CorePendingChargeTable {
  id: string;
  person_id: string;
  amount: number;
  currency: string;
  /** What the person reads. */
  title: string;
  source: "rule" | "staff";
  rule: Defaulted<string | null>;
  /** What a rule asked it for, once: "payment_failed:<invoice>". */
  occasion: Defaulted<string | null>;
  added_by: Defaulted<string | null>;
  state: "waiting" | "taken" | "ordered" | "removed";
  subscription_id: Defaulted<string | null>;
  tax_code: Defaulted<string | null>;
  claimed_at: Defaulted<Timestamp | null>;
  provider_ref: Defaulted<string | null>;
  invoice_ref: Defaulted<string | null>;
  order_id: Defaulted<string | null>;
  created_at: Timestamp;
  settled_at: Defaulted<Timestamp | null>;
  removed_by: Defaulted<string | null>;
  removed_reason: Defaulted<string | null>;
}

/** Migration 2400 (ADR 2202): a subscription's payment that failed, until it is settled. */
export interface CoreOwedPaymentTable {
  id: string;
  provider: string;
  invoice_ref: string;
  subscription_id: string;
  person_id: Defaulted<string | null>;
  amount: number;
  currency: string;
  title: string;
  attempts: Defaulted<number>;
  next_attempt_at: Defaulted<Timestamp | null>;
  pay_url: Defaulted<string | null>;
  owed_since: Timestamp;
  observed_at: Timestamp;
  settled_at: Defaulted<Timestamp | null>;
  settled_how: Defaulted<"paid" | "written_off" | null>;
  settled_by: Defaulted<string | null>;
  settled_reason: Defaulted<string | null>;
  staff_told_at: Defaulted<Timestamp | null>;
}

/** Migration 2400 (ADR 2202): one email about money owed. */
export interface CoreOwingMailTable {
  id: string;
  person_id: string;
  what: "failed" | "staff";
  owed_id: Defaulted<string | null>;
  to_address: string;
  words: Defaulted<string | null>;
  sent_by: Defaulted<string | null>;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: Defaulted<number>;
  next_at: Timestamp | null;
  claimed_at: Defaulted<Timestamp | null>;
  sent_at: Defaulted<Timestamp | null>;
  pending_action_id: Defaulted<string | null>;
  error: Defaulted<string | null>;
  created_at: Timestamp;
}

/** Migration 2680 (stage 188): one thing a business tells people. */
export interface CoreNoticeTable {
  id: string;
  what: "hours" | "rules" | "price" | "class" | "other";
  title: string;
  words: string;
  starts_on: Defaulted<string | null>;
  channels: JsonText;
  audience: JsonText;
  audience_label: string;
  send_at: Timestamp;
  state: "scheduled" | "sent" | "stopped";
  sent_at: Defaulted<Timestamp | null>;
  stopped_at: Defaulted<Timestamp | null>;
  again_at: Defaulted<Timestamp | null>;
  sent_by: Defaulted<string | null>;
  created_at: Timestamp;
}

/** Migration 2680 (stage 188): one person told, or why not. */
export interface CoreNoticePersonTable {
  id: string;
  notice_id: string;
  person_id: string;
  about_id: Defaulted<string | null>;
  subscription_id: Defaulted<string | null>;
  /** A guest, by this visit: told by email alone. */
  visit_id: Defaulted<string | null>;
  state: "queued" | "waiting" | "told" | "not_told" | "left_out" | "stopped";
  reason: Defaulted<string | null>;
  facts: Defaulted<JsonText | null>;
  app_state: Defaulted<"queued" | "sent" | "skipped" | "failed" | null>;
  text_state: Defaulted<"queued" | "sending" | "sent" | "skipped" | "failed" | null>;
  sends: Defaulted<number>;
  next_at: Defaulted<Timestamp | null>;
  told_at: Defaulted<Timestamp | null>;
  opened_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
}

/** Migration 2680 (stage 188): one email of a notice. */
export interface CoreNoticeMailTable {
  id: string;
  recipient_id: string;
  to_address: string;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: Defaulted<number>;
  next_at: Defaulted<Timestamp | null>;
  claimed_at: Defaulted<Timestamp | null>;
  sent_at: Defaulted<Timestamp | null>;
  pending_action_id: Defaulted<string | null>;
  error: Defaulted<string | null>;
  created_at: Timestamp;
}

/** Migration 2680 (stage 188): the new price a notice tells of. */
export interface CorePriceRiseTable {
  notice_id: string;
  plan_object: string;
  plan_id: string;
  plan_title: string;
  price_id: string;
  location_id: Defaulted<string | null>;
  from_amount: number;
  to_amount: number;
  currency: string;
  starts_at: Timestamp;
  skip_contracts: boolean;
  joined_months: Defaulted<number>;
  notice_days: number;
  leave_days: number;
  applied_at: Defaulted<Timestamp | null>;
}

/** Migration 2680 (stage 188): a pack's setting that changes on a day. */
export interface CoreRuleChangeTable {
  id: string;
  notice_id: Defaulted<string | null>;
  extension_id: string;
  setting: string;
  was: Defaulted<JsonText | null>;
  value: JsonText;
  starts_at: Timestamp;
  applied_at: Defaulted<Timestamp | null>;
  stopped_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
}

/** Migration 0530: a subscription checkout the host opened. */
export interface CoreSubscriptionCheckoutTable {
  id: string;
  provider: string;
  ref: string;
  payer_person_id: string | null;
  holder_person_id: string | null;
  email: string | null;
  placed_as: "customer" | "public" | "staff";
  plan_object: string;
  plan_id: string;
  plan_title: string;
  amount: number;
  currency: string;
  interval: SubscriptionInterval;
  trial_days: Defaulted<number | null>;
  trial_end: Defaulted<Timestamp | null>;
  tax_code: Defaulted<string | null>;
  subscription_ref: Defaulted<string | null>;
  created_at: Timestamp;
  /** Migration 0532: the continuation offer this checkout was opened from, if any. */
  offer_id: Defaulted<string | null>;
  /**
   * Migration 0855 (ADR 0646): its Person or address was erased before the provider confirmed
   * it. A later confirmation makes no subscription.
   */
  erased_at: Defaulted<string | null>;
  /**
   * Migration 0856 (stage 44 step 7, ADR 0647): the cooling-off days in force when it was started
   * (the plan's pack's setting): the subscription's days for good, whatever the setting later.
   * Null: no cooling off on the plan, or started before it was built (0 days).
   */
  cooling_off_days: Defaulted<number | null>;
  /** Migration 2310 (stage 151): the price chosen, as it was agreed when the page was opened. */
  interval_count: Generated<number>;
  price_id: Defaulted<string | null>;
  committed_until: Defaulted<Timestamp | null>;
  moves_after_unit: Defaulted<"weeks" | "months" | "payments" | null>;
  moves_after: Defaulted<number | null>;
  then_price_id: Defaulted<string | null>;
  then_amount: Defaulted<number | null>;
  then_interval: Defaulted<SubscriptionInterval | null>;
  then_interval_count: Defaulted<number | null>;
  first_amount: Defaulted<number | null>;
  first_until: Defaulted<Timestamp | null>;
  /** Migration 2400 (stage 160): the joining fees agreed. Null: none. */
  fees: Defaulted<string | null>;
  /** Migration 2410 (stage 161): what leaving takes, a later start and a stop. */
  leave_terms: Defaulted<string | null>;
  starts_at: Defaulted<Timestamp | null>;
  stops_at: Defaulted<Timestamp | null>;
  /** Migration 2420 (stage 162): what pausing takes. */
  pause_terms: Defaulted<string | null>;
}

/** Migration 0530: a subscription the provider runs and the host mirrors. */
export interface CoreSubscriptionTable {
  id: string;
  payer_person_id: string | null;
  holder_person_id: string | null;
  email: string | null;
  placed_as: "customer" | "public" | "staff";
  plan_object: string;
  plan_id: string;
  plan_title: string;
  amount: number;
  currency: string;
  interval: SubscriptionInterval;
  tax_code: Defaulted<string | null>;
  state: Generated<SubscriptionState>;
  provider: string;
  provider_ref: string;
  customer_ref: Defaulted<string | null>;
  trial_end: Defaulted<Timestamp | null>;
  current_period_start: Defaulted<Timestamp | null>;
  current_period_end: Defaulted<Timestamp | null>;
  cancel_at_period_end: Generated<number>;
  /** A date it ends on that was set at the provider another way; resume does not undo it. */
  cancel_at: Defaulted<Timestamp | null>;
  canceled_at: Defaulted<Timestamp | null>;
  ended_at: Defaulted<Timestamp | null>;
  end_reason: Defaulted<string | null>;
  action_url: Defaulted<string | null>;
  failing_since: Defaulted<Timestamp | null>;
  /** Migration 1610: failed payment attempts since the last paid invoice (stage 82, ADR 1020). */
  failed_in_row: Generated<number>;
  observed_at: Timestamp;
  created_at: Timestamp;
  updated_at: Timestamp;
  version: Generated<number>;
  /** Migration 2310 (stage 151): how often it is paid, its contract and the price it moves to. */
  interval_count: Generated<number>;
  price_id: Defaulted<string | null>;
  committed_until: Defaulted<Timestamp | null>;
  moves_at: Defaulted<Timestamp | null>;
  then_price_id: Defaulted<string | null>;
  then_amount: Defaulted<number | null>;
  then_interval: Defaulted<SubscriptionInterval | null>;
  then_interval_count: Defaulted<number | null>;
  then_plan_id: Defaulted<string | null>;
  then_plan_title: Defaulted<string | null>;
  /** Migration 2410 (stage 161): what leaving takes, a later start and a stop. */
  leave_terms: Defaulted<string | null>;
  starts_at: Defaulted<Timestamp | null>;
  stops_at: Defaulted<Timestamp | null>;
  contract_told: Defaulted<Timestamp | null>;
  /** Migration 2420 (stage 162): what pausing takes. */
  pause_terms: Defaulted<string | null>;
}

/**
 * Migration 0531: one free trial per holder per plan object (ADR 0489). A checkout opened with a
 * trial holds it until `held_until`; the provider's confirmation uses it (`used_at`).
 */
export interface CoreSubscriptionTrialTable {
  checkout_id: string;
  holder_person_id: string;
  plan_object: string;
  plan_id: string;
  url: string;
  checkout_ref: string;
  /** `customer:<id>` or `staff:<user id>`: the page goes back only to whoever opened it. */
  opened_by: string;
  amount: number;
  trial_days: number;
  held_until: Timestamp;
  used_at: Defaulted<Timestamp | null>;
  /** A lapsed hold released once the provider said its page expired uncompleted. */
  released_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
}

/** Migration 0580 (stage 32b, ADR 0510): the record a subscription granted (a membership). */
export interface CoreSubscriptionGrantTable {
  subscription_id: string;
  object_type: string;
  record_id: string;
  created_at: Timestamp;
}

/**
 * Migration 0630 (stage 32b, ADRs 0530 and 0531): a plan change or a pause the host asked the
 * provider for, and how far it has got.
 */
export interface CoreSubscriptionChangeTable {
  id: string;
  subscription_id: string;
  kind: "upgrade" | "downgrade" | "pause" | "move";
  state: "requested" | "waiting" | "applied" | "lapsed" | "withdrawn";
  from_plan_id: string;
  from_plan_title: string;
  from_amount: number;
  to_plan_id: string | null;
  to_plan_title: string | null;
  to_amount: number | null;
  pause_from: Timestamp | null;
  pause_until: Timestamp | null;
  effective_at: Timestamp | null;
  expires_at: Timestamp;
  call_outcome: "sent" | "pending" | "unknown" | "refused" | null;
  call_error: string | null;
  action_url: string | null;
  end_outcome: "sent" | "pending" | "unknown" | "refused" | null;
  end_error: string | null;
  end_at: Timestamp | null;
  reason: string;
  requested_by: string;
  requested_at: Timestamp;
  applied_at: Timestamp | null;
  updated_at: Timestamp;
  /** Migration 2310 (stage 151): the price changed to, and a last part paid before a move. */
  from_interval: Defaulted<SubscriptionInterval | null>;
  from_interval_count: Defaulted<number | null>;
  to_price_id: Defaulted<string | null>;
  to_interval: Defaulted<SubscriptionInterval | null>;
  to_interval_count: Defaulted<number | null>;
  to_committed_until: Defaulted<Timestamp | null>;
  part_amount: Defaulted<number | null>;
  /**
   * Migration 2600 (stage 180): a pause a suspension asked for, or whose end it moved. The last three are
   * 2420's too: any new end asked for.
   */
  suspended: Defaulted<boolean>;
  own_until: Defaulted<Timestamp | null>;
  end_moved_to: Defaulted<Timestamp | null>;
  move_outcome: Defaulted<"sent" | "pending" | "unknown" | "refused" | null>;
  approval_id: Defaulted<string | null>;
  /** Migration 2410 (stage 161): what leaving takes, a later start and a stop. */
  to_leave_terms: Defaulted<string | null>;
  to_stops_at: Defaulted<Timestamp | null>;
  /** Migration 2420 (stage 162): the pausing rules changed to, and what a pause was asked for with. */
  to_pause_terms: Defaulted<string | null>;
  pause_fee: Defaulted<string | null>;
  pause_counts: Defaulted<boolean>;
  pause_special: Defaulted<string | null>;
  special_from: Defaulted<Timestamp | null>;
  counts_until: Defaulted<Timestamp | null>;
  pause_no_end: Defaulted<boolean>;
  pause_let_past: Defaulted<string | null>;
  contract_was: Defaulted<Timestamp | null>;
  contract_to: Defaulted<Timestamp | null>;
  release_at: Defaulted<Timestamp | null>;
  move_keep: Defaulted<string | null>;
  over_at: Defaulted<Timestamp | null>;
}

/** Migration 2410 (stage 161, ADR 2211): somebody leaving a subscription, from the day they said so. */
export interface CoreSubscriptionLeavingTable {
  id: string;
  subscription_id: string;
  person_id: Defaulted<string | null>;
  state: "asked" | "leaving" | "left" | "kept" | "declined" | "withdrawn";
  how: "notice" | "contract" | "date" | "stops";
  asked_at: Timestamp;
  asked_by: string;
  why: Defaulted<string | null>;
  free_reason: Defaulted<string | null>;
  proof_file: Defaulted<string | null>;
  ends_at: Defaulted<Timestamp | null>;
  fee: Defaulted<number>;
  fee_charge_id: Defaulted<string | null>;
  decided_by: Defaulted<string | null>;
  decided_at: Defaulted<Timestamp | null>;
  answer: Defaulted<string | null>;
  call_outcome: Defaulted<"sent" | "pending" | "unknown" | "refused" | null>;
  call_error: Defaulted<string | null>;
  called_at: Defaulted<Timestamp | null>;
  closed_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/** Migration 2420 (stage 162, ADR 2224): somebody asking staff for a pause. */
export interface CoreSubscriptionPauseAskTable {
  id: string;
  subscription_id: string;
  person_id: Defaulted<string | null>;
  state: "asked" | "agreed" | "declined" | "withdrawn";
  asked_at: Timestamp;
  asked_by: string;
  special_id: Defaulted<string | null>;
  special_title: Defaulted<string | null>;
  why: Defaulted<string | null>;
  proof_file: Defaulted<string | null>;
  from_day: Defaulted<string | null>;
  until_day: Defaulted<string | null>;
  change_id: Defaulted<string | null>;
  decided_by: Defaulted<string | null>;
  decided_at: Defaulted<Timestamp | null>;
  answer: Defaulted<string | null>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/** Migration 2410 (stage 161): the host's emails about a subscription's terms. */
export interface CoreSubscriptionMailTable {
  id: string;
  subscription_id: string;
  person_id: Defaulted<string | null>;
  what: "joined" | "contract_ends" | "leaving" | "declined" | "pause_agreed" | "pause_declined";
  about: string;
  to_address: string;
  state: "queued" | "sending" | "sent" | "waiting" | "failed" | "cancelled";
  send_key: string;
  attempts: Defaulted<number>;
  next_at: Defaulted<Timestamp | null>;
  claimed_at: Defaulted<Timestamp | null>;
  sent_at: Defaulted<Timestamp | null>;
  pending_action_id: Defaulted<string | null>;
  error: Defaulted<string | null>;
  created_at: Timestamp;
}

/**
 * Migration 0856 (stage 44 step 7, ADR 0647): a cooling off asked for, one per subscription. Its
 * refunds are owed (core_sellable_refund_due) in the batch of the provider's event that shows the
 * subscription ended.
 */
export interface CoreSubscriptionCoolOffTable {
  subscription_id: string;
  holder_person_id: string | null;
  asked_by: "payer" | "staff";
  asked_by_user: string | null;
  days: number;
  window_ends_at: Timestamp;
  state: "asked" | "ended" | "lapsed";
  call_outcome: "sent" | "pending" | "unknown" | "refused" | null;
  asked_at: Timestamp;
  deadline_at: Timestamp;
  last_asked_at: Timestamp;
  ask_count: Defaulted<number>;
  ended_at: Timestamp | null;
  finished: Defaulted<number>;
  /** Staff asked to finish a lapsed one, and what came of ending it at the provider. */
  finish_state: Defaulted<"asked" | "sent" | "pending" | "unknown" | "stuck" | null>;
  finish_asked_at: Defaulted<Timestamp | null>;
  owed_from: Defaulted<Timestamp | null>;
  owed_to: Defaulted<Timestamp | null>;
  lapsed_because: Defaulted<"deadline" | "action" | "end_time" | "used" | null>;
  told_at: Defaulted<Timestamp | null>;
  release_left: Defaulted<number>;
  released_count: Defaulted<number>;
  release_stopped: Defaulted<number>;
  release_failures: Defaulted<number>;
  mail_state: Defaulted<"due" | "sending" | "sent" | "pending" | "failed" | null>;
  mail_claimed_at: Defaulted<Timestamp | null>;
  mail_tries: Defaulted<number>;
  updated_at: Timestamp;
}

/**
 * Migration 0856 (ADR 0647): every cancel of a cooling off that waited for a person at the
 * gatekeeper, kept for good; `ask` is the ask it was made by.
 */
export interface CoreSubscriptionCoolOffActionTable {
  subscription_id: string;
  action_id: string;
  ask: number;
  created_at: Timestamp;
}

/**
 * Migration 0581 (stage 32b, ADR 0512): a Person's one purchase of something sold once per Person
 * (an intro offer), held from the order's start, used when it is paid, released when it expires.
 */
export interface CoreSellableOnceTable {
  id: string;
  person_id: string;
  object_type: string;
  record_id: string;
  /** Null when given by hand (ADR 0513). */
  order_id: string | null;
  state: "held" | "used" | "released";
  source: Defaulted<"order" | "by_hand">;
  given_by: Defaulted<string | null>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/**
 * Migration 0532 (stage 32a, ADRs 0491 and 0492): a continuation offer. An address, its Person,
 * a plan and the date the person has paid up to elsewhere; taken once, by the person signed in as
 * the address, through a provider page it holds while that page can be completed.
 */
export interface CoreSubscriptionOfferTable {
  id: string;
  plan_object: string;
  plan_id: string;
  email: string;
  person_id: string | null;
  free_until: Timestamp;
  reference: Defaulted<string | null>;
  imported_by: string;
  created_at: Timestamp;
  updated_at: Timestamp;
  checkout_id: Defaulted<string | null>;
  checkout_ref: Defaulted<string | null>;
  checkout_url: Defaulted<string | null>;
  held_until: Defaulted<Timestamp | null>;
  subscription_id: Defaulted<string | null>;
  taken_at: Defaulted<Timestamp | null>;
  charged_from_start: Defaulted<number>;
  withdrawn_at: Defaulted<Timestamp | null>;
  withdrawn_by: Defaulted<string | null>;
  withdraw_reason: Defaulted<string | null>;
  reissued_as: Defaulted<string | null>;
  /** Bumped by exactly one on every change; a write from an older read fails (migration 0532). */
  version: Defaulted<number>;
}

export interface CrmOrderView {
  id: string;
  person_id: string | null;
  email: string | null;
  currency: string;
  total: number;
  paid: number;
  balance: number;
  refunded: number;
  state: OrderState;
  pay: "full" | "deposit";
  deposit: number | null;
  balance_due_at: Timestamp | null;
  expires_at: Timestamp | null;
  placed_as: "customer" | "public" | "staff";
  paid_at: Timestamp | null;
  cancelled_at: Timestamp | null;
  refunded_at: Timestamp | null;
  created_at: Timestamp;
  updated_at: Timestamp;
  tax_amount: number;
  tax_refunded: number;
  tax_country: string | null;
  /** Paid less refunded, less the tax still held. */
  net: number;
  /** Migration 0950: the sum of the order's adjustments (ADR 0690). */
  discount: number;
  /** Migration 1031 (ADR 0731): the invoice that started it. */
  invoice_id: string | null;
  /** Migration 1031 (ADR 0735): what credit notes took off what was owed. */
  credited: number;
  for_person_id: string | null;
}

export interface CrmOrderLineView {
  id: string;
  order_id: string;
  person_id: string | null;
  position: number;
  object_type: string;
  record_id: string;
  title: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  created_at: Timestamp;
  tax_amount: number;
  tax_code: string | null;
  /** Migration 0950: the line's share of the adjustments, and its total after them. */
  line_discount: number;
  line_net: number;
}

/** Migration 0950: an order's adjustments, for reports (ADR 0690). */
export interface CrmOrderAdjustmentView {
  id: string;
  order_id: string;
  person_id: string | null;
  line_id: string | null;
  kind: "code" | "automatic" | "staff" | "referral" | "prepaid";
  source_object: string | null;
  source_id: string | null;
  given_by: string | null;
  reason: string | null;
  percent: number | null;
  amount: number;
  approval: string | null;
  created_at: Timestamp;
  removed_at: Timestamp | null;
  removed_by: string | null;
  order_state: OrderState;
  currency: string;
}

/** Migration 2500: the kinds of proof a business takes (stage 170, ADR 2301). */
export interface RecProofKindView {
  id: string;
  name: string;
  ask: string | null;
  lasts: "months" | "until";
  months: number | null;
  until_month: number | null;
  until_day: number | null;
  state: "open" | "closed";
  created_at: Timestamp;
  created_by: string | null;
  updated_at: Timestamp;
  updated_by: string | null;
}

/** Migration 0953: discount uses, for reports. */
export interface CrmDiscountUseView {
  id: string;
  discount_object: string;
  discount_id: string;
  code_object: string | null;
  code_id: string | null;
  kind: "code" | "automatic";
  person_id: string | null;
  order_id: string | null;
  state: "held" | "used" | "released";
  amount: number;
  created_at: Timestamp;
  updated_at: Timestamp;
  order_state: OrderState | null;
  currency: string;
  order_total: number | null;
  /** Stage 170: a membership's use has its subscription instead of an order. */
  subscription_id: string | null;
  gift: string | null;
  gift_given_at: Timestamp | null;
}

/** Migration 0952: an order's payments by method, for reports. */
export interface CrmOrderPaymentView {
  id: string;
  provider: string;
  event_id: string;
  order_id: string;
  person_id: string | null;
  method: PaymentMethod;
  recorded_kind: RecordedKind | null;
  recorded_by: string | null;
  received_on: string | null;
  reference: string | null;
  voucher_id: string | null;
  stored_value_id: string | null;
  reverses: string | null;
  reason: string | null;
  amount: number;
  currency: string;
  outcome: "applied" | "mismatch" | "late";
  resolved: "honoured" | "refunded" | null;
  tax_amount: number | null;
  received_at: Timestamp;
  order_state: OrderState;
}

/** Migration 2350 (ADR 2154): stored value for reports. Names nobody and shows no code. */
export interface CrmStoredValueView {
  id: string;
  kind: "credit" | "gift_card";
  person_id: string | null;
  currency: string;
  balance: number;
  order_id: string | null;
  card_amount: number | null;
  card_state: "unpaid" | "live" | "void" | null;
  send_on: string | null;
  sent_at: Timestamp | null;
  created_at: Timestamp;
}

/** Migration 2350: what happened to stored value, for reports. */
export interface CrmStoredValueEntryView {
  id: string;
  stored_value_id: string;
  stored_value_kind: "credit" | "gift_card";
  person_id: string | null;
  currency: string;
  kind: CoreStoredValueEntryTable["kind"];
  rule: CoreStoredValueEntryTable["rule"];
  amount: number;
  order_id: string | null;
  payment_id: string | null;
  refund_id: string | null;
  expires_at: Timestamp | null;
  created_at: Timestamp;
}

/** Migration 0952: an order's refunds by method, for reports. */
export interface CrmOrderRefundView {
  id: string;
  order_id: string;
  person_id: string | null;
  provider: string;
  payment_ref: string | null;
  method: PaymentMethod;
  recorded_kind: RecordedKind | null;
  reference: string | null;
  reason: string | null;
  amount: number;
  currency: string;
  status: "requested" | "confirmed";
  requested_by: string | null;
  requested_at: Timestamp | null;
  confirmed_at: Timestamp | null;
  tax_amount: number | null;
  created_at: Timestamp;
  order_state: OrderState;
}

export interface CrmStageHistoryView {
  id: string;
  object_type: string;
  record_id: string;
  stage_id: string;
  group_id: string | null;
  stage_type: "open" | "won" | "lost";
  entered_at: Timestamp;
  left_at: Timestamp | null;
  is_current: number;
  days_in_stage: number;
  entered_by: string | null;
}

/** `rec_state_history` (migration 0420): the history of state-driven objects. */
export interface RecStateHistoryView {
  id: string;
  object_type: string;
  record_id: string;
  state: string;
  is_final: number;
  entered_at: Timestamp;
  left_at: Timestamp | null;
  is_current: number;
  days_in_state: number;
  entered_by: string | null;
  entered_as: "staff" | "customer" | "host";
}

/** Stage 8 (migration 0160): installer choices, JSON under key 'deployment' (no secrets). */
export interface CoreInstallTable {
  key: string;
  value: JsonText;
  updated_at: Timestamp;
}

/** Stage 8 (migration 0160): every update and rollback, with its Time Travel bookmark. */
export interface CoreUpdateRunsTable {
  id: string;
  kind: "update" | "rollback";
  from_version: string | null;
  to_version: string;
  status: "running" | "succeeded" | "rolled_back" | "failed";
  step: string | null;
  bookmark: string | null;
  bundle_digest: string | null;
  preflight: JsonText | null;
  error: string | null;
  started_by: string | null;
  surface: "ui" | "cli";
  started_at: Timestamp;
  finished_at: Timestamp | null;
}

/** Stage 8 (migration 0160): public GitHub Releases per channel, cached. */
export interface CoreReleaseCacheTable {
  channel: "stable" | "beta";
  releases: JsonText;
  fetched_at: Timestamp;
}

/** Stage 8 (migration 0161): the first-run setup wizard, one row. */
export interface CoreSetupTable {
  id: number;
  status: "pending" | "in_progress" | "completed" | "skipped";
  step: string;
  data: JsonText;
  updated_at: Timestamp;
  updated_by: string | null;
  completed_at: Timestamp | null;
}

/** Stage 8 (migration 0161): records "Install sample data" created. */
/** A demo dataset's load (migration 1670): its anchor day, seed and how far it has got. */
export interface CoreDemoJobTable {
  dataset: string;
  anchor: string;
  timezone: string;
  currency: string;
  seed: number;
  cursor: number;
  total: number;
  started_by: string;
  started_at: Timestamp;
  finished_at: Timestamp | null;
  error: string | null;
}

/** A record a demo load made, by the step that made it (migration 1670). */
export interface CoreDemoRecordsTable {
  dataset: string;
  step_key: string;
  object_type: string;
  record_id: string;
  position: number;
  created_at: Timestamp;
}

/** One entry of a product's setup as run on this client, or a product's start (migration 1870). */
export interface CoreProductSetupTable {
  product: string;
  key: string;
  kind: "start" | "record" | "settings" | "call" | "starter";
  made: JsonText | null;
  entry_hash: string | null;
  shipped_hash: string | null;
  values_hash: string | null;
  state: "new" | "running" | "applied" | "skipped" | "kept" | "failed";
  reason: string | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface CoreSampleRecordsTable {
  object_type: string;
  record_id: string;
  created_at: Timestamp;
}

/** The builder's one draft (migration 1730, stage 87, ADR 1090). */
export interface CoreBuildDraftTable {
  id: string;
  started_at: Timestamp;
  started_by: string;
  copy_state: Generated<string>;
  copy_filled_at: Timestamp | null;
  copy_bookmark: string | null;
  checks: string | null;
  publish_lock: string | null;
  publish_locked_at: Timestamp | null;
  going_back_to: number | null;
  /** Migration 1737: each recorded id's id on the preview copy (JSON). */
  copy_ids: Generated<string>;
  /** Migration 1737: the sample rows made on the copy, replayed on every new one (JSON). */
  samples: Generated<string>;
}

export type BuildChangeKind = "start" | "operation" | "extension" | "product" | "screen";
export type BuildChangeState = "draft" | "published" | "undone" | "failed";

/** One change in the draft, or published in a version (migration 1730). */
export interface CoreBuildChangeTable {
  id: string;
  draft_id: string | null;
  seq: number;
  kind: BuildChangeKind;
  operation: string | null;
  extension_id: string | null;
  extension_commit: string | null;
  product_version: number | null;
  input: Generated<string>;
  result: string | null;
  words: string;
  label: string;
  asked_by: string;
  made_at: Timestamp;
  depends_on: Generated<string>;
  state: Generated<BuildChangeState>;
  error: string | null;
  version_id: number | null;
  reverse: string | null;
}

/** A published version of the business's setup (migration 1730). */
export interface CoreBuildVersionTable {
  number: number;
  published_by: string;
  published_at: Timestamp;
  changes: number;
  product: Generated<string>;
  went_back_to: number | null;
}

/**
 * A gatekeeper call refused in a draft scope (migration 1735, stage 87 step 2): written only in the
 * preview copy's own database, never on live.
 */
export interface CoreBuildWouldSendTable {
  id: string;
  at: Timestamp;
  target: string;
  method: string;
  words: string;
}

/** Why the gate routed a pending action to review (migration 0205, ADR 0204). */
export type ReviewSource = "policy" | "floor" | "always" | "dependency";

/** The written policy, one row per version (migration 0205, ADR 0204). */
export interface CoreWrittenPolicyTable {
  version: number;
  text: string;
  hash: string;
  created_at: Timestamp;
  created_by: string;
}

export type AdjudicationMode = "shadow" | "active";
export type AdjudicationVerdict = "approve" | "deny" | "escalate";
export type AdjudicationOutcome = "recorded" | "approved" | "apply_failed" | "escalated";

/** One policy adjudicator verdict per pending action (migration 0205, ADR 0204). */
export interface CoreAdjudicationTable {
  id: string;
  action_id: string;
  judged_at: Timestamp;
  mode: AdjudicationMode;
  verdict: AdjudicationVerdict;
  confidence: number;
  reason: string;
  outcome: AdjudicationOutcome;
  acted: Defaulted<number>;
  note: Defaulted<string | null>;
  provider: Defaulted<string | null>;
  model: Defaulted<string | null>;
  policy_version: Defaulted<number | null>;
  policy_hash: Defaulted<string | null>;
  threshold: number;
  error: Defaulted<JsonText | null>;
  audit_id: string;
  /** Migration 0251 (ADR 0233): the Jev reviewer's raw answer; NULL for the LLM reviewer. */
  judgement: Defaulted<JsonText | null>;
}

/** Cached `summarise` output (migration 0150, ADR 0153). */
export interface CoreAiSummaryTable {
  kind: "record" | "meeting" | "activity" | "changeset";
  subject_type: string;
  subject_id: string;
  input_hash: string;
  text: string;
  model: string;
  /** JSON array of the record ids the input was built from. */
  sources: string;
  created_at: string;
  created_by: string | null;
  /** Migration 0255 (ADR 0237): the judge's check of the summary (summary.statements), JSON. */
  checks: Defaulted<string | null>;
}

/** One embedded record: the hash of the embedded text (migration 0150, ADR 0154). */
export interface CoreEmbeddingTable {
  object_type: string;
  record_id: string;
  vector_id: string;
  text_hash: string;
  model: string;
  embedded_at: string;
}

/** Records whose embedding may be stale, drained in batches (migration 0150, ADR 0154). */
export interface CoreEmbeddingQueueTable {
  object_type: string;
  record_id: string;
  queued_at: string;
  attempts: Generated<number>;
}

/** Migration 0220 (ADR 0211): plan entitlements, written only by the hosted control plane. */
export interface CoreEntitlementsTable {
  key: string;
  value: string;
  updated_at: string;
}

export type SupportGrantStatus = "requested" | "approved" | "denied" | "revoked";

/** Migration 0221 (ADR 0212): a customer-approved, time-limited support grant. */
export interface CoreSupportGrantsTable {
  id: string;
  staff_email: string;
  reason: string;
  role: UserRole;
  requested_minutes: number;
  status: SupportGrantStatus;
  requested_at: string;
  decided_at: string | null;
  decided_by: string | null;
  expires_at: string | null;
  user_id: string | null;
}

/**
 * Migration 0260 (ADR 0213 amendment): model usage counted per day, role and provider, and per
 * model since migration 1761 (its price comes from the catalogue). `billed` is 1 for Amazon
 * Bedrock (the fleet pays), 0 for a provider keyed by the operator.
 */
/** Voice settings per person (ADR 0349). */
export interface CoreVoicePrefsTable {
  user_id: string;
  voice_id: string;
  speed: number;
  default_mode: string;
  read_out: string;
  created_at: string;
  updated_at: string;
}

/** A device someone has used voice on; `mode` is set once it differs from their default. */
export interface CoreVoiceDeviceTable {
  user_id: string;
  device_id: string;
  label: string;
  mode: string | null;
  last_seen_at: string;
}

/** Speech usage per day, person, role and provider (ADR 0349's amendment). */
export interface CoreVoiceUsageTable {
  day: string;
  user_id: string;
  role: string;
  provider: string;
  requests: number;
  audio_seconds: number;
  characters: number;
}

export interface CoreAiUsageTable {
  day: string;
  role: string;
  provider: string;
  billed: number;
  requests: number;
  tokens_in: number;
  tokens_out: number;
  /** Migration 1761 (stage 71): the model that answered; '' on rows from before. */
  model: string;
}

/** Migration 0358 (ADR 0341): one row per assistant model response, for review. Kept 180 days. */
export interface CoreAiCacheObservationTable {
  id: Generated<number>;
  at: string;
  provider: string;
  model: string;
  role: string;
  gap_seconds: number;
  prefix_unchanged: number;
  cached_tokens: number;
  prompt_tokens: number;
  prefix_tokens: number | null;
}

/** Migration 0359 (ADR 0341): one row per compaction planner run, actual cost filled in later. */
export interface CoreAiCompactionDecisionTable {
  id: string;
  at: string;
  provider: string;
  model: string;
  role: string;
  decision: "compact" | "continue";
  rule: string;
  /** JSON: the planner's input, verbatim. */
  input: string;
  /** JSON: the planner's result. */
  result: string;
  actual_turns: number | null;
  actual_cost: number | null;
  actual_at: string | null;
}

/** Migration 0360 (ADR 0341): the learned cache lifetime per provider and model. */
export interface CoreAiCacheEstimateTable {
  provider: string;
  model: string;
  /** JSON: the learner's state. */
  state: string;
  learned_seconds: number | null;
  published_seconds: number | null;
  confidence: number | null;
  sample_size: number;
  version: number;
  updated_at: string;
}

/** Migration 0360: each change of a learned estimate. */
export interface CoreAiCacheEstimateHistoryTable {
  id: Generated<number>;
  provider: string;
  model: string;
  at: string;
  from_seconds: number | null;
  to_seconds: number | null;
  reason: "rise" | "fall";
  sample_size: number;
}

/**
 * Migration 0252 (ADR 0234): judge calls and input tokens per day and placement, counted by a
 * statement in the batch a placement already writes.
 */
export interface CoreJudgeUsageTable {
  day: string;
  placement: string;
  calls: number;
  input_tokens: number;
}

/** A published version of a record's content (migration 0470, ADR 0446). */
export interface CorePublishVersionTable {
  object_type: string;
  record_id: string;
  version: number;
  /** JSON: the content fields' values when it was published. */
  content: string;
  bytes: number;
  /** 1 for the version readers are given; at most one per record. */
  current: number;
  published_at: Timestamp;
  /** The person who published it: for an approved request (ADR 0480), the approver. */
  published_by: string | null;
  note: string | null;
  /** Migration 0520: for an approved request, the staff user the AI actor acted for. */
  requested_by: string | null;
  /** Migration 0520: for an approved request, the actor that asked (`mcp`, `assistant`, ...). */
  requested_via: string | null;
  /**
   * Migration 0971 (ADR 0702): on an acknowledged object, 1 when this version asks everyone who
   * must read it to confirm again, 0 for a small fix; NULL on other objects.
   */
  read_again: ColumnType<number | null, number | null | undefined, never>;
}

/** `core_publish_schedule` (migration 0460): a publish a person scheduled (ADR 0441). */
export interface CorePublishScheduleTable {
  object_type: string;
  record_id: string;
  publish_at: Timestamp;
  /** JSON: the content fields' values when it was scheduled. */
  content: string;
  bytes: number;
  note: string | null;
  /** The person who scheduled it: for an approved request (ADR 0480), the approver. */
  scheduled_by: string;
  scheduled_at: Timestamp;
  /** Migration 0520: for an approved request, the staff user the AI actor acted for. */
  requested_by: string | null;
  /** Migration 0520: for an approved request, the actor that asked. */
  requested_via: string | null;
  /** Migration 0971 (ADR 0702): the version's read-again choice, carried to it on publish. */
  read_again: ColumnType<number | null, number | null | undefined, number | null>;
}

/**
 * `core_published_text` (migration 0970, ADR 0700): one section of a record's current published
 * version, as `content.search` finds it. Written only by content/published-text.ts.
 */
export interface CorePublishedTextTable {
  id: Generated<number>;
  object_type: string;
  record_id: string;
  version: number;
  field: string;
  section: number;
  anchor: string | null;
  heading: string;
  body: string;
}

/**
 * `core_publish_ack` (migration 0971, ADR 0702): a staff account confirmed it read and understood
 * one published version. Insert only; a trigger refuses any change.
 */
export interface CorePublishAckTable {
  object_type: string;
  record_id: string;
  version: number;
  account_id: string;
  confirmed_at: string;
  how: ColumnType<"self", "self" | undefined, never>;
}

/** `core_slug_redirect` (migration 0460): an old slug of a published record (ADR 0442). */
export interface CoreSlugRedirectTable {
  object_type: string;
  slug: string;
  record_id: string;
  created_at: Timestamp;
}

/** `core_preview_link` (migration 0460): a link to one record's working copy (ADR 0443). */
export interface CorePreviewLinkTable {
  /** SHA-256 of the token, hex. The token itself is never stored. */
  token_hash: string;
  object_type: string;
  record_id: string;
  expires_at: Timestamp;
  created_by: string;
  created_at: Timestamp;
}

/** `core_content_generation` (migration 0460): bumped by every change the public reads (ADR 0442). */
export interface CoreContentGenerationTable {
  object_type: string;
  generation: Generated<number>;
  epoch: string;
  changed_at: Timestamp;
}

/**
 * `core_media` (migration 0461, rebuilt by 0510): one item of the media library. A picture or a
 * file is an original in R2 (`key`); a video is held in Cloudflare Stream (`stream_uid`, its
 * `state`), with nothing in R2 (stage 42, ADR 0475).
 */
export interface CoreMediaTable {
  id: string;
  kind: Generated<"image" | "video" | "file">;
  key: string | null;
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
  /** A video: Stream's id for it. */
  stream_uid: Generated<string | null>;
  /** A video: uploading, processing, ready or failed. */
  state: Generated<"uploading" | "processing" | "ready" | "failed" | null>;
  /** A failed video: Stream's reason code. */
  state_reason: Generated<string | null>;
  /** A video: its length in seconds, once Stream knows it. */
  duration: Generated<number | null>;
  width: number | null;
  height: number | null;
  alt: string | null;
  created_at: Timestamp;
  created_by: string | null;
  updated_at: Timestamp;
  updated_by: string | null;
  deleted_at: Timestamp | null;
  deleted_by: string | null;
  /** SHA-256 of the file, hex (migration 0501): an upload of the same file returns this item. */
  sha256: string | null;
}

/** `core_media_caption` (migration 0510): a video's caption track in one language. */
export interface CoreMediaCaptionTable {
  media_id: string;
  language: string;
  label: string;
  generated: Generated<number>;
  state: "processing" | "ready" | "failed";
  created_at: Timestamp;
  created_by: string | null;
}

/** `rec_media` (migration 0461): the live media items. */
export type RecMediaView = Omit<CoreMediaTable, "deleted_at" | "deleted_by" | "sha256">;

/**
 * `core_location` (migration 1390, ADR 0910): one place the business works from, inside the one
 * organisation. The main location (`main = 1`) is made by the migration; nothing deletes one.
 */
export interface CoreLocationTable {
  id: string;
  name: string;
  short_name: string | null;
  address: string | null;
  timezone: string;
  public: Generated<number>;
  /** Minor units; null: not set. */
  drop_in_price: number | null;
  state: Generated<"open" | "closed">;
  notes: string | null;
  main: Generated<number>;
  created_at: Timestamp;
  created_by: string | null;
  updated_at: Timestamp;
  updated_by: string | null;
  /** Migration 2480 (ADR 2286): the location's own page. */
  phone: Defaulted<string | null>;
  map_url: Defaulted<string | null>;
  photo: Defaulted<string | null>;
  getting_there: Defaulted<string | null>;
  /** A JSON list of what it has: step_free, lift, showers… */
  has: Generated<string>;
}

/**
 * `core_location_value` (migration 2480, ADR 2280): a setting's or a record field's value at one
 * location. `owner` is the extension's id for a setting (`record_id` empty), or the object.
 */
export interface CoreLocationValueTable {
  location_id: string;
  owner: string;
  record_id: Generated<string>;
  field: string;
  value: string;
  set_at: Timestamp;
  set_by: string | null;
}

/** `core_person_location` (migration 2480, ADR 2282): the location a Person calls home. */
export interface CorePersonLocationTable {
  person_id: string;
  location_id: string;
  moved_at: Timestamp | null;
  set_at: Timestamp;
  set_by: string | null;
}

/** How a special day's hours stand (migration 2250, ADR 2050). */
export type DayAs = "usual" | "hours" | "closed";

/**
 * `core_location_hours` (migration 2250, ADR 2050): when a location is open and when someone is
 * on, each a JSON list of `{days, from, to}` or null (not set).
 */
export interface CoreLocationHoursTable {
  location_id: string;
  open: string | null;
  staffed: string | null;
  region: string | null;
  updated_at: Timestamp;
  updated_by: string | null;
}

/** `core_special_day` (migration 2250, ADR 2050): one date that differs at a location. */
export interface CoreSpecialDayTable {
  id: string;
  location_id: string;
  day: string;
  name: string;
  open_as: DayAs;
  open_hours: string | null;
  staffed_as: DayAs;
  staffed_hours: string | null;
  things: Generated<string>;
  closures: Generated<string>;
  updated_at: Timestamp;
  updated_by: string | null;
}

/** `core_own_hours` (migration 2250, ADR 2050): the weekly hours of a record that keeps its own. */
export interface CoreOwnHoursTable {
  object_type: string;
  record_id: string;
  hours: string;
  updated_at: Timestamp;
  updated_by: string | null;
}

/** `core_visit` (migration 2490, ADR 2290): one time a Person came in, and what let them in. */
export interface CoreVisitTable {
  id: string;
  person_id: string;
  location_id: string;
  at: string;
  how: "tablet" | "code" | "staff" | "door" | "class";
  by_user: string | null;
  device_id: string | null;
  object_type: string | null;
  record_id: string | null;
  passed: Defaulted<string>;
  reason: string | null;
  created_at: string;
}

/** `core_door` (migration 2490, ADRs 2291 and 2292): how people get in at one location. */
export interface CoreDoorTable {
  location_id: string;
  way: Defaulted<"staff" | "code">;
  code_enc: string | null;
  code_set_at: string | null;
  code_set_by: string | null;
  remind_weeks: number | null;
  opens_before: Defaulted<number>;
  alone_age: Defaulted<number | null>;
  owing_days: Defaulted<number | null>;
  help_phone: string | null;
  defibrillator: string | null;
  first_aid: string | null;
  /** Doors that open by themselves (migration 2700, ADR 2500); an older release goes on with `way`. */
  linked: Defaulted<number>;
  by_app: Defaulted<number>;
  by_card: Defaulted<number>;
  by_code: Defaulted<number>;
  first_key_price: Defaulted<number>;
  next_key_price: Defaulted<number>;
  updated_at: string;
  updated_by: string | null;
}

/** `core_linked_door` (migration 2700, ADR 2500): one door of the lock company's. */
export interface CoreLinkedDoorTable {
  id: string;
  connection_id: string;
  provider_door: string;
  name: string;
  location_id: string;
  room_object: string | null;
  room_id: string | null;
  who: Defaulted<"anyone" | "plans" | "booked" | "people">;
  live: Defaulted<number>;
  exit_by: string | null;
  exit_at: string | null;
  lat: number | null;
  lng: number | null;
  near_metres: Defaulted<number>;
  tablet: Defaulted<number>;
  unreached_since: string | null;
  told_at: string | null;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
}

/** `core_linked_door_who` (migration 2700, ADR 2501): the plans, or the people, a door is for. */
export interface CoreLinkedDoorWhoTable {
  door_id: string;
  object_type: string;
  record_id: string;
}

/** `core_door_key` (migration 2700, ADR 2502): a card, a fob or a code of a Person's own. */
export interface CoreDoorKeyTable {
  id: string;
  person_id: string;
  kind: "card" | "code";
  label: string | null;
  value_hmac: string;
  value_enc: string | null;
  given_by: string | null;
  given_at: string;
  charge_id: string | null;
  missing_at: Defaulted<string | null>;
  stopped_at: string | null;
  stopped_by: string | null;
  stopped_why: "lost" | "returned" | "replaced" | "stopped" | null;
}

/** `core_door_entry` (migration 2700, ADR 2501): what the doors were last told of a Person. */
export interface CoreDoorEntryTable {
  person_id: string;
  due_at: string;
  first: Defaulted<number>;
  rev: Defaulted<number>;
  told: string | null;
  told_at: string | null;
  failed_at: string | null;
}

/** `core_linked_door_event` (migration 2700, ADR 2504): what a door said happened, for 90 days. */
export interface CoreLinkedDoorEventTable {
  id: string;
  door_id: string;
  provider_event: string | null;
  what: "opened" | "refused";
  person_id: string | null;
  key_id: string | null;
  how: "app" | "card" | "code" | "tablet" | "staff" | "unknown";
  by_user: string | null;
  reason: string | null;
  people: number | null;
  at: string;
  looked_at: string | null;
  looked_by: string | null;
}

/** `core_door_link` (migration 2700, ADR 2501): how far one lock company has been read and told. */
export interface CoreDoorLinkTable {
  connection_id: string;
  mark: string | null;
  events_after: string | null;
  setting: string | null;
  looked_at: string | null;
  busy_until: string | null;
}

/** `core_door_plan` (migration 2490, ADR 2291): when one plan or pass gets in at one location. */
export interface CoreDoorPlanTable {
  location_id: string;
  object_type: string;
  record_id: string;
  gets_in: "open" | "staffed" | "hours" | "bookings" | "never";
  hours: string | null;
  alone: Defaulted<number>;
  updated_at: string;
  updated_by: string | null;
}

/** `core_door_event` (migration 2490, ADR 2292): what happened at the door, for 90 days. */
export interface CoreDoorEventTable {
  id: string;
  location_id: string;
  person_id: string;
  device_id: string | null;
  what: "shown" | "stopped";
  reason: string | null;
  at: string;
  last_at: string;
}

/** `rec_location` (migration 1390): every location, with `listed` for the public (ADR 0916). */
export type RecLocationView = CoreLocationTable & { listed: "yes" | "no" };

/** `rec_person_location` (migration 2480): every Person's home location, for reports. */
export interface RecPersonLocationView {
  person_id: string;
  location: string;
}

/** `core_import_key` (migration 0501): what an import made, and the values it last wrote. */
export interface CoreImportKeyTable {
  object_type: string;
  import_key: string;
  record_id: string;
  /** JSON: field name → the value the import wrote. */
  written: string;
  imported_at: Timestamp;
  imported_by: string;
}

/** Migration 1330 (stage 61): accounting sync's one settings row (id 1). */
export interface CoreAccountingSettingsTable {
  id: number;
  connection_id: Defaulted<string | null>;
  resource: Defaulted<string | null>;
  start_date: Defaulted<string | null>;
  approved_days: Defaulted<number>;
  approve_until: Defaulted<number>;
  settle_days: Defaulted<number>;
  enabled: Defaulted<number>;
  automatic_told_at: Defaulted<Timestamp | null>;
  updated_by: string;
  updated_at: Timestamp;
  /** The last day the runner's daily pass built (migration 1332), in the organisation's zone. */
  daily_date: Defaulted<string | null>;
  /** What blocks every send now, so the admins are told once: the connection, or the currency. */
  blocked: Defaulted<"connection" | "currency" | "lock" | null>;
  blocked_at: Defaulted<Timestamp | null>;
  /** When the runner last read the open invoices' payments in the books (migration 1960). */
  readback_at: Defaulted<Timestamp | null>;
}

export type AccountingMapKind =
  | "category"
  | "tax"
  | "fees"
  | "clearing"
  | "bank"
  | "method"
  | "rounding"
  | "refunds"
  | "invoice_default";

/** Migration 1330: which books account or tax rate each kind of host money goes to. */
export interface CoreAccountingMapTable {
  connection_id: string;
  kind: AccountingMapKind;
  /** A category key, tax code or recorded-payment kind; empty for the single kinds. */
  host_key: Defaulted<string>;
  books_ref: string;
  books_name: string;
  set_by: string;
  set_at: Timestamp;
}

/** Migration 1330: a host object to the books' record it is, unique both ways per connection. */
export interface CoreAccountingLinkTable {
  connection_id: string;
  object: "person" | "organisation" | "invoice" | "credit_note" | "payment" | "payout" | "summary";
  object_id: string;
  books_kind: "contact" | "document" | "payment" | "entry";
  books_ref: string;
  created_at: Timestamp;
}

export type AccountingPostState =
  | "awaiting_approval"
  | "queued"
  | "sending"
  | "sent"
  | "retrying"
  | "held"
  | "unknown"
  | "skipped";

/** Migration 1330: the outbox, one entry to send to the books with its fixed reference. */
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
  n: Defaulted<number>;
  reference: string;
  carries_date: string;
  belongs_date: string;
  amount: Defaulted<number>;
  /** JSON array: the lines as sent. */
  lines: Defaulted<JsonText>;
  /** JSON: what a contact or document carried about its person (an erase may clear it). */
  detail: Defaulted<JsonText | null>;
  depends_on: Defaulted<string | null>;
  state: AccountingPostState;
  attempts: Defaulted<number>;
  next_attempt_at: Defaulted<Timestamp | null>;
  error_code: Defaulted<string | null>;
  error_text: Defaulted<string | null>;
  books_ref: Defaulted<string | null>;
  sent_at: Defaulted<Timestamp | null>;
  approved_by: Defaulted<string | null>;
  approved_at: Defaulted<Timestamp | null>;
  skipped_by: Defaulted<string | null>;
  skipped_at: Defaulted<Timestamp | null>;
  skip_reason: Defaulted<string | null>;
  created_at: Timestamp;
  updated_at: Timestamp;
  /** JSON object: the call's other fields as built, the mapping's keys where refs go (1332). */
  body: Defaulted<JsonText>;
  /** JSON object: the exact call last sent, written as the entry is claimed (1332). */
  request: Defaulted<JsonText | null>;
  /** When the host knew the write was applied: never sent again, only looked up (1332). */
  applied_at: Defaulted<Timestamp | null>;
  /** Look-ups by reference that missed since it last became unknown (1332). */
  lookups: Defaulted<number>;
  /** How often its outcome was not known (1332). */
  unknowns: Defaulted<number>;
  /** The pending action it waits on in Approvals, when it went there instead (1332). */
  pending_action_id: Defaulted<string | null>;
}

/** Migration 1330: each money event to the entry it went in, unique by source. */
export interface CoreAccountingItemTable {
  source_kind: string;
  source_id: string;
  post_id: string;
  belongs_date: string;
  amount: number;
  created_at: Timestamp;
}

/** Migration 1960: a payment the books show that the host did not send, until a person decides. */
export interface CoreAccountingReadbackTable {
  id: string;
  connection_id: string;
  post_id: string;
  invoice_id: string;
  /** The payment's own ref in the books. */
  books_ref: string;
  paid_on: string;
  amount: number;
  state: Defaulted<"open" | "recorded" | "dismissed">;
  /** The payment a person recorded here for it. */
  payment_id: Defaulted<string | null>;
  /** Why it was dismissed. */
  reason: Defaulted<string | null>;
  decided_by: Defaulted<string | null>;
  decided_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
}

/** Migration 1330: a bill-to waiting for a person to choose its contact in the books. */
export interface CoreAccountingMatchTable {
  id: string;
  connection_id: string;
  reason: "unsure" | "merged";
  object: "person" | "organisation";
  object_id: string;
  post_id: Defaulted<string | null>;
  /** JSON array, at most 10: ref, name, email, tax number, archived. */
  candidates: Defaulted<JsonText>;
  state: Defaulted<"open" | "linked" | "created" | "dismissed">;
  chosen_ref: Defaulted<string | null>;
  decided_by: Defaulted<string | null>;
  decided_at: Defaulted<Timestamp | null>;
  created_at: Timestamp;
}

/** `core_published_media` (migration 0461): media a record's current version references. */
export interface CorePublishedMediaTable {
  media_id: string;
  object_type: string;
  record_id: string;
  /** The field of the version that shows it (migration 0500). */
  field: string;
  /**
   * Who outside the org reads the part of the field it is in (migration 0510, ADR 0477): all
   * who read the field, only holders of access to the record, or no one (a private part).
   */
  reach: Generated<"all" | "holders" | "private">;
}

/** `rec_publish_version` (migrations 0470, 0520): every version, without its content. */
export interface RecPublishVersionView {
  object_type: string;
  record_id: string;
  version: number;
  current: number;
  bytes: number;
  published_at: string;
  published_by: string | null;
  note: string | null;
  requested_by: string | null;
  requested_via: string | null;
}

export interface CoreDatabase {
  core_ai_usage: CoreAiUsageTable;
  core_ai_cache_observation: CoreAiCacheObservationTable;
  core_ai_compaction_decision: CoreAiCompactionDecisionTable;
  core_ai_cache_estimate: CoreAiCacheEstimateTable;
  core_ai_cache_estimate_history: CoreAiCacheEstimateHistoryTable;
  core_voice_prefs: CoreVoicePrefsTable;
  core_voice_device: CoreVoiceDeviceTable;
  core_voice_usage: CoreVoiceUsageTable;
  core_judge_usage: CoreJudgeUsageTable;
  core_entitlements: CoreEntitlementsTable;
  core_support_grants: CoreSupportGrantsTable;
  core_install: CoreInstallTable;
  core_update_runs: CoreUpdateRunsTable;
  core_release_cache: CoreReleaseCacheTable;
  core_setup: CoreSetupTable;
  core_sample_records: CoreSampleRecordsTable;
  core_build_would_send: CoreBuildWouldSendTable;
  core_demo_job: CoreDemoJobTable;
  core_demo_records: CoreDemoRecordsTable;
  core_product_setup: CoreProductSetupTable;
  core_build_draft: CoreBuildDraftTable;
  core_build_change: CoreBuildChangeTable;
  core_build_version: CoreBuildVersionTable;
  core_ai_summary: CoreAiSummaryTable;
  core_written_policy: CoreWrittenPolicyTable;
  core_adjudication: CoreAdjudicationTable;
  core_embedding: CoreEmbeddingTable;
  core_embedding_queue: CoreEmbeddingQueueTable;
  core_meta: CoreMetaTable;
  core_migrations: CoreMigrationsTable;
  core_user: CoreUserTable;
  core_session: CoreSessionTable;
  core_account: CoreAccountTable;
  core_verification: CoreVerificationTable;
  core_settings: CoreSettingsTable;
  core_person: CorePersonTable;
  core_person_emails: CorePersonEmailsTable;
  core_person_phones: CorePersonPhonesTable;
  core_organisation: CoreOrganisationTable;
  core_duplicate_pair: CoreDuplicatePairTable;
  core_organisation_domains: CoreOrganisationDomainsTable;
  core_organisation_addresses: CoreOrganisationAddressesTable;
  core_affiliation: CoreAffiliationTable;
  core_tags: CoreTagsTable;
  core_record_tags: CoreRecordTagsTable;
  core_activity: CoreActivityTable;
  core_activity_links: CoreActivityLinksTable;
  core_task: CoreTaskTable;
  core_task_links: CoreTaskLinksTable;
  core_views: CoreViewsTable;
  core_dashboards: CoreDashboardsTable;
  core_user_home: CoreUserHomeTable;
  core_extension_settings: CoreExtensionSettingsTable;
  core_audit: CoreAuditTable;
  core_audit_changes: CoreAuditChangesTable;
  core_audit_redactions: CoreAuditRedactionsTable;
  core_change_set: CoreChangeSetTable;
  core_pending_action: CorePendingActionTable;
  core_pending_action_records: CorePendingActionRecordsTable;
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
  core_audit_read_counts: CoreAuditReadCountsTable;
  core_audit_purges: CoreAuditPurgesTable;
  core_storage_stats: CoreStorageStatsTable;
  core_integration_vendor: CoreIntegrationVendorTable;
  core_integration_connection: CoreIntegrationConnectionTable;
  core_outbound_kind: CoreOutboundKindTable;
  core_integration_event: CoreIntegrationEventTable;
  core_sync_item: CoreSyncItemTable;
  core_suggested_contact: CoreSuggestedContactTable;
  core_job_change_suggestion: CoreJobChangeSuggestionTable;
  core_person_signature: CorePersonSignatureTable;
  core_search_docs: CoreSearchDocsTable;
  core_search: CoreSearchTable;
  core_extensions: CoreExtensionsTable;
  core_extension_source: CoreExtensionSourceTable;
  core_extension_blob: CoreExtensionBlobTable;
  core_extension_version: CoreExtensionVersionTable;
  core_extension_working: CoreExtensionWorkingTable;
  core_extension_build: CoreExtensionBuildTable;
  core_extension_summary: CoreExtensionSummaryTable;
  core_extension_versions: CoreExtensionVersionsTable;
  core_extension_runs: CoreExtensionRunsTable;
  core_extension_kv: CoreExtensionKvTable;
  core_extension_proposals: CoreExtensionProposalsTable;
  core_extension_objects: CoreExtensionObjectsTable;
  core_extension_fields: CoreExtensionFieldsTable;
  core_transition_history: CoreTransitionHistoryTable;
  core_order: CoreOrderTable;
  core_order_line: CoreOrderLineTable;
  core_order_adjustment: CoreOrderAdjustmentTable;
  core_credit_note_refund: CoreCreditNoteRefundTable;
  core_discount_use: CoreDiscountUseTable;
  core_order_grant: CoreOrderGrantTable;
  core_order_person: CoreOrderPersonTable;
  core_pull_out: CorePullOutTable;
  core_order_payment: CoreOrderPaymentTable;
  core_order_checkout: CoreOrderCheckoutTable;
  core_stored_value: CoreStoredValueTable;
  core_stored_value_lot: CoreStoredValueLotTable;
  core_stored_value_entry: CoreStoredValueEntryTable;
  core_gift_card: CoreGiftCardTable;
  core_gift_card_code: CoreGiftCardCodeTable;
  core_order_delivery: CoreOrderDeliveryTable;
  core_payment_event: CorePaymentEventTable;
  core_subscription: CoreSubscriptionTable;
  core_owed_payment: CoreOwedPaymentTable;
  core_owing_mail: CoreOwingMailTable;
  core_notice: CoreNoticeTable;
  core_notice_person: CoreNoticePersonTable;
  core_notice_mail: CoreNoticeMailTable;
  core_price_rise: CorePriceRiseTable;
  core_rule_change: CoreRuleChangeTable;
  core_pending_charge: CorePendingChargeTable;
  core_subscription_checkout: CoreSubscriptionCheckoutTable;
  core_subscription_trial: CoreSubscriptionTrialTable;
  core_subscription_offer: CoreSubscriptionOfferTable;
  core_subscription_grant: CoreSubscriptionGrantTable;
  core_subscription_change: CoreSubscriptionChangeTable;
  core_subscription_leaving: CoreSubscriptionLeavingTable;
  core_subscription_pause_ask: CoreSubscriptionPauseAskTable;
  core_subscription_mail: CoreSubscriptionMailTable;
  core_subscription_cool_off: CoreSubscriptionCoolOffTable;
  core_subscription_cool_off_action: CoreSubscriptionCoolOffActionTable;
  core_sellable_once: CoreSellableOnceTable;
  core_order_refund: CoreOrderRefundTable;
  core_automations: CoreAutomationsTable;
  core_routine: CoreRoutineTable;
  core_automation_runs: CoreAutomationRunsTable;
  core_automation_run_records: CoreAutomationRunRecordsTable;
  core_automation_counters: CoreAutomationCountersTable;
  core_notifications: CoreNotificationsTable;
  core_automation_binding: CoreAutomationBindingTable;
  core_jobs: CoreJobsTable;
  core_schedule_firings: CoreScheduleFiringsTable;
  core_workflow_instances: CoreWorkflowInstancesTable;
  core_workflow_steps: CoreWorkflowStepsTable;
  core_workflow_events: CoreWorkflowEventsTable;
  core_connection_state: CoreConnectionStateTable;
  core_connection_secret: CoreConnectionSecretTable;
  core_record_link: CoreRecordLinkTable;
  core_connection_action: CoreConnectionActionTable;
  core_connection_event: CoreConnectionEventTable;
  core_address_lookup_day: CoreAddressLookupDayTable;
  core_notification_preference: CoreNotificationPreferenceTable;
  core_notification_delivery: CoreNotificationDeliveryTable;
  core_assistant_conversation: CoreAssistantConversationTable;
  core_assistant_conversation_refs: CoreAssistantConversationRefsTable;
  core_assistant_thread: CoreAssistantThreadTable;
  core_assistant_thread_refs: CoreAssistantThreadRefsTable;
  core_memory: CoreMemoryTable;
  core_memory_refs: CoreMemoryRefsTable;
  core_memory_settings: CoreMemorySettingsTable;
  core_agent_job: CoreAgentJobTable;
  core_agent_job_refs: CoreAgentJobRefsTable;
  core_erased_address: CoreErasedAddressTable;
  core_blob_deletion: CoreBlobDeletionTable;
  core_assignment_rule: CoreAssignmentRuleTable;
  core_assignment_state: CoreAssignmentStateTable;
  core_assignment_fallback: CoreAssignmentFallbackTable;
  core_field_options: CoreFieldOptionsTable;
  core_customer: CoreCustomerTable;
  core_customer_session: CoreCustomerSessionTable;
  core_customer_email_change: CoreCustomerEmailChangeTable;
  core_customer_verification: CoreCustomerVerificationTable;
  core_customer_invite: CoreCustomerInviteTable;
  core_practitioner: CorePractitionerTable;
  core_practitioner_session: CorePractitionerSessionTable;
  core_practitioner_verification: CorePractitionerVerificationTable;
  core_erase_request: CoreEraseRequestTable;
  core_idempotency_key: CoreIdempotencyKeyTable;
  core_idempotency_claim: CoreIdempotencyClaimTable;
  core_wrong_guess: CoreWrongGuessTable;
  core_screen_blob: CoreScreenBlobTable;
  core_screen_version: CoreScreenVersionTable;
  core_screen_version_file: CoreScreenVersionFileTable;
  core_screen_version_upload: CoreScreenVersionUploadTable;
  core_screen_version_hold: CoreScreenVersionHoldTable;
  core_screen_day: CoreScreenDayTable;
  core_device_session: CoreDeviceSessionTable;
  core_push_device: CorePushDeviceTable;
  core_user_invite: CoreUserInviteTable;
  core_native_handoff: CoreNativeHandoffTable;
  core_email_confirmation: CoreEmailConfirmationTable;
  core_native_sign_in_confirm: CoreNativeSignInConfirmTable;
  core_capacity: CoreCapacityTable;
  core_capacity_claim: CoreCapacityClaimTable;
  core_stock_movement: CoreStockMovementTable;
  core_stock_level: CoreStockLevelTable;
  core_stock_low: CoreStockLowTable;
  core_person_link: CorePersonLinkTable;
  core_person_birth_date: CorePersonBirthDateTable;
  core_person_carer: CorePersonCarerTable;
  core_note_kind: CoreNoteKindTable;
  core_note_share_seen: CoreNoteShareSeenTable;
  core_member_file: CoreMemberFileTable;
  core_member_file_day: CoreMemberFileDayTable;
  core_member_file_guard: CoreMemberFileGuardTable;
  core_member_file_turn: CoreMemberFileTurnTable;
  core_record_file: CoreRecordFileTable;
  core_record_file_guard: { rule: string; ok: number };
  core_party: CorePartyTable;
  core_agreement_document: CoreAgreementDocumentTable;
  core_agreement_version: CoreAgreementVersionTable;
  core_agreement_point: CoreAgreementPointTable;
  core_agreement_rev: CoreAgreementRevTable;
  core_agreement_acceptance: CoreAgreementAcceptanceTable;
  core_agreement_rule: CoreAgreementRuleTable;
  core_agreement_place: CoreAgreementPlaceTable;
  core_agreement_witness: CoreAgreementWitnessTable;
  core_agreement_link: CoreAgreementLinkTable;
  core_waiver_mail: CoreWaiverMailTable;
  core_guest_visit: CoreGuestVisitTable;
  core_guest_mail: CoreGuestMailTable;
  core_friend_link: CoreFriendLinkTable;
  core_referral: CoreReferralTable;
  core_milestone: CoreMilestoneTable;
  core_reward: CoreRewardTable;
  core_payment_off: CorePaymentOffTable;
  core_free_visit: CoreFreeVisitTable;
  core_reward_mail: CoreRewardMailTable;
  core_photo_consent: CorePhotoConsentTable;
  core_emergency_contact: CoreEmergencyContactTable;
  core_care_detail: CoreCareDetailTable;
  core_agreement_signature: CoreAgreementSignatureTable;
  core_agreement_answer: CoreAgreementAnswerTable;
  core_agreement_minor: CoreAgreementMinorTable;
  core_restricted_value: CoreRestrictedValueTable;
  core_agreement_desk_session: CoreAgreementDeskSessionTable;
  core_record_handover: CoreRecordHandoverTable;
  core_record_acceptance: CoreRecordAcceptanceTable;
  core_record_copy: CoreRecordCopyTable;
  core_record_accept_guard: { acceptance_id: string };
  core_device: CoreDeviceTable;
  core_device_guard: { device_id: string; credential_hash: string };
  core_screen_pairing: CoreScreenPairingTable;
  core_screen_pair_lock: CoreScreenPairLockTable;
  core_screen_settings: CoreScreenSettingsTable;
  core_agreement_desk_guard: { session_id: string; device_id: string };
  core_agreement_ask: CoreAgreementAskTable;
  core_agreement_ask_mail: CoreAgreementAskMailTable;
  core_agreement_minor_form: CoreAgreementMinorFormTable;
  core_agreement_copy: CoreAgreementCopyTable;
  core_agreement_hold: CoreAgreementHoldTable;
  core_person_link_guard: CorePersonLinkGuardTable;
  core_proof_kind: CoreProofKindTable;
  core_person_proof: CorePersonProofTable;
  core_person_postcode: CorePersonPostcodeTable;
  core_offer_mail: CoreOfferMailTable;
  core_subscription_deal: CoreSubscriptionDealTable;
  core_person_stop: CorePersonStopTable;
  core_person_limit: CorePersonLimitTable;
  core_person_stop_mail: CorePersonStopMailTable;
  core_warning: CoreWarningTable;
  core_warning_message: CoreWarningMessageTable;
  core_warning_booking: CoreWarningBookingTable;
  core_warning_mail: CoreWarningMailTable;
  core_health_question: CoreHealthQuestionTable;
  core_health_check: CoreHealthCheckTable;
  core_health_sent: CoreHealthSentTable;
  core_health_decision: CoreHealthDecisionTable;
  core_health_mail: CoreHealthMailTable;
  core_health_wait: CoreHealthWaitTable;
  core_family_request: CoreFamilyRequestTable;
  core_guardian_signing: CoreGuardianSigningTable;
  core_age_step: CoreAgeStepTable;
  core_family_mail: CoreFamilyMailTable;
  core_sellable_refund_due: CoreSellableRefundDueTable;
  core_routine_mail: CoreRoutineMailTable;
  core_text_message: CoreTextMessageTable;
  core_follow_up_plan: CoreFollowUpPlanTable;
  core_follow_up: CoreFollowUpTable;
  core_campaign: CoreCampaignTable;
  core_campaign_recipient: CoreCampaignRecipientTable;
  core_text_spend: CoreTextSpendTable;
  core_phone_check: CorePhoneCheckTable;
  core_contact_choice: CoreContactChoiceTable;
  core_contact_suppression: CoreContactSuppressionTable;
  core_contact_stop_token: CoreContactStopTokenTable;
  core_intake_link: CoreIntakeLinkTable;
  core_intake_link_token: CoreIntakeLinkTokenTable;
  core_value_mark: CoreValueMarkTable;
  core_person_signal: CorePersonSignalTable;
  core_person_tally: CorePersonTallyTable;
  core_person_answer: CorePersonAnswerTable;
  core_birthday_guard: CoreBirthdayGuardTable;
  core_recurrence_series: CoreRecurrenceSeriesTable;
  core_recurrence_occurrence: CoreRecurrenceOccurrenceTable;
  core_recurrence_exception: CoreRecurrenceExceptionTable;
  core_recurrence_guard: CoreRecurrenceGuardTable;
  core_staff_time: CoreStaffTimeTable;
  core_thing_share: CoreThingShareTable;
  core_thing_time: CoreThingTimeTable;
  core_staff_qualification: CoreStaffQualificationTable;
  core_certificate: CoreCertificateTable;
  core_certificate_need: CoreCertificateNeedTable;
  core_staff_certificate: CoreStaffCertificateTable;
  core_staff_manager: CoreStaffManagerTable;
  core_user_location: CoreUserLocationTable;
  core_staff_away: CoreStaffAwayTable;
  core_leave_type: CoreLeaveTypeTable;
  core_leave_request: CoreLeaveRequestTable;
  core_leave_day: CoreLeaveDayTable;
  core_leave_balance_entry: CoreLeaveBalanceEntryTable;
  core_staff_hours: CoreStaffHoursTable;
  core_document_counter: CoreDocumentCounterTable;
  core_quote: CoreQuoteTable;
  core_quote_line: CoreQuoteLineTable;
  core_invoice: CoreInvoiceTable;
  core_invoice_line: CoreInvoiceLineTable;
  core_credit_note: CoreCreditNoteTable;
  core_credit_note_line: CoreCreditNoteLineTable;
  core_invoice_event: CoreInvoiceEventTable;
  core_billable_claim: CoreBillableClaimTable;
  core_time_entry: CoreTimeEntryTable;
  core_staff_feed: CoreStaffFeedTable;
  core_customer_feed: CoreCustomerFeedTable;
  core_person_code: CorePersonCodeTable;
  core_person_pin: CorePersonPinTable;
  core_identify_lockout: CoreIdentifyLockoutTable;
  core_checklist: CoreChecklistTable;
  core_conversation: CoreConversationTable;
  core_chat_opening: CoreChatOpeningTable;
  core_chat_report: CoreChatReportTable;
  core_saved_reply: CoreSavedReplyTable;
  core_checklist_step: CoreChecklistStepTable;
  core_checklist_run: CoreChecklistRunTable;
  core_checklist_tick: CoreChecklistTickTable;
  core_checklist_note: CoreChecklistNoteTable;
  core_staff_offer: CoreStaffOfferTable;
  core_staff_run: CoreStaffRunTable;
  core_staff_guard: CoreStaffGuardTable;
  /** Migration 1230 (stage 56): a note's change fails whole when its level moved meanwhile. */
  core_note_guard: CoreStaffGuardTable;
  core_staff_pay_basis: CoreStaffPayBasisTable;
  core_staff_not_worked: CoreStaffNotWorkedTable;
  core_pay_period: CorePayPeriodTable;
  core_pay_line: CorePayLineTable;
  core_pay_leave_line: CorePayLeaveLineTable;
  core_finance_period: CoreFinancePeriodTable;
  core_finance_entry: CoreFinanceEntryTable;
  core_finance_entry_line: CoreFinanceEntryLineTable;
  core_finance_row: CoreFinanceRowTable;
  core_finance_counted: CoreFinanceCountedTable;
  core_finance_guard: CoreFinanceGuardTable;
  core_payout: CorePayoutTable;
  core_payout_line: CorePayoutLineTable;
  core_payout_failure: CorePayoutFailureTable;
  core_payout_sync: CorePayoutSyncTable;
  core_write_guard: CoreWriteGuardTable;
  core_client_guard: CoreClientGuardTable;
  core_limit_guard: CoreLimitGuardTable;
  core_allowance: CoreAllowanceTable;
  core_allowance_period: CoreAllowancePeriodTable;
  core_allowance_use: CoreAllowanceUseTable;
  core_publish_version: CorePublishVersionTable;
  core_publish_schedule: CorePublishScheduleTable;
  core_published_text: CorePublishedTextTable;
  core_publish_ack: CorePublishAckTable;
  core_slug_redirect: CoreSlugRedirectTable;
  core_preview_link: CorePreviewLinkTable;
  core_content_generation: CoreContentGenerationTable;
  core_media: CoreMediaTable;
  core_location: CoreLocationTable;
  core_location_value: CoreLocationValueTable;
  core_person_location: CorePersonLocationTable;
  core_location_hours: CoreLocationHoursTable;
  core_own_hours: CoreOwnHoursTable;
  core_special_day: CoreSpecialDayTable;
  core_visit: CoreVisitTable;
  core_door: CoreDoorTable;
  core_door_plan: CoreDoorPlanTable;
  core_door_event: CoreDoorEventTable;
  core_linked_door: CoreLinkedDoorTable;
  core_linked_door_who: CoreLinkedDoorWhoTable;
  core_door_key: CoreDoorKeyTable;
  core_door_entry: CoreDoorEntryTable;
  core_linked_door_event: CoreLinkedDoorEventTable;
  core_door_link: CoreDoorLinkTable;
  core_published_media: CorePublishedMediaTable;
  core_media_caption: CoreMediaCaptionTable;
  core_import_key: CoreImportKeyTable;
  core_accounting_settings: CoreAccountingSettingsTable;
  core_accounting_map: CoreAccountingMapTable;
  core_accounting_link: CoreAccountingLinkTable;
  core_accounting_post: CoreAccountingPostTable;
  core_accounting_item: CoreAccountingItemTable;
  core_accounting_match: CoreAccountingMatchTable;
  core_accounting_readback: CoreAccountingReadbackTable;
  core_journey: CoreJourneyTable;
  core_journey_version: CoreJourneyVersionTable;
  core_journey_entry: CoreJourneyEntryTable;
  core_journey_step_log: CoreJourneyStepLogTable;
  core_outside_settings: CoreOutsideSettingsTable;
  core_outside_list: CoreOutsideListTable;
  /** Migration 1413: the load's guard (a trigger fails the batch; nothing is stored) and the version it checks. */
  core_load_guard: { expected: string };
  core_outside_version: { version: string };
  core_outside_person: CoreOutsidePersonTable;
  core_outside_membership_type: CoreOutsideMembershipTypeTable;
  core_outside_membership: CoreOutsideMembershipTable;
  core_outside_class_type: CoreOutsideClassTypeTable;
  core_outside_class: CoreOutsideClassTable;
  core_outside_booking: CoreOutsideBookingTable;
  core_outside_staff: CoreOutsideStaffTable;
  core_outside_match: CoreOutsideMatchTable;
  core_outside_suppressed: CoreOutsideSuppressedTable;
  core_outside_suppressed_erase: CoreOutsideSuppressedEraseTable;
  core_outside_unlinked: CoreOutsideUnlinkedTable;
  rec_media: RecMediaView;
  rec_location: RecLocationView;
  rec_person_location: RecPersonLocationView;
  rec_proof_kind: RecProofKindView;
  rec_publish_version: RecPublishVersionView;
  rec_stage_history: CrmStageHistoryView;
  rec_state_history: RecStateHistoryView;
  rec_user: CrmUsersView;
  rec_person: CrmPeopleView;
  rec_organisation: CrmOrganisationsView;
  rec_affiliation: CrmAffiliationsView;
  rec_activity: CrmActivitiesView;
  rec_activity_link: CrmActivityLinksView;
  rec_task: CrmTasksView;
  rec_order: CrmOrderView;
  rec_order_line: CrmOrderLineView;
  rec_order_adjustment: CrmOrderAdjustmentView;
  rec_discount_use: CrmDiscountUseView;
  rec_order_payment: CrmOrderPaymentView;
  rec_order_refund: CrmOrderRefundView;
  rec_stored_value: CrmStoredValueView;
  rec_stored_value_entry: CrmStoredValueEntryView;
  rec_task_link: CrmTaskLinksView;
  rec_record_tag: CrmRecordTagsView;
}
