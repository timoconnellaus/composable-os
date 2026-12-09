-- The Postgres baseline's tables (stage 67 step 3) (schema version 1880), typed by
-- packages/db/postgres/types.tsv. Cut at the switch (stage 67 step 14) by a generator from the
-- SQLite migrations, both since retired: a change is a migration in postgres/migrations/, never
-- an edit here. Ported by hand beside it
-- (packages/db/postgres/README.md): the 36 views in views.sql, the triggers in triggers/, and
-- search.sql in place of the 2 full-text tables and the triggers that fill them (step 6).

-- Tables

CREATE TABLE core_account (
  id text COLLATE "C" PRIMARY KEY,
  user_id text COLLATE "C" NOT NULL,
  account_id text COLLATE "C" NOT NULL,
  provider_id text COLLATE "C" NOT NULL,
  access_token text COLLATE "C",
  refresh_token text COLLATE "C",
  id_token text COLLATE "C",
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text COLLATE "C",
  password text COLLATE "C",
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_accounting_item (
  source_kind text COLLATE "C" NOT NULL,
  source_id text COLLATE "C" NOT NULL,
  post_id text COLLATE "C" NOT NULL,
  belongs_date date NOT NULL,
  amount bigint NOT NULL,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (source_kind, source_id)
);

CREATE TABLE core_accounting_link (
  connection_id text COLLATE "C" NOT NULL,
  object text COLLATE "C" NOT NULL CHECK (object IN ('person', 'organisation', 'invoice', 'credit_note', 'payment', 'payout', 'summary')),
  object_id text COLLATE "C" NOT NULL,
  books_kind text COLLATE "C" NOT NULL CHECK (books_kind IN ('contact', 'document', 'payment', 'entry')),
  books_ref text COLLATE "C" NOT NULL CHECK (length(books_ref) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL,
  CHECK (books_kind = CASE WHEN object IN ('person', 'organisation') THEN 'contact' WHEN object IN ('invoice', 'credit_note') THEN 'document' WHEN object = 'payment' THEN 'payment' ELSE 'entry' END),
  PRIMARY KEY (connection_id, object, object_id),
  UNIQUE (connection_id, books_kind, books_ref)
);

CREATE TABLE core_accounting_map (
  connection_id text COLLATE "C" NOT NULL,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('category', 'tax', 'fees', 'clearing', 'bank', 'method', 'rounding', 'refunds', 'invoice_default')),
  host_key text COLLATE "C" NOT NULL DEFAULT '' CHECK (length(host_key) <= 100),
  books_ref text COLLATE "C" NOT NULL CHECK (length(books_ref) BETWEEN 1 AND 200),
  books_name text COLLATE "C" NOT NULL CHECK (length(books_name) BETWEEN 1 AND 200),
  set_by text COLLATE "C" NOT NULL,
  set_at timestamptz NOT NULL,
  CHECK ((kind IN ('category', 'tax', 'method')) = (host_key != '')),
  PRIMARY KEY (connection_id, kind, host_key)
);

CREATE TABLE core_accounting_match (
  id text COLLATE "C" PRIMARY KEY,
  connection_id text COLLATE "C" NOT NULL,
  reason text COLLATE "C" NOT NULL CHECK (reason IN ('unsure', 'merged')),
  object text COLLATE "C" NOT NULL CHECK (object IN ('person', 'organisation')),
  object_id text COLLATE "C" NOT NULL,
  post_id text COLLATE "C",
  candidates jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(candidates) = 'array' AND jsonb_array_length(candidates) <= 10),
  state text COLLATE "C" NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'linked', 'created', 'dismissed')),
  chosen_ref text COLLATE "C",
  decided_by text COLLATE "C",
  decided_at timestamptz,
  created_at timestamptz NOT NULL,
  CHECK ((state = 'open') = (decided_by IS NULL AND decided_at IS NULL)),
  CHECK ((state = 'linked') = (chosen_ref IS NOT NULL))
);

CREATE TABLE core_accounting_post (
  id text COLLATE "C" PRIMARY KEY,
  connection_id text COLLATE "C" NOT NULL,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('summary', 'adjustment', 'transfer', 'contact', 'invoice', 'credit_note', 'payment', 'refund', 'void')),
  source_kind text COLLATE "C" NOT NULL,
  source_id text COLLATE "C" NOT NULL,
  n bigint NOT NULL DEFAULT 1 CHECK (n >= 1),
  reference text COLLATE "C" NOT NULL CHECK (substr(reference, 1, 4) = 'cos:' AND length(reference) <= 100),
  carries_date date NOT NULL,
  belongs_date date NOT NULL,
  amount bigint NOT NULL DEFAULT 0,
  lines jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(lines) = 'array'),
  detail jsonb,
  depends_on text COLLATE "C",
  state text COLLATE "C" NOT NULL CHECK (state IN ('awaiting_approval', 'queued', 'sending', 'sent', 'retrying', 'held', 'unknown', 'skipped')),
  attempts bigint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz,
  error_code text COLLATE "C",
  error_text text COLLATE "C" CHECK (error_text IS NULL OR length(error_text) <= 1000),
  books_ref text COLLATE "C",
  sent_at timestamptz,
  approved_by text COLLATE "C",
  approved_at timestamptz,
  skipped_by text COLLATE "C",
  skipped_at timestamptz,
  skip_reason text COLLATE "C" CHECK (skip_reason IS NULL OR length(skip_reason) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  body jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(body) = 'object'),
  request jsonb CHECK (request IS NULL OR (jsonb_typeof(request) = 'object')),
  applied_at timestamptz,
  lookups bigint NOT NULL DEFAULT 0 CHECK (lookups >= 0),
  unknowns bigint NOT NULL DEFAULT 0 CHECK (unknowns >= 0),
  pending_action_id text COLLATE "C",
  CHECK (depends_on IS NULL OR depends_on != id),
  CHECK ((state = 'sent') = (books_ref IS NOT NULL AND sent_at IS NOT NULL)),
  CHECK ((state = 'skipped') = (skipped_by IS NOT NULL AND skipped_at IS NOT NULL AND skip_reason IS NOT NULL)),
  CHECK ((approved_by IS NULL) = (approved_at IS NULL)),
  UNIQUE (connection_id, reference)
);

CREATE TABLE core_accounting_settings (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY CHECK (id = 1),
  connection_id text COLLATE "C",
  resource text COLLATE "C",
  start_date date,
  approved_days bigint NOT NULL DEFAULT 0 CHECK (approved_days >= 0),
  approve_until bigint NOT NULL DEFAULT 14 CHECK (approve_until BETWEEN 14 AND 365),
  settle_days bigint NOT NULL DEFAULT 2 CHECK (settle_days BETWEEN 1 AND 14),
  enabled boolean NOT NULL DEFAULT false,
  automatic_told_at timestamptz,
  updated_by text COLLATE "C" NOT NULL,
  updated_at timestamptz NOT NULL,
  daily_date date,
  blocked text COLLATE "C" CHECK (blocked IS NULL OR blocked IN ('connection', 'currency', 'lock')),
  blocked_at timestamptz,
  CHECK ((connection_id IS NULL) = (resource IS NULL)),
  CHECK ((NOT enabled) OR (connection_id IS NOT NULL AND start_date IS NOT NULL))
);

CREATE TABLE core_activity (
  id text COLLATE "C" PRIMARY KEY,
  type text COLLATE "C" NOT NULL CHECK (type IN ('note', 'email', 'call', 'meeting', 'system', 'chat')),
  subject text COLLATE "C",
  body text COLLATE "C",
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL,
  author_user_id text COLLATE "C",
  author_actor text COLLATE "C" NOT NULL DEFAULT 'human' CHECK (author_actor IN ('human', 'assistant', 'mcp', 'automation', 'system')),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz,
  deleted_by text COLLATE "C",
  external_key text COLLATE "C",
  thread_key text COLLATE "C",
  private_to text COLLATE "C",
  body_ref text COLLATE "C",
  disclosure text COLLATE "C" CHECK (disclosure IS NULL OR disclosure IN ('full', 'metadata')),
  level text COLLATE "C" NOT NULL DEFAULT 'staff' CHECK (level IN ('staff', 'coaches', 'sensitive')),
  kind_id text COLLATE "C",
  shared_at timestamptz,
  shared_by text COLLATE "C",
  from_customer text COLLATE "C",
  evidence boolean NOT NULL DEFAULT false,
  sections jsonb,
  conversation_id text COLLATE "C"
);

CREATE TABLE core_activity_links (
  activity_id text COLLATE "C" NOT NULL,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  PRIMARY KEY (activity_id, object_type, record_id)
);

CREATE TABLE core_adjudication (
  id text COLLATE "C" PRIMARY KEY,
  action_id text COLLATE "C" NOT NULL,
  judged_at timestamptz NOT NULL,
  mode text COLLATE "C" NOT NULL CHECK (mode IN ('shadow', 'active')),
  verdict text COLLATE "C" NOT NULL CHECK (verdict IN ('approve', 'deny', 'escalate')),
  confidence double precision NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  reason text COLLATE "C" NOT NULL,
  outcome text COLLATE "C" NOT NULL CHECK (outcome IN ('recorded', 'approved', 'apply_failed', 'escalated')),
  acted boolean NOT NULL DEFAULT false,
  note text COLLATE "C",
  provider text COLLATE "C",
  model text COLLATE "C",
  policy_version bigint,
  policy_hash text COLLATE "C",
  threshold double precision NOT NULL,
  error jsonb,
  audit_id text COLLATE "C" NOT NULL,
  judgement jsonb
);

CREATE TABLE core_affiliation (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL,
  organisation_id text COLLATE "C" NOT NULL,
  title text COLLATE "C",
  role text COLLATE "C",
  started_on date,
  ended_on date,
  is_current boolean NOT NULL DEFAULT true,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C",
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz,
  deleted_by text COLLATE "C"
);

CREATE TABLE core_agent_job (
  id text COLLATE "C" PRIMARY KEY,
  user_id text COLLATE "C" NOT NULL,
  starter_kind text COLLATE "C" NOT NULL CHECK (starter_kind IN ('user', 'routine', 'extension')),
  starter_id text COLLATE "C" NOT NULL,
  profile text COLLATE "C",
  role text COLLATE "C" NOT NULL,
  title text COLLATE "C" NOT NULL,
  brief text COLLATE "C" NOT NULL,
  records jsonb NOT NULL,
  access jsonb NOT NULL,
  budget jsonb NOT NULL,
  mode text COLLATE "C" NOT NULL CHECK (mode IN ('awaited', 'background')),
  review_everything boolean NOT NULL DEFAULT false,
  state text COLLATE "C" NOT NULL CHECK (state IN ('awaiting_confirm', 'refused', 'queued', 'running', 'paused', 'done', 'stopped', 'failed', 'cancelled')),
  judged jsonb,
  justification text COLLATE "C",
  progress jsonb,
  steps bigint NOT NULL DEFAULT 0,
  spent_microusd bigint NOT NULL DEFAULT 0,
  fields_filled bigint NOT NULL DEFAULT 0,
  result text COLLATE "C",
  error text COLLATE "C",
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_agent_job_refs (
  job_id text COLLATE "C" NOT NULL,
  ref text COLLATE "C" NOT NULL,
  PRIMARY KEY (job_id, ref)
);

CREATE TABLE core_agreement_acceptance (
  id text COLLATE "C" PRIMARY KEY,
  document_id text COLLATE "C" NOT NULL,
  version_id text COLLATE "C" NOT NULL,
  shown_hash text COLLATE "C" NOT NULL CHECK (length(shown_hash) = 64),
  context text COLLATE "C",
  person_id text COLLATE "C",
  by text COLLATE "C" NOT NULL CHECK (by IN ('self', 'guardian', 'guest', 'paper')),
  agent_person_id text COLLATE "C",
  account_id text COLLATE "C",
  order_id text COLLATE "C",
  subscription_checkout text COLLATE "C",
  email text COLLATE "C",
  how text COLLATE "C" NOT NULL CHECK (how IN ('typed', 'drawn', 'paper')),
  typed_name text COLLATE "C" CHECK (typed_name IS NULL OR length(typed_name) BETWEEN 1 AND 200),
  channel text COLLATE "C" NOT NULL CHECK (channel IN ('web', 'app', 'paper', 'desk', 'link')),
  desk_session_id text COLLATE "C",
  accepted_at timestamptz NOT NULL,
  signed_on date,
  recorded_by text COLLATE "C",
  signed_by text COLLATE "C",
  note text COLLATE "C",
  erased_at timestamptz,
  CHECK ((by = 'paper') = (how = 'paper')),
  CHECK ((by = 'paper') = (channel = 'paper')),
  CHECK (by != 'paper' OR (signed_on IS NOT NULL AND recorded_by IS NOT NULL)),
  CHECK (by = 'paper' OR (signed_on IS NULL AND recorded_by IS NULL AND signed_by IS NULL)),
  CHECK (by = 'guardian' OR agent_person_id IS NULL),
  CHECK (by != 'guest' OR order_id IS NOT NULL OR subscription_checkout IS NOT NULL),
  CHECK (channel != 'link' OR (by = 'self' AND account_id IS NULL))
);

CREATE TABLE core_agreement_answer (
  acceptance_id text COLLATE "C" PRIMARY KEY,
  answers jsonb NOT NULL CHECK (length(CAST(answers AS text)) <= 65536),
  any_yes boolean NOT NULL,
  entered_by text COLLATE "C"
);

CREATE TABLE core_agreement_copy (
  acceptance_id text COLLATE "C" PRIMARY KEY,
  to_address text COLLATE "C" CHECK (to_address IS NULL OR length(to_address) BETWEEN 3 AND 320),
  state text COLLATE "C" NOT NULL CHECK (state IN ('queued', 'sending', 'sent', 'waiting', 'failed', 'cancelled')),
  send_key text COLLATE "C" NOT NULL CHECK (send_key ILIKE 'agreement-copy:%'),
  attempts bigint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  queued_at timestamptz NOT NULL,
  next_at timestamptz,
  claimed_at timestamptz,
  sent_at timestamptz,
  pending_action_id text COLLATE "C",
  error text COLLATE "C" CHECK (error IS NULL OR length(error) <= 500),
  requested_by text COLLATE "C",
  via jsonb,
  scrub_due_at timestamptz,
  scrub_owed_since timestamptz,
  scrub_error text COLLATE "C" CHECK (scrub_error IS NULL OR scrub_error IN ('unreachable', 'inactive', 'failed')),
  scrub_done jsonb,
  scrub_gone_since timestamptz,
  scrubbed_at timestamptz,
  guardian_id text COLLATE "C",
  guardian_erased_at timestamptz,
  guardian_ended_at timestamptz,
  CHECK (state NOT IN ('queued', 'sending', 'waiting') OR next_at IS NOT NULL),
  CHECK (to_address IS NOT NULL OR state IN ('cancelled', 'sent', 'failed'))
);

CREATE TABLE core_agreement_desk_guard (
  session_id text COLLATE "C" NOT NULL,
  device_id text COLLATE "C" NOT NULL
);

CREATE TABLE core_agreement_desk_session (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C",
  dependant_ids jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(dependant_ids) = 'array'),
  device_id text COLLATE "C" NOT NULL,
  claimed_device_id text COLLATE "C",
  started_by text COLLATE "C" NOT NULL,
  started_at timestamptz NOT NULL,
  email text COLLATE "C" CHECK (email IS NULL OR length(email) BETWEEN 3 AND 320),
  code_hash text COLLATE "C" CHECK (code_hash IS NULL OR length(code_hash) = 64),
  code_expires_at timestamptz NOT NULL,
  token_hash text COLLATE "C" CHECK (token_hash IS NULL OR length(token_hash) = 64),
  claimed_at timestamptz,
  last_activity_at timestamptz,
  last_heartbeat_at timestamptz,
  ended_at timestamptz,
  end_reason text COLLATE "C" CHECK (end_reason IN ('finished', 'staff', 'unclaimed', 'idle', 'limit', 'replaced', 'wrong_device', 'failed_claim', 'revoked', 'device_changed', 'erased')),
  erased_at timestamptz,
  CHECK ((ended_at IS NULL) = (end_reason IS NULL)),
  CHECK (claimed_at IS NULL OR claimed_device_id IS NOT NULL),
  CHECK (ended_at IS NOT NULL OR person_id IS NOT NULL)
);

CREATE TABLE core_agreement_document (
  id text COLLATE "C" PRIMARY KEY,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('terms', 'waiver', 'health', 'guardian', 'other')),
  state text COLLATE "C" NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'live', 'retired')),
  draft_title text COLLATE "C" NOT NULL,
  draft_body jsonb,
  draft_tick_label text COLLATE "C",
  draft_questions jsonb,
  draft_how text COLLATE "C" NOT NULL DEFAULT 'typed' CHECK (draft_how IN ('typed', 'drawn')),
  draft_who text COLLATE "C" NOT NULL DEFAULT 'participant' CHECK (draft_who IN ('participant', 'payer')),
  draft_for text COLLATE "C" NOT NULL DEFAULT 'everyone' CHECK (draft_for IN ('everyone', 'dependants')),
  draft_ask_again_months bigint CHECK (draft_ask_again_months BETWEEN 1 AND 120),
  draft_rev bigint NOT NULL DEFAULT 0,
  draft_updated_at timestamptz NOT NULL,
  draft_updated_by text COLLATE "C" NOT NULL,
  draft_updated_via text COLLATE "C" NOT NULL DEFAULT 'human',
  current_version_id text COLLATE "C",
  agree_from bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C" NOT NULL,
  retired_at timestamptz,
  retired_by text COLLATE "C"
);

CREATE TABLE core_agreement_hold (
  acceptance_id text COLLATE "C" PRIMARY KEY,
  held_by text COLLATE "C" NOT NULL,
  held_at timestamptz NOT NULL
);

CREATE TABLE core_agreement_minor (
  person_id text COLLATE "C" PRIMARY KEY,
  set_by text COLLATE "C" NOT NULL,
  set_at timestamptz NOT NULL
);

CREATE TABLE core_agreement_point (
  document_id text COLLATE "C" NOT NULL,
  point text COLLATE "C" NOT NULL,
  attached_at timestamptz NOT NULL,
  attached_by text COLLATE "C" NOT NULL,
  PRIMARY KEY (document_id, point)
);

CREATE TABLE core_agreement_rev (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY CHECK (id = 1),
  rev bigint NOT NULL DEFAULT 0
);

CREATE TABLE core_agreement_signature (
  acceptance_id text COLLATE "C" PRIMARY KEY,
  strokes jsonb NOT NULL CHECK (length(CAST(strokes AS text)) <= 32768)
);

CREATE TABLE core_agreement_version (
  id text COLLATE "C" PRIMARY KEY,
  document_id text COLLATE "C" NOT NULL,
  number bigint NOT NULL CHECK (number >= 1),
  title text COLLATE "C" NOT NULL,
  body jsonb NOT NULL,
  tick_label text COLLATE "C" NOT NULL,
  questions jsonb,
  how text COLLATE "C" NOT NULL CHECK (how IN ('typed', 'drawn')),
  who text COLLATE "C" NOT NULL CHECK (who IN ('participant', 'payer')),
  for_whom text COLLATE "C" NOT NULL CHECK (for_whom IN ('everyone', 'dependants')),
  ask_again_months bigint,
  change text COLLATE "C" NOT NULL CHECK (change IN ('first', 'small', 'agree_again')),
  effective_from timestamptz NOT NULL,
  published_at timestamptz NOT NULL,
  published_by text COLLATE "C" NOT NULL,
  draft_rev bigint NOT NULL,
  hash text COLLATE "C" NOT NULL CHECK (length(hash) = 64),
  CHECK ((number = 1) = (change = 'first')),
  UNIQUE (document_id, number)
);

CREATE TABLE core_ai_cache_estimate (
  provider text COLLATE "C" NOT NULL,
  model text COLLATE "C" NOT NULL,
  state jsonb NOT NULL,
  learned_seconds double precision,
  published_seconds double precision,
  confidence double precision,
  sample_size double precision NOT NULL DEFAULT 0,
  version bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (provider, model)
);

CREATE TABLE core_ai_cache_estimate_history (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  provider text COLLATE "C" NOT NULL,
  model text COLLATE "C" NOT NULL,
  at timestamptz NOT NULL,
  from_seconds double precision,
  to_seconds double precision,
  reason text COLLATE "C" NOT NULL CHECK (reason IN ('rise', 'fall')),
  sample_size double precision NOT NULL
);

CREATE TABLE core_ai_cache_observation (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL,
  provider text COLLATE "C" NOT NULL,
  model text COLLATE "C" NOT NULL,
  role text COLLATE "C" NOT NULL,
  gap_seconds double precision NOT NULL,
  prefix_unchanged boolean NOT NULL,
  cached_tokens bigint NOT NULL,
  prompt_tokens bigint NOT NULL,
  prefix_tokens bigint
);

CREATE TABLE core_ai_compaction_decision (
  id text COLLATE "C" PRIMARY KEY,
  at timestamptz NOT NULL,
  provider text COLLATE "C" NOT NULL,
  model text COLLATE "C" NOT NULL,
  role text COLLATE "C" NOT NULL,
  decision text COLLATE "C" NOT NULL CHECK (decision IN ('compact', 'continue')),
  rule text COLLATE "C" NOT NULL,
  input jsonb NOT NULL,
  result jsonb NOT NULL,
  actual_turns bigint,
  actual_cost double precision,
  actual_at timestamptz
);

CREATE TABLE core_ai_summary (
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('record', 'meeting', 'activity', 'changeset')),
  subject_type text COLLATE "C" NOT NULL,
  subject_id text COLLATE "C" NOT NULL,
  input_hash text COLLATE "C" NOT NULL,
  text text COLLATE "C" NOT NULL,
  model text COLLATE "C" NOT NULL,
  sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C",
  checks jsonb,
  PRIMARY KEY (kind, subject_type, subject_id)
);

CREATE TABLE core_ai_usage (
  day date NOT NULL,
  role text COLLATE "C" NOT NULL,
  provider text COLLATE "C" NOT NULL,
  billed boolean NOT NULL,
  requests bigint NOT NULL DEFAULT 0,
  tokens_in bigint NOT NULL DEFAULT 0,
  tokens_out bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, role, provider)
);

CREATE TABLE core_allowance (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  person_id text COLLATE "C",
  uses bigint CHECK (uses IS NULL OR uses >= 0),
  per text COLLATE "C" NOT NULL CHECK (per IN ('total', 'week', 'month')),
  zone text COLLATE "C" NOT NULL,
  valid_from timestamptz,
  valid_until timestamptz,
  from_date date,
  until_date date,
  live boolean NOT NULL,
  trashed boolean NOT NULL DEFAULT false,
  prev_per text COLLATE "C" CHECK (prev_per IS NULL OR prev_per IN ('total', 'week', 'month')),
  prev_zone text COLLATE "C",
  applies_from timestamptz,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id)
);

CREATE TABLE core_allowance_period (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  period text COLLATE "C" NOT NULL,
  per text COLLATE "C" NOT NULL CHECK (per IN ('total', 'week', 'month')),
  zone text COLLATE "C" NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  uses bigint CHECK (uses IS NULL OR uses >= 0),
  used bigint NOT NULL DEFAULT 0 CHECK (used >= 0),
  rekeyed bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id, period, zone)
);

CREATE TABLE core_allowance_use (
  id text COLLATE "C" PRIMARY KEY,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  period text COLLATE "C" NOT NULL,
  zone text COLLATE "C" NOT NULL,
  spender_type text COLLATE "C" NOT NULL,
  spender_id text COLLATE "C" NOT NULL,
  person_id text COLLATE "C" NOT NULL,
  at timestamptz NOT NULL,
  at_date date NOT NULL,
  spent_at timestamptz NOT NULL,
  spent_by text COLLATE "C" NOT NULL CHECK (spent_by IN ('staff', 'customer', 'host')),
  returned_at timestamptz,
  returned_by text COLLATE "C" CHECK (returned_by IS NULL OR returned_by IN ('staff', 'customer', 'host')),
  moved_from text COLLATE "C",
  CHECK ((returned_at IS NULL) = (returned_by IS NULL))
);

CREATE TABLE core_assignment_fallback (
  object_type text COLLATE "C" PRIMARY KEY,
  user_id text COLLATE "C",
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C" NOT NULL
);

CREATE TABLE core_assignment_rule (
  id text COLLATE "C" PRIMARY KEY,
  object_type text COLLATE "C" NOT NULL,
  name text COLLATE "C" NOT NULL,
  "position" bigint NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  conditions jsonb NOT NULL DEFAULT '[]'::jsonb,
  method text COLLATE "C" NOT NULL CHECK (method IN ('roundRobin', 'user')),
  user_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C" NOT NULL,
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C" NOT NULL
);

CREATE TABLE core_assignment_state (
  rule_id text COLLATE "C" PRIMARY KEY,
  next_index bigint NOT NULL DEFAULT 0 CONSTRAINT core_assignment_state_conflict CHECK (next_index >= 0),
  updated_at timestamptz
);

CREATE TABLE core_assistant_conversation (
  id text COLLATE "C" PRIMARY KEY,
  user_id text COLLATE "C" NOT NULL,
  title text COLLATE "C" NOT NULL,
  context jsonb,
  turns bigint NOT NULL DEFAULT 0,
  preview text COLLATE "C",
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz
);

CREATE TABLE core_assistant_conversation_refs (
  conversation_id text COLLATE "C" NOT NULL,
  ref text COLLATE "C" NOT NULL,
  PRIMARY KEY (conversation_id, ref)
);

CREATE TABLE core_assistant_thread (
  id text COLLATE "C" PRIMARY KEY,
  user_id text COLLATE "C" NOT NULL UNIQUE,
  turns bigint NOT NULL DEFAULT 0,
  unread bigint NOT NULL DEFAULT 0,
  preview text COLLATE "C",
  compaction jsonb,
  last_activity_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_assistant_thread_refs (
  thread_id text COLLATE "C" NOT NULL,
  ref text COLLATE "C" NOT NULL,
  PRIMARY KEY (thread_id, ref)
);

CREATE TABLE core_audit (
  id text COLLATE "C" PRIMARY KEY,
  at timestamptz NOT NULL,
  operation text COLLATE "C" NOT NULL,
  risk text COLLATE "C" NOT NULL CHECK (risk IN ('read', 'write', 'bulk-write', 'destructive', 'schema', 'extension', 'outbound')),
  actor text COLLATE "C" NOT NULL,
  user_id text COLLATE "C",
  origin jsonb NOT NULL,
  input jsonb NOT NULL,
  result jsonb,
  gate_decision text COLLATE "C" NOT NULL CHECK (gate_decision IN ('auto', 'review', 'deny')),
  outcome text COLLATE "C" NOT NULL CHECK (outcome IN ('ok', 'forbidden', 'denied', 'review', 'error')),
  error jsonb,
  pending_action_id text COLLATE "C"
);

CREATE TABLE core_audit_changes (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  audit_id text COLLATE "C" NOT NULL,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  action text COLLATE "C" NOT NULL CHECK (action IN ('create', 'update', 'delete', 'restore', 'erase', 'merge')),
  diff jsonb NOT NULL,
  at timestamptz NOT NULL
);

CREATE TABLE core_audit_purges (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  cutoff timestamptz NOT NULL,
  retention_years bigint NOT NULL CHECK (retention_years IN (1, 2, 7)),
  audit_id text COLLATE "C",
  user_id text COLLATE "C",
  at timestamptz NOT NULL
);

CREATE TABLE core_audit_read_counts (
  hour text COLLATE "C" NOT NULL,
  actor text COLLATE "C" NOT NULL,
  user_id text COLLATE "C" NOT NULL,
  caller text COLLATE "C" NOT NULL DEFAULT '',
  operation text COLLATE "C" NOT NULL,
  count bigint NOT NULL DEFAULT 0,
  simulated bigint NOT NULL DEFAULT 0,
  first_at timestamptz NOT NULL,
  last_at timestamptz NOT NULL,
  PRIMARY KEY (hour, actor, user_id, caller, operation)
);

CREATE TABLE core_audit_redactions (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  audit_id text COLLATE "C",
  change_id bigint,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  operation text COLLATE "C" NOT NULL,
  user_id text COLLATE "C",
  at timestamptz NOT NULL,
  CHECK ((audit_id IS NULL) <> (change_id IS NULL))
);

CREATE TABLE core_automation_binding (
  automation_id text COLLATE "C" NOT NULL,
  slot text COLLATE "C" NOT NULL,
  gatekeeper text COLLATE "C" NOT NULL,
  purpose text COLLATE "C" NOT NULL,
  connection_id text COLLATE "C" NOT NULL,
  bound_by text COLLATE "C" NOT NULL,
  bound_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoked_by text COLLATE "C",
  revoke_reason text COLLATE "C",
  PRIMARY KEY (automation_id, slot)
);

CREATE TABLE core_automation_counters (
  automation_id text COLLATE "C" NOT NULL,
  hour text COLLATE "C" NOT NULL,
  runs bigint NOT NULL DEFAULT 0,
  writes bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (automation_id, hour)
);

CREATE TABLE core_automation_outbox (
  id text COLLATE "C" PRIMARY KEY,
  messages jsonb NOT NULL,
  attempts bigint NOT NULL DEFAULT 0,
  next_at timestamptz NOT NULL,
  last_error text COLLATE "C",
  created_at timestamptz NOT NULL
);

CREATE TABLE core_automation_run_records (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  run_id text COLLATE "C" NOT NULL,
  role text COLLATE "C" NOT NULL,
  at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id, run_id)
);

CREATE TABLE core_automation_runs (
  id text COLLATE "C" PRIMARY KEY,
  automation_id text COLLATE "C" NOT NULL,
  extension_id text COLLATE "C" NOT NULL,
  commit_oid text COLLATE "C",
  workflow_id text COLLATE "C",
  trigger jsonb NOT NULL,
  record_object text COLLATE "C",
  record_id text COLLATE "C",
  status text COLLATE "C" NOT NULL CHECK (status IN ('queued', 'running', 'waiting', 'review', 'completed', 'failed', 'cancelled', 'expired', 'skipped')),
  status_reason text COLLATE "C",
  test boolean NOT NULL DEFAULT false,
  depth bigint NOT NULL DEFAULT 0,
  root_event_id text COLLATE "C",
  steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  writes bigint NOT NULL DEFAULT 0,
  change_set_id text COLLATE "C",
  wait_until timestamptz,
  retry_of text COLLATE "C",
  replay_of text COLLATE "C",
  report jsonb,
  error text COLLATE "C",
  started_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  finished_at timestamptz
);

CREATE TABLE core_automations (
  id text COLLATE "C" PRIMARY KEY,
  extension_id text COLLATE "C" NOT NULL,
  key text COLLATE "C" NOT NULL,
  label text COLLATE "C" NOT NULL,
  trigger_type text COLLATE "C" NOT NULL,
  trigger_object text COLLATE "C",
  spec jsonb NOT NULL,
  commit_oid text COLLATE "C",
  enabled boolean NOT NULL DEFAULT true,
  paused_reason text COLLATE "C",
  paused_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  owner_user_id text COLLATE "C",
  scope text COLLATE "C" NOT NULL DEFAULT 'org' CHECK (scope IN ('org', 'personal'))
);

CREATE TABLE core_billable_claim (
  object text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  invoice_id text COLLATE "C" NOT NULL,
  invoice_line_id text COLLATE "C" NOT NULL UNIQUE,
  of_object text COLLATE "C" NOT NULL,
  of_id text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C",
  PRIMARY KEY (object, record_id)
);

CREATE TABLE core_birthday_guard (
  person_id text COLLATE "C" NOT NULL,
  birth_day bigint,
  birth_month bigint
);

CREATE TABLE core_blob_deletion (
  key text COLLATE "C" PRIMARY KEY,
  queued_at timestamptz NOT NULL,
  attempts bigint NOT NULL DEFAULT 0,
  last_error text COLLATE "C"
);

CREATE TABLE core_build_change (
  id text COLLATE "C" PRIMARY KEY,
  draft_id text COLLATE "C",
  seq bigint NOT NULL,
  kind text COLLATE "C" NOT NULL,
  operation text COLLATE "C",
  extension_id text COLLATE "C",
  extension_commit text COLLATE "C",
  product_version bigint,
  input jsonb NOT NULL DEFAULT '{}'::jsonb,
  result jsonb,
  words text COLLATE "C" NOT NULL,
  label text COLLATE "C" NOT NULL,
  asked_by text COLLATE "C" NOT NULL,
  made_at timestamptz NOT NULL,
  depends_on jsonb NOT NULL DEFAULT '[]'::jsonb,
  state text COLLATE "C" NOT NULL DEFAULT 'draft',
  error text COLLATE "C",
  version_id bigint,
  reverse jsonb
);

CREATE TABLE core_build_draft (
  id text COLLATE "C" PRIMARY KEY,
  started_at timestamptz NOT NULL,
  started_by text COLLATE "C" NOT NULL,
  copy_state text COLLATE "C" NOT NULL DEFAULT 'none',
  copy_filled_at timestamptz,
  copy_bookmark text COLLATE "C",
  checks jsonb,
  publish_lock text COLLATE "C",
  publish_locked_at timestamptz,
  going_back_to bigint,
  copy_ids jsonb NOT NULL DEFAULT '{}'::jsonb,
  samples jsonb NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE core_build_version (
  number bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  published_by text COLLATE "C" NOT NULL,
  published_at timestamptz NOT NULL,
  changes bigint NOT NULL,
  product jsonb NOT NULL DEFAULT '{}'::jsonb,
  went_back_to bigint
);

CREATE TABLE core_build_would_send (
  id text COLLATE "C" PRIMARY KEY,
  at timestamptz NOT NULL,
  target text COLLATE "C" NOT NULL,
  method text COLLATE "C" NOT NULL,
  words text COLLATE "C" NOT NULL
);

CREATE TABLE core_capacity (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  places bigint CHECK (places IS NULL OR places >= 0),
  held bigint NOT NULL DEFAULT 0 CHECK (held >= 0),
  taken bigint NOT NULL DEFAULT 0 CHECK (taken >= 0),
  pool_object_type text COLLATE "C",
  pool_record_id text COLLATE "C",
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id),
  CONSTRAINT core_capacity_within_places CHECK (places IS NULL OR held + taken <= places),
  CHECK ((pool_object_type IS NULL) = (pool_record_id IS NULL)),
  CHECK (pool_object_type IS NULL OR NOT (pool_object_type = object_type AND pool_record_id = record_id))
);

CREATE TABLE core_capacity_claim (
  id text COLLATE "C" PRIMARY KEY,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  pool_object_type text COLLATE "C",
  pool_record_id text COLLATE "C",
  quantity bigint NOT NULL CHECK (quantity > 0),
  state text COLLATE "C" NOT NULL DEFAULT 'held' CHECK (state IN ('held', 'confirmed', 'released')),
  for_type text COLLATE "C" NOT NULL,
  for_id text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  confirmed_at timestamptz,
  released_at timestamptz,
  CHECK ((pool_object_type IS NULL) = (pool_record_id IS NULL))
);

CREATE TABLE core_change_set (
  id text COLLATE "C" PRIMARY KEY,
  title text COLLATE "C",
  session_id text COLLATE "C",
  client_id text COLLATE "C",
  client_name text COLLATE "C",
  user_id text COLLATE "C" NOT NULL,
  actor text COLLATE "C" NOT NULL CHECK (actor IN ('human', 'assistant', 'mcp', 'automation', 'extension')),
  origin jsonb NOT NULL,
  explicit boolean NOT NULL DEFAULT false,
  state text COLLATE "C" NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'committed', 'closed')),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  committed_at timestamptz,
  closed_at timestamptz
);

CREATE TABLE core_checklist (
  id text COLLATE "C" PRIMARY KEY,
  name text COLLATE "C" NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  purpose text COLLATE "C" CHECK (purpose IS NULL OR length(purpose) <= 500),
  active boolean NOT NULL DEFAULT true,
  version bigint NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  updated_by text COLLATE "C" NOT NULL,
  updated_at timestamptz NOT NULL,
  days jsonb CHECK (days IS NULL OR (jsonb_typeof(days) = 'array' AND jsonb_array_length(days) BETWEEN 1 AND 7)),
  due_by time,
  doers_kind text COLLATE "C" CHECK (doers_kind IS NULL OR doers_kind IN ('staff', 'role', 'grant')),
  doers_value text COLLATE "C" CHECK (doers_value IS NULL OR length(doers_value) BETWEEN 1 AND 81)
);

CREATE TABLE core_checklist_note (
  id text COLLATE "C" PRIMARY KEY,
  run_id text COLLATE "C" NOT NULL,
  text text COLLATE "C" NOT NULL CHECK (length(text) BETWEEN 1 AND 1000),
  written_by text COLLATE "C" NOT NULL,
  written_at timestamptz NOT NULL
);

CREATE TABLE core_checklist_run (
  id text COLLATE "C" PRIMARY KEY,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  checklist_id text COLLATE "C" NOT NULL,
  version bigint NOT NULL,
  name text COLLATE "C" NOT NULL,
  steps jsonb NOT NULL CHECK (jsonb_typeof(steps) = 'array' AND jsonb_array_length(steps) BETWEEN 1 AND 50),
  account_id text COLLATE "C",
  opens bigint NOT NULL,
  closes bigint NOT NULL,
  state text COLLATE "C" NOT NULL CHECK (state IN ('open', 'done', 'missed', 'cancelled')),
  made_at timestamptz NOT NULL,
  ended_at timestamptz,
  ended_by text COLLATE "C",
  closed_at timestamptz,
  closed_by text COLLATE "C",
  closed_why text COLLATE "C" CHECK (closed_why IS NULL OR length(closed_why) <= 500),
  missed_steps jsonb,
  doers_kind text COLLATE "C" CHECK (doers_kind IS NULL OR doers_kind IN ('staff', 'role', 'grant')),
  doers_value text COLLATE "C",
  due_at bigint,
  UNIQUE (object_type, record_id)
);

CREATE TABLE core_checklist_step (
  checklist_id text COLLATE "C" NOT NULL,
  "position" bigint NOT NULL CHECK ("position" BETWEEN 0 AND 49),
  text text COLLATE "C" NOT NULL CHECK (length(text) BETWEEN 1 AND 300),
  required boolean NOT NULL DEFAULT true,
  asks_note boolean NOT NULL DEFAULT false,
  PRIMARY KEY (checklist_id, "position")
);

CREATE TABLE core_checklist_tick (
  id text COLLATE "C" PRIMARY KEY,
  run_id text COLLATE "C" NOT NULL,
  "position" bigint NOT NULL CHECK ("position" BETWEEN 0 AND 49),
  state text COLLATE "C" NOT NULL CHECK (state IN ('done', 'not_done', 'cleared')),
  why text COLLATE "C" CHECK (why IS NULL OR length(why) BETWEEN 1 AND 500),
  note text COLLATE "C" CHECK (note IS NULL OR length(note) BETWEEN 1 AND 1000),
  ticked_by text COLLATE "C" NOT NULL,
  ticked_for text COLLATE "C" NOT NULL,
  on_behalf boolean NOT NULL,
  on_behalf_why text COLLATE "C" CHECK (on_behalf_why IS NULL OR length(on_behalf_why) BETWEEN 1 AND 500),
  ticked_at timestamptz NOT NULL,
  CHECK (state != 'not_done' OR why IS NOT NULL),
  CHECK (((NOT on_behalf) AND ticked_by = ticked_for AND on_behalf_why IS NULL) OR ((on_behalf) AND ticked_by != ticked_for AND on_behalf_why IS NOT NULL))
);

CREATE TABLE core_client_guard (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  clashes bigint NOT NULL
);

CREATE TABLE core_connected_app (
  id text COLLATE "C" PRIMARY KEY,
  user_id text COLLATE "C" NOT NULL,
  client_id text COLLATE "C" NOT NULL,
  client_name text COLLATE "C" NOT NULL,
  client_uri text COLLATE "C",
  redirect_host text COLLATE "C",
  scopes jsonb NOT NULL,
  grant_id text COLLATE "C",
  created_at timestamptz NOT NULL,
  last_used_at timestamptz,
  revoked_at timestamptz,
  revoked_by text COLLATE "C",
  revoke_reason text COLLATE "C"
);

CREATE TABLE core_contact_choice (
  seq bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  id text COLLATE "C" NOT NULL UNIQUE,
  person_id text COLLATE "C" NOT NULL,
  channel text COLLATE "C" NOT NULL CHECK (channel IN ('email', 'text', 'push')),
  scope text COLLATE "C" NOT NULL CHECK (length(scope) BETWEEN 1 AND 80),
  value text COLLATE "C" NOT NULL CHECK (value IN ('on', 'off', 'yes', 'no')),
  at timestamptz NOT NULL,
  how text COLLATE "C" NOT NULL CHECK (how IN ('member', 'staff_on_request', 'staff_from_paper', 'form', 'checkout', 'stop_link', 'stop_reply', 'start_reply', 'import', 'merge')),
  by_id text COLLATE "C",
  reason text COLLATE "C" CHECK (reason IS NULL OR length(reason) <= 500),
  wording text COLLATE "C" CHECK (wording IS NULL OR length(wording) <= 1000),
  CHECK ((scope = 'news_and_offers') = (value IN ('yes', 'no'))),
  CHECK (value != 'yes' OR wording IS NOT NULL)
);

CREATE TABLE core_contact_stop_token (
  token_hash text COLLATE "C" PRIMARY KEY CHECK (length(token_hash) = 64),
  person_id text COLLATE "C" NOT NULL,
  channel text COLLATE "C" NOT NULL CHECK (channel IN ('email', 'text', 'push')),
  scope text COLLATE "C" NOT NULL CHECK (length(scope) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL
);

CREATE TABLE core_contact_suppression (
  channel text COLLATE "C" NOT NULL CHECK (channel IN ('email', 'text')),
  value_hash text COLLATE "C" NOT NULL,
  how text COLLATE "C" NOT NULL CHECK (how IN ('stop_reply', 'provider_unsubscribed')),
  at timestamptz NOT NULL,
  PRIMARY KEY (channel, value_hash)
);

CREATE TABLE core_content_generation (
  object_type text COLLATE "C" PRIMARY KEY,
  generation bigint NOT NULL DEFAULT 1,
  epoch text COLLATE "C" NOT NULL,
  changed_at timestamptz NOT NULL
);

CREATE TABLE core_conversation (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C",
  sender_address text COLLATE "C",
  sender_hash text COLLATE "C",
  channel text COLLATE "C" NOT NULL CHECK (channel IN ('email', 'chat')),
  inbox_address text COLLATE "C",
  subject text COLLATE "C",
  status text COLLATE "C" NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'waiting', 'closed')),
  assignee_id text COLLATE "C",
  category text COLLATE "C",
  about_object text COLLATE "C",
  about_id text COLLATE "C",
  private_at timestamptz,
  private_by text COLLATE "C",
  sender_unverified boolean NOT NULL DEFAULT false,
  opened_at timestamptz NOT NULL,
  last_inbound_at timestamptz,
  last_reply_at timestamptz,
  first_reply_at timestamptz,
  reply_due_at timestamptz,
  snoozed_until timestamptz,
  closed_at timestamptz,
  closed_by text COLLATE "C",
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  version bigint NOT NULL DEFAULT 0,
  CHECK ((about_object IS NULL) = (about_id IS NULL)),
  CHECK (person_id IS NOT NULL OR channel = 'email')
);

CREATE TABLE core_credit_note (
  id text COLLATE "C" PRIMARY KEY,
  state text COLLATE "C" NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'issued')),
  number text COLLATE "C",
  number_seq bigint,
  invoice_id text COLLATE "C" NOT NULL,
  currency text COLLATE "C" NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  tax_mode text COLLATE "C" NOT NULL CHECK (tax_mode IN ('exclusive', 'inclusive')),
  person_id text COLLATE "C",
  organisation_id text COLLATE "C",
  bill_to_name text COLLATE "C",
  bill_to_address text COLLATE "C",
  bill_to_tax_number text COLLATE "C",
  bill_to_email text COLLATE "C",
  reason text COLLATE "C",
  settle text COLLATE "C" NOT NULL DEFAULT 'reduce' CHECK (settle IN ('reduce', 'refund', 'both')),
  issued_on date,
  issued_at timestamptz,
  net_total bigint NOT NULL DEFAULT 0 CHECK (net_total >= 0),
  tax_total bigint NOT NULL DEFAULT 0 CHECK (tax_total >= 0),
  total bigint NOT NULL DEFAULT 0 CHECK (total >= 0),
  tax_by_rate jsonb NOT NULL DEFAULT '[]'::jsonb,
  business jsonb,
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C" NOT NULL,
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C" NOT NULL,
  version bigint NOT NULL DEFAULT 0,
  CHECK (total = net_total + tax_total)
);

CREATE TABLE core_credit_note_line (
  id text COLLATE "C" PRIMARY KEY,
  credit_note_id text COLLATE "C" NOT NULL,
  "position" bigint NOT NULL CHECK ("position" >= 0),
  description text COLLATE "C" NOT NULL,
  quantity_milli bigint NOT NULL CHECK (quantity_milli BETWEEN 1 AND 10000000),
  unit text COLLATE "C",
  unit_price bigint NOT NULL CHECK (unit_price >= 0),
  tax_key text COLLATE "C",
  tax_label text COLLATE "C",
  tax_rate bigint NOT NULL DEFAULT 0 CHECK (tax_rate BETWEEN 0 AND 10000),
  line_net bigint NOT NULL CHECK (line_net >= 0),
  line_tax bigint NOT NULL CHECK (line_tax >= 0),
  line_total bigint NOT NULL CHECK (line_total >= 0),
  credits_line_id text COLLATE "C",
  created_at timestamptz NOT NULL,
  CHECK (line_total = line_net + line_tax),
  CHECK ((tax_key IS NULL) = (tax_rate = 0 AND tax_label IS NULL))
);

CREATE TABLE core_credit_note_refund (
  id text COLLATE "C" PRIMARY KEY,
  credit_note_id text COLLATE "C" NOT NULL,
  order_id text COLLATE "C" NOT NULL,
  provider text COLLATE "C" NOT NULL,
  payment_ref text COLLATE "C" NOT NULL,
  method text COLLATE "C" NOT NULL CHECK (method IN ('provider', 'recorded')),
  amount bigint NOT NULL CHECK (amount > 0),
  refund_id text COLLATE "C",
  paid_back_at timestamptz,
  attempt bigint NOT NULL DEFAULT 1 CHECK (attempt >= 1),
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL,
  CHECK (method = 'recorded' OR refund_id IS NOT NULL),
  CHECK (confirmed_at IS NULL OR method = 'provider'),
  CHECK ((paid_back_at IS NULL) OR (method = 'recorded' AND refund_id IS NOT NULL))
);

CREATE TABLE core_customer (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C",
  email text COLLATE "C" NOT NULL UNIQUE CHECK (email = lower(trim(email)) AND email <> ''),
  email_verified boolean NOT NULL DEFAULT false,
  status text COLLATE "C" NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  link_state text COLLATE "C" NOT NULL DEFAULT 'linked' CHECK (link_state IN ('linked', 'needs_merge')),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  last_sign_in_at timestamptz
);

CREATE TABLE core_customer_email_change (
  id text COLLATE "C" PRIMARY KEY,
  customer_id text COLLATE "C" NOT NULL,
  new_email text COLLATE "C" NOT NULL CHECK (new_email = lower(trim(new_email)) AND new_email <> ''),
  new_mailbox text COLLATE "C" NOT NULL,
  old_email text COLLATE "C" NOT NULL CHECK (old_email = lower(trim(old_email)) AND old_email <> ''),
  started_by text COLLATE "C" NOT NULL,
  code_hash text COLLATE "C" NOT NULL,
  expires_at timestamptz NOT NULL,
  tries_left bigint NOT NULL DEFAULT 5 CHECK (tries_left BETWEEN 0 AND 5),
  created_at timestamptz NOT NULL,
  confirmed_at timestamptz,
  ended_at timestamptz,
  end_reason text COLLATE "C" CHECK (end_reason IN ('replaced', 'cancelled', 'tries', 'in_use', 'unsent')),
  CHECK ((ended_at IS NULL) = (end_reason IS NULL)),
  CHECK (confirmed_at IS NULL OR ended_at IS NULL),
  CHECK (new_email <> old_email)
);

CREATE TABLE core_customer_feed (
  customer_id text COLLATE "C" PRIMARY KEY,
  token_hash text COLLATE "C" NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  created_at timestamptz NOT NULL
);

CREATE TABLE core_customer_invite (
  email text COLLATE "C" PRIMARY KEY CHECK (email = lower(trim(email)) AND email <> ''),
  invited_by text COLLATE "C" NOT NULL,
  invited_at timestamptz NOT NULL
);

CREATE TABLE core_customer_session (
  id text COLLATE "C" PRIMARY KEY,
  customer_id text COLLATE "C" NOT NULL,
  token text COLLATE "C" NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_customer_verification (
  id text COLLATE "C" PRIMARY KEY,
  identifier text COLLATE "C" NOT NULL,
  value text COLLATE "C" NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_dashboards (
  id text COLLATE "C" PRIMARY KEY,
  owner_id text COLLATE "C" NOT NULL,
  title text COLLATE "C" NOT NULL CHECK (title <> ''),
  description text COLLATE "C",
  shared boolean NOT NULL DEFAULT false,
  spec jsonb NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_demo_job (
  dataset text COLLATE "C" PRIMARY KEY,
  anchor text COLLATE "C" NOT NULL,
  timezone text COLLATE "C" NOT NULL,
  currency text COLLATE "C" NOT NULL,
  seed bigint NOT NULL,
  cursor bigint NOT NULL DEFAULT 0,
  total bigint NOT NULL,
  started_by text COLLATE "C" NOT NULL,
  started_at timestamptz NOT NULL,
  finished_at timestamptz,
  error text COLLATE "C"
);

CREATE TABLE core_demo_records (
  dataset text COLLATE "C" NOT NULL,
  step_key text COLLATE "C" NOT NULL,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  "position" bigint NOT NULL,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (dataset, step_key)
);

CREATE TABLE core_device (
  id text COLLATE "C" PRIMARY KEY,
  name text COLLATE "C" NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  use text COLLATE "C" NOT NULL CHECK (use IN ('signing', 'role', 'till', 'screen')),
  role text COLLATE "C" CHECK (role IS NULL OR length(role) BETWEEN 3 AND 80),
  enrolled_by text COLLATE "C" NOT NULL,
  enrolled_at timestamptz NOT NULL,
  enrol_code_hash text COLLATE "C" CHECK (enrol_code_hash IS NULL OR length(enrol_code_hash) = 64),
  enrol_expires_at timestamptz NOT NULL,
  claimed_at timestamptz,
  credential_hash text COLLATE "C" CHECK (credential_hash IS NULL OR length(credential_hash) = 64),
  pending_credential_hash text COLLATE "C" CHECK (pending_credential_hash IS NULL OR length(pending_credential_hash) = 64),
  previous_credential_hash text COLLATE "C" CHECK (previous_credential_hash IS NULL OR length(previous_credential_hash) = 64),
  rotated_at timestamptz,
  last_seen_at timestamptz,
  claim_user_agent text COLLATE "C" CHECK (claim_user_agent IS NULL OR length(claim_user_agent) <= 400),
  claim_address text COLLATE "C" CHECK (claim_address IS NULL OR length(claim_address) <= 64),
  last_user_agent text COLLATE "C" CHECK (last_user_agent IS NULL OR length(last_user_agent) <= 400),
  last_address text COLLATE "C" CHECK (last_address IS NULL OR length(last_address) <= 64),
  flags jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(flags) = 'array'),
  bad_codes bigint NOT NULL DEFAULT 0 CHECK (bad_codes >= 0),
  bad_codes_since timestamptz,
  locked_until timestamptz,
  revoked_at timestamptz,
  revoked_by text COLLATE "C",
  revoke_reason text COLLATE "C" CHECK (revoke_reason IN ('admin', 'clone', 'lapsed')),
  showing_view text COLLATE "C" CHECK (showing_view IS NULL OR length(showing_view) BETWEEN 3 AND 81),
  showing_args jsonb CHECK (showing_args IS NULL OR (length(CAST(showing_args AS text)) <= 4000 AND TRUE AND jsonb_typeof(showing_args) = 'object')),
  showing_by text COLLATE "C",
  showing_at timestamptz,
  over_view text COLLATE "C",
  over_args jsonb,
  over_by text COLLATE "C",
  over_at timestamptz,
  CHECK ((use = 'role') = (role IS NOT NULL)),
  CHECK ((revoked_at IS NULL) = (revoke_reason IS NULL)),
  CHECK (claimed_at IS NOT NULL OR credential_hash IS NULL),
  CHECK (claimed_at IS NULL OR enrol_code_hash IS NULL),
  CHECK (use = 'screen' OR showing_view IS NULL),
  CHECK ((showing_view IS NULL) = (showing_args IS NULL) AND (showing_view IS NULL) = (showing_at IS NULL))
);

CREATE TABLE core_device_guard (
  device_id text COLLATE "C" NOT NULL,
  credential_hash text COLLATE "C" NOT NULL
);

CREATE TABLE core_device_session (
  id text COLLATE "C" PRIMARY KEY,
  audience text COLLATE "C" NOT NULL CHECK (audience IN ('staff', 'customer')),
  user_id text COLLATE "C",
  customer_id text COLLATE "C",
  device_name text COLLATE "C" NOT NULL,
  access_hash text COLLATE "C" NOT NULL,
  access_expires_at timestamptz NOT NULL,
  refresh_hash text COLLATE "C" NOT NULL,
  used_refresh_hashes jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL,
  last_used_at timestamptz NOT NULL,
  previous_refresh_hash text COLLATE "C",
  previous_rotated_at timestamptz,
  successor_sealed text COLLATE "C",
  grace_answered_at timestamptz,
  CHECK ((audience = 'staff') = (user_id IS NOT NULL)),
  CHECK ((audience = 'customer') = (customer_id IS NOT NULL))
);

CREATE TABLE core_discount_use (
  id text COLLATE "C" PRIMARY KEY,
  discount_object text COLLATE "C" NOT NULL,
  discount_id text COLLATE "C" NOT NULL,
  code_object text COLLATE "C",
  code_id text COLLATE "C",
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('code', 'automatic')),
  person_id text COLLATE "C",
  order_id text COLLATE "C" NOT NULL,
  state text COLLATE "C" NOT NULL CHECK (state IN ('held', 'used', 'released')),
  amount bigint NOT NULL CHECK (amount > 0),
  max_uses bigint CHECK (max_uses IS NULL OR max_uses >= 0),
  max_per_person bigint CHECK (max_per_person IS NULL OR max_per_person >= 0),
  code_max_uses bigint CHECK (code_max_uses IS NULL OR code_max_uses >= 0),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  CHECK ((code_object IS NULL) = (code_id IS NULL)),
  CHECK (code_max_uses IS NULL OR code_id IS NOT NULL)
);

CREATE TABLE core_document_counter (
  series text COLLATE "C" PRIMARY KEY CHECK (series IN ('quote', 'invoice', 'credit_note')),
  prefix text COLLATE "C" NOT NULL CHECK (length(prefix) <= 12),
  next_number bigint NOT NULL CHECK (next_number BETWEEN 1 AND 99999999),
  version bigint NOT NULL DEFAULT 0,
  updated_at timestamptz,
  updated_by text COLLATE "C"
);

CREATE TABLE core_duplicate_pair (
  object text COLLATE "C" NOT NULL CHECK (object IN ('person', 'organisation')),
  a_id text COLLATE "C" NOT NULL,
  b_id text COLLATE "C" NOT NULL,
  rules jsonb NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text COLLATE "C" NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dismissed', 'merged')),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  decided_at timestamptz,
  decided_by text COLLATE "C",
  PRIMARY KEY (object, a_id, b_id),
  CHECK (a_id < b_id)
);

CREATE TABLE core_email_confirmation (
  user_id text COLLATE "C" PRIMARY KEY,
  email text COLLATE "C" NOT NULL,
  code_hash text COLLATE "C" NOT NULL,
  attempts bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE core_embedding (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  vector_id text COLLATE "C" NOT NULL,
  text_hash text COLLATE "C" NOT NULL,
  model text COLLATE "C" NOT NULL,
  embedded_at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id)
);

CREATE TABLE core_embedding_queue (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  queued_at timestamptz NOT NULL,
  attempts bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (object_type, record_id)
);

CREATE TABLE core_entitlements (
  key text COLLATE "C" PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_erase_request (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL,
  customer_id text COLLATE "C",
  requested_at timestamptz NOT NULL,
  due_at timestamptz NOT NULL,
  status text COLLATE "C" NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'erased', 'declined')),
  decline_reason text COLLATE "C",
  closed_at timestamptz,
  closed_by text COLLATE "C",
  last_notified_at timestamptz,
  CHECK ((status = 'open') = (closed_at IS NULL)),
  CHECK (status <> 'declined' OR decline_reason IS NOT NULL)
);

CREATE TABLE core_erased_address (
  hash text COLLATE "C" PRIMARY KEY CHECK (hash ~ '^sha256:.*$'),
  object_type text COLLATE "C" NOT NULL CHECK (object_type IN ('person', 'organisation')),
  erased_at timestamptz NOT NULL,
  erased_by text COLLATE "C"
);

CREATE TABLE core_extension_fields (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  extension_id text COLLATE "C" NOT NULL,
  object text COLLATE "C" NOT NULL,
  local_name text COLLATE "C" NOT NULL,
  name text COLLATE "C" NOT NULL,
  table_name text COLLATE "C" NOT NULL,
  column_name text COLLATE "C",
  type text COLLATE "C" NOT NULL,
  definition json NOT NULL,
  status text COLLATE "C" NOT NULL CHECK (status IN ('active', 'hidden')),
  hidden_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_extension_kv (
  extension_id text COLLATE "C" NOT NULL,
  key text COLLATE "C" NOT NULL CHECK (length(key) BETWEEN 1 AND 512),
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (extension_id, key)
);

CREATE TABLE core_extension_objects (
  name text COLLATE "C" PRIMARY KEY,
  extension_id text COLLATE "C" NOT NULL,
  local_name text COLLATE "C" NOT NULL,
  table_name text COLLATE "C" NOT NULL UNIQUE,
  status text COLLATE "C" NOT NULL CHECK (status IN ('active', 'hidden')),
  hidden_at timestamptz,
  definition json NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_extension_proposals (
  action_id text COLLATE "C" PRIMARY KEY,
  extension_id text COLLATE "C" NOT NULL,
  commit_oid text COLLATE "C" NOT NULL,
  base_commit text COLLATE "C",
  source text COLLATE "C" NOT NULL CHECK (source IN ('shipped', 'runtime')),
  version text COLLATE "C" NOT NULL,
  message text COLLATE "C" NOT NULL,
  diff jsonb NOT NULL,
  impact jsonb NOT NULL,
  check_result jsonb NOT NULL,
  ai_summary text COLLATE "C",
  ai_model text COLLATE "C",
  created_by text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  intent_check jsonb
);

CREATE TABLE core_extension_runs (
  id text COLLATE "C" PRIMARY KEY,
  extension_id text COLLATE "C" NOT NULL,
  commit_oid text COLLATE "C",
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('tool', 'manifest', 'automation')),
  name text COLLATE "C",
  actor text COLLATE "C",
  user_id text COLLATE "C",
  started_at timestamptz NOT NULL,
  duration_ms bigint NOT NULL,
  outcome text COLLATE "C" NOT NULL CHECK (outcome IN ('ok', 'error', 'timeout')),
  error jsonb,
  logs jsonb NOT NULL DEFAULT '[]'::jsonb,
  operations jsonb NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE core_extension_settings (
  extension_id text COLLATE "C" PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C"
);

CREATE TABLE core_extension_versions (
  extension_id text COLLATE "C" NOT NULL,
  commit_oid text COLLATE "C" NOT NULL,
  version text COLLATE "C" NOT NULL,
  manifest json NOT NULL,
  installed_at timestamptz NOT NULL,
  installed_by text COLLATE "C",
  PRIMARY KEY (extension_id, commit_oid)
);

CREATE TABLE core_extensions (
  id text COLLATE "C" PRIMARY KEY,
  source text COLLATE "C" NOT NULL CHECK (source IN ('shipped', 'runtime')),
  status text COLLATE "C" NOT NULL CHECK (status IN ('active', 'disabled', 'quarantined')),
  status_reason text COLLATE "C",
  version text COLLATE "C" NOT NULL,
  commit_oid text COLLATE "C" NOT NULL,
  last_good_commit text COLLATE "C",
  manifest json NOT NULL,
  failure_count bigint NOT NULL DEFAULT 0,
  user_id text COLLATE "C" NOT NULL,
  installed_at timestamptz NOT NULL,
  installed_by text COLLATE "C",
  updated_at timestamptz NOT NULL,
  declared jsonb,
  features jsonb NOT NULL DEFAULT '[]'::jsonb,
  parts_on jsonb NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE core_field_options (
  object_type text COLLATE "C" NOT NULL,
  field text COLLATE "C" NOT NULL,
  options jsonb NOT NULL,
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C" NOT NULL,
  PRIMARY KEY (object_type, field)
);

CREATE TABLE core_finance_counted (
  source_kind text COLLATE "C" NOT NULL,
  source_id text COLLATE "C" NOT NULL,
  period_id text COLLATE "C" NOT NULL,
  month text COLLATE "C" NOT NULL,
  PRIMARY KEY (source_kind, source_id, period_id)
);

CREATE TABLE core_finance_entry (
  period_id text COLLATE "C" NOT NULL,
  entry_key text COLLATE "C" NOT NULL,
  n bigint NOT NULL CHECK (n >= 1),
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('day', 'payout', 'held', 'late')),
  date date NOT NULL,
  belongs_to text COLLATE "C" CHECK (belongs_to IS NULL OR belongs_to ~ '^[0-9][0-9][0-9][0-9]-[0-1][0-9]$'),
  fingerprint text COLLATE "C" NOT NULL,
  CHECK ((kind = 'late') = (belongs_to IS NOT NULL)),
  PRIMARY KEY (period_id, entry_key)
);

CREATE TABLE core_finance_entry_line (
  period_id text COLLATE "C" NOT NULL,
  entry_key text COLLATE "C" NOT NULL,
  n bigint NOT NULL CHECK (n >= 1),
  heading text COLLATE "C" NOT NULL,
  side text COLLATE "C" NOT NULL CHECK (side IN ('debit', 'credit')),
  amount bigint NOT NULL CHECK (amount > 0),
  tax_code text COLLATE "C",
  tax_country text COLLATE "C",
  method text COLLATE "C",
  category text COLLATE "C",
  PRIMARY KEY (period_id, entry_key, n)
);

CREATE TABLE core_finance_guard (
  expected bigint NOT NULL,
  actual bigint NOT NULL
);

CREATE TABLE core_finance_period (
  id text COLLATE "C" PRIMARY KEY,
  month text COLLATE "C" NOT NULL CHECK (month ~ '^[0-9][0-9][0-9][0-9]-[0-1][0-9]$'),
  start_date date NOT NULL,
  end_date date NOT NULL,
  zone text COLLATE "C" NOT NULL,
  starts bigint NOT NULL,
  ends bigint NOT NULL,
  version bigint NOT NULL CHECK (version >= 1),
  state text COLLATE "C" NOT NULL CHECK (state IN ('closing', 'closed', 'reopened')),
  closed_by text COLLATE "C" NOT NULL,
  closed_at timestamptz NOT NULL,
  entry_count bigint NOT NULL CHECK (entry_count >= 0),
  line_count bigint NOT NULL CHECK (line_count >= 0),
  row_count bigint NOT NULL CHECK (row_count >= 0),
  reopened_by text COLLATE "C",
  reopened_at timestamptz,
  reopen_reason text COLLATE "C" CHECK (reopen_reason IS NULL OR length(reopen_reason) BETWEEN 1 AND 500),
  CHECK (end_date >= start_date),
  CHECK (ends > starts),
  CHECK ((state = 'reopened') = (reopened_by IS NOT NULL AND reopened_at IS NOT NULL AND reopen_reason IS NOT NULL)),
  UNIQUE (month, version)
);

CREATE TABLE core_finance_row (
  period_id text COLLATE "C" NOT NULL,
  report text COLLATE "C" NOT NULL CHECK (report IN ('sales', 'tax', 'refunds', 'payouts', 'owed', 'held', 'unearned', 'members')),
  n bigint NOT NULL CHECK (n >= 1),
  person_id text COLLATE "C",
  name text COLLATE "C",
  email text COLLATE "C",
  data jsonb NOT NULL,
  PRIMARY KEY (period_id, report, n)
);

CREATE TABLE core_idempotency_claim (
  scope text COLLATE "C" NOT NULL,
  idempotency_key text COLLATE "C" NOT NULL,
  operation text COLLATE "C" NOT NULL,
  input_hash text COLLATE "C" NOT NULL,
  claim text COLLATE "C" NOT NULL,
  claimed_at timestamptz NOT NULL,
  PRIMARY KEY (scope, idempotency_key)
);

CREATE TABLE core_idempotency_key (
  scope text COLLATE "C" NOT NULL,
  idempotency_key text COLLATE "C" NOT NULL,
  operation text COLLATE "C" NOT NULL,
  input_hash text COLLATE "C" NOT NULL,
  claim text COLLATE "C" NOT NULL,
  status bigint,
  response text COLLATE "C",
  created_at timestamptz NOT NULL,
  PRIMARY KEY (scope, idempotency_key)
);

CREATE TABLE core_identify_lockout (
  device_id text COLLATE "C" NOT NULL,
  entry text COLLATE "C" NOT NULL CHECK (entry IN ('name', 'code')),
  window_started_at timestamptz NOT NULL,
  failures bigint NOT NULL CHECK (failures >= 0),
  locked_until timestamptz,
  PRIMARY KEY (device_id, entry)
);

CREATE TABLE core_import_key (
  object_type text COLLATE "C" NOT NULL,
  import_key text COLLATE "C" NOT NULL CHECK (length(import_key) BETWEEN 1 AND 200),
  record_id text COLLATE "C" NOT NULL,
  written jsonb NOT NULL,
  imported_at timestamptz NOT NULL,
  imported_by text COLLATE "C" NOT NULL,
  PRIMARY KEY (object_type, import_key)
);

CREATE TABLE core_install (
  key text COLLATE "C" PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_intake_link (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL,
  form_object text COLLATE "C" NOT NULL CHECK (length(form_object) BETWEEN 3 AND 81),
  form_id text COLLATE "C" CHECK (form_id IS NULL OR length(form_id) BETWEEN 1 AND 64),
  record_object text COLLATE "C" CHECK (record_object IS NULL OR length(record_object) BETWEEN 3 AND 81),
  record_id text COLLATE "C" CHECK (record_id IS NULL OR length(record_id) BETWEEN 1 AND 64),
  made_for text COLLATE "C" NOT NULL CHECK (length(made_for) BETWEEN 1 AND 200),
  once_days bigint CHECK (once_days IS NULL OR once_days BETWEEN 1 AND 365),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  submission_id text COLLATE "C",
  used_by text COLLATE "C",
  used_with text COLLATE "C" CHECK (used_with IS NULL OR used_with IN ('email', 'account')),
  created_at timestamptz NOT NULL,
  CHECK ((record_object IS NULL) = (record_id IS NULL)),
  CHECK ((used_at IS NULL) = (submission_id IS NULL)),
  CHECK (used_at IS NOT NULL OR (used_by IS NULL AND used_with IS NULL)),
  CHECK (expires_at > created_at)
);

CREATE TABLE core_intake_link_token (
  token_hash text COLLATE "C" PRIMARY KEY CHECK (length(token_hash) = 64),
  link_id text COLLATE "C" NOT NULL,
  sent_to text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE core_integration_connection (
  id text COLLATE "C" PRIMARY KEY,
  vendor text COLLATE "C" NOT NULL,
  scope text COLLATE "C" NOT NULL CHECK (scope IN ('personal', 'org')),
  owner_user_id text COLLATE "C" NOT NULL,
  title text COLLATE "C" NOT NULL,
  account_label text COLLATE "C",
  sharing_level text COLLATE "C" NOT NULL DEFAULT 'metadata' CHECK (sharing_level IN ('full', 'metadata', 'none')),
  status text COLLATE "C" NOT NULL DEFAULT 'connecting' CHECK (status IN ('connecting', 'active', 'expired', 'error', 'disconnected')),
  error text COLLATE "C",
  resources jsonb NOT NULL DEFAULT '[]'::jsonb,
  sync jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  connected_at timestamptz,
  disconnected_at timestamptz,
  last_sync_at timestamptz
);

CREATE TABLE core_integration_event (
  id text COLLATE "C" PRIMARY KEY,
  source text COLLATE "C" NOT NULL CHECK (source IN ('webhook', 'sync')),
  connection_id text COLLATE "C",
  type text COLLATE "C" NOT NULL,
  external_id text COLLATE "C",
  payload jsonb NOT NULL,
  occurred_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL,
  consumed_at timestamptz
);

CREATE TABLE core_integration_vendor (
  vendor text COLLATE "C" PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  mode text COLLATE "C" CHECK (mode IS NULL OR mode IN ('off', 'optional', 'on')),
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C"
);

CREATE TABLE core_invoice (
  id text COLLATE "C" PRIMARY KEY,
  state text COLLATE "C" NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'issued', 'sent', 'part_paid', 'paid', 'credited', 'void')),
  kind text COLLATE "C" NOT NULL DEFAULT 'standard' CHECK (kind IN ('standard', 'deposit', 'final')),
  number text COLLATE "C",
  number_seq bigint,
  currency text COLLATE "C" NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  tax_mode text COLLATE "C" NOT NULL CHECK (tax_mode IN ('exclusive', 'inclusive')),
  person_id text COLLATE "C",
  organisation_id text COLLATE "C",
  bill_to_name text COLLATE "C",
  bill_to_address text COLLATE "C",
  bill_to_tax_number text COLLATE "C",
  bill_to_email text COLLATE "C",
  site_address text COLLATE "C",
  about_object text COLLATE "C",
  about_id text COLLATE "C",
  title text COLLATE "C",
  notes text COLLATE "C",
  quote_id text COLLATE "C",
  order_id text COLLATE "C",
  payment_terms_days bigint NOT NULL CHECK (payment_terms_days BETWEEN 0 AND 365),
  issued_on date,
  due_on date,
  issued_at timestamptz,
  sent_at timestamptz,
  allow_part_payments boolean NOT NULL DEFAULT false,
  reminders_paused boolean NOT NULL DEFAULT false,
  reminders_paused_reason text COLLATE "C",
  net_total bigint NOT NULL DEFAULT 0 CHECK (net_total >= 0),
  tax_total bigint NOT NULL DEFAULT 0 CHECK (tax_total >= 0),
  total bigint NOT NULL DEFAULT 0 CHECK (total >= 0),
  tax_by_rate jsonb NOT NULL DEFAULT '[]'::jsonb,
  business jsonb,
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C" NOT NULL,
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C" NOT NULL,
  version bigint NOT NULL DEFAULT 0,
  CHECK (total = net_total + tax_total),
  CHECK ((about_object IS NULL) = (about_id IS NULL))
);

CREATE TABLE core_invoice_event (
  seq bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  document_kind text COLLATE "C" NOT NULL CHECK (document_kind IN ('quote', 'invoice', 'credit_note')),
  document_id text COLLATE "C" NOT NULL,
  invoice_id text COLLATE "C",
  event text COLLATE "C" NOT NULL CHECK (event IN ('issued', 'sent', 'payment_applied', 'payment_reversed', 'credited', 'refund_confirmed', 'paid_back', 'voided')),
  payment_id text COLLATE "C",
  method text COLLATE "C",
  amount bigint,
  currency text COLLATE "C",
  at timestamptz NOT NULL,
  by_user text COLLATE "C"
);

CREATE TABLE core_invoice_line (
  id text COLLATE "C" PRIMARY KEY,
  invoice_id text COLLATE "C" NOT NULL,
  "position" bigint NOT NULL CHECK ("position" >= 0),
  description text COLLATE "C" NOT NULL,
  quantity_milli bigint NOT NULL CHECK (quantity_milli BETWEEN 1 AND 10000000),
  unit text COLLATE "C",
  unit_price bigint NOT NULL CHECK (unit_price >= 0),
  tax_key text COLLATE "C",
  tax_label text COLLATE "C",
  tax_rate bigint NOT NULL DEFAULT 0 CHECK (tax_rate BETWEEN 0 AND 10000),
  discount_kind text COLLATE "C" CHECK (discount_kind IS NULL OR discount_kind IN ('amount', 'percent')),
  discount_value bigint,
  discount_reason text COLLATE "C",
  discount bigint NOT NULL DEFAULT 0 CHECK (discount >= 0),
  line_net bigint NOT NULL CHECK (line_net >= 0),
  line_tax bigint NOT NULL CHECK (line_tax >= 0),
  line_total bigint NOT NULL CHECK (line_total >= 0),
  source text COLLATE "C" NOT NULL CHECK (source IN ('record', 'custom', 'deduction')),
  source_object text COLLATE "C",
  source_id text COLLATE "C",
  source_category text COLLATE "C",
  source_price bigint,
  deducts_invoice_id text COLLATE "C",
  created_at timestamptz NOT NULL,
  CHECK (line_total = line_net + line_tax),
  CHECK ((source = 'record') = (source_object IS NOT NULL AND source_id IS NOT NULL)),
  CHECK ((source = 'deduction') = (deducts_invoice_id IS NOT NULL)),
  CHECK ((tax_key IS NULL) = (tax_rate = 0 AND tax_label IS NULL)),
  CHECK ((discount_kind IS NULL) = (discount_value IS NULL))
);

CREATE TABLE core_job_change_suggestion (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL,
  signal text COLLATE "C" NOT NULL CHECK (signal IN ('bounce', 'signature', 'domain')),
  dedupe_key text COLLATE "C" NOT NULL,
  evidence jsonb NOT NULL,
  proposal jsonb NOT NULL,
  status text COLLATE "C" NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'applied', 'dismissed')),
  created_at timestamptz NOT NULL,
  decided_by text COLLATE "C",
  decided_at timestamptz
);

CREATE TABLE core_journey (
  id text COLLATE "C" PRIMARY KEY,
  name text COLLATE "C" NOT NULL,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('service', 'promotional')),
  status text COLLATE "C" NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'live', 'paused', 'archived')),
  owner_id text COLLATE "C",
  draft jsonb NOT NULL,
  draft_rev bigint NOT NULL DEFAULT 0,
  draft_updated_at timestamptz NOT NULL,
  draft_updated_by text COLLATE "C" NOT NULL,
  draft_updated_via text COLLATE "C" NOT NULL DEFAULT 'human',
  draft_ai boolean NOT NULL DEFAULT false,
  current_version_id text COLLATE "C",
  starter text COLLATE "C",
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C" NOT NULL,
  status_at timestamptz,
  status_by text COLLATE "C"
);

CREATE TABLE core_journey_entry (
  id text COLLATE "C" PRIMARY KEY,
  journey_id text COLLATE "C" NOT NULL,
  version_id text COLLATE "C" NOT NULL,
  person_id text COLLATE "C" NOT NULL,
  state text COLLATE "C" NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'waiting', 'held', 'finished', 'stopped')),
  step text COLLATE "C" NOT NULL,
  next_at timestamptz,
  entered_at timestamptz NOT NULL,
  entered_by text COLLATE "C" NOT NULL CHECK (entered_by IN ('signal', 'scan', 'birthday', 'person')),
  entered_by_user text COLLATE "C",
  cause_standing text COLLATE "C" NOT NULL CHECK (cause_standing IN ('person', 'host', 'ai')),
  cause_record text COLLATE "C",
  ended_at timestamptz,
  stopped_by text COLLATE "C",
  stop_reason text COLLATE "C",
  CHECK ((state IN ('finished', 'stopped')) = (ended_at IS NOT NULL))
);

CREATE TABLE core_journey_step_log (
  id text COLLATE "C" PRIMARY KEY,
  entry_id text COLLATE "C" NOT NULL,
  step text COLLATE "C" NOT NULL,
  at timestamptz NOT NULL,
  what text COLLATE "C" NOT NULL CHECK (what IN ('entered', 'sent', 'held', 'skipped', 'waited', 'branch', 'task', 'finished', 'stopped', 'moved')),
  detail jsonb
);

CREATE TABLE core_journey_version (
  id text COLLATE "C" PRIMARY KEY,
  journey_id text COLLATE "C" NOT NULL,
  number bigint NOT NULL CHECK (number >= 1),
  definition jsonb NOT NULL,
  summary text COLLATE "C" NOT NULL,
  hash text COLLATE "C" NOT NULL CHECK (length(hash) = 64),
  draft_rev bigint NOT NULL,
  drafted_by text COLLATE "C" NOT NULL CHECK (drafted_by IN ('person', 'assistant')),
  published_at timestamptz NOT NULL,
  published_by text COLLATE "C" NOT NULL,
  requested_by text COLLATE "C",
  requested_via text COLLATE "C",
  UNIQUE (journey_id, number)
);

CREATE TABLE core_judge_usage (
  day date NOT NULL,
  placement text COLLATE "C" NOT NULL,
  calls bigint NOT NULL DEFAULT 0,
  input_tokens bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, placement)
);

CREATE TABLE core_leave_balance_entry (
  id text COLLATE "C" PRIMARY KEY,
  account_id text COLLATE "C" NOT NULL,
  type_id text COLLATE "C" NOT NULL,
  amount bigint NOT NULL,
  why text COLLATE "C" NOT NULL CHECK (why IN ('set', 'adjust', 'approved', 'cancelled')),
  request_id text COLLATE "C",
  note text COLLATE "C" CHECK (note IS NULL OR length(note) <= 500),
  made_by text COLLATE "C" NOT NULL,
  made_at timestamptz NOT NULL,
  CHECK ((why IN ('approved', 'cancelled')) = (request_id IS NOT NULL))
);

CREATE TABLE core_leave_day (
  request_id text COLLATE "C" NOT NULL,
  date date NOT NULL,
  asked bigint NOT NULL CHECK (asked BETWEEN 0 AND 1440),
  approved bigint CHECK (approved IS NULL OR approved BETWEEN 0 AND 1440),
  PRIMARY KEY (request_id, date)
);

CREATE TABLE core_leave_request (
  id text COLLATE "C" PRIMARY KEY,
  account_id text COLLATE "C" NOT NULL,
  type_id text COLLATE "C" NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  start_time time,
  end_time time,
  zone text COLLATE "C" NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  state text COLLATE "C" NOT NULL CHECK (state IN ('requested', 'approved', 'declined', 'cancelled')),
  note text COLLATE "C" CHECK (note IS NULL OR length(note) <= 500),
  asked_by text COLLATE "C" NOT NULL,
  asked_at timestamptz NOT NULL,
  decided_by text COLLATE "C",
  decided_at timestamptz,
  why text COLLATE "C" CHECK (why IS NULL OR length(why) <= 200),
  updated_at timestamptz NOT NULL,
  CHECK (end_date >= start_date),
  CHECK (ends_at > starts_at),
  CHECK ((start_time IS NULL) = (end_time IS NULL)),
  CHECK (start_time IS NULL OR (end_date = start_date AND end_time > start_time)),
  CHECK (state = 'requested' OR (decided_by IS NOT NULL AND decided_at IS NOT NULL))
);

CREATE TABLE core_leave_type (
  id text COLLATE "C" PRIMARY KEY,
  name text COLLATE "C" NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  unit text COLLATE "C" NOT NULL CHECK (unit IN ('hours', 'days')),
  keeps_balance boolean NOT NULL,
  below_zero text COLLATE "C" NOT NULL CHECK (below_zero IN ('warn', 'refuse')),
  paid boolean NOT NULL,
  active boolean NOT NULL DEFAULT true,
  "position" bigint NOT NULL DEFAULT 0,
  created_by text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  updated_by text COLLATE "C" NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_load_guard (
  expected text COLLATE "C" NOT NULL
);

CREATE TABLE core_location (
  id text COLLATE "C" PRIMARY KEY,
  name text COLLATE "C" NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  short_name text COLLATE "C" CHECK (short_name IS NULL OR length(short_name) BETWEEN 1 AND 16),
  address text COLLATE "C" CHECK (address IS NULL OR length(address) <= 500),
  timezone text COLLATE "C" NOT NULL CHECK (length(timezone) BETWEEN 1 AND 64),
  public boolean NOT NULL DEFAULT true,
  drop_in_price bigint CHECK (drop_in_price IS NULL OR drop_in_price >= 0),
  state text COLLATE "C" NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'closed')),
  notes text COLLATE "C" CHECK (notes IS NULL OR length(notes) <= 5000),
  main boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C",
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C"
);

CREATE TABLE core_media (
  id text COLLATE "C" PRIMARY KEY,
  kind text COLLATE "C" NOT NULL DEFAULT 'image' CHECK (kind IN ('image', 'video', 'file')),
  key text COLLATE "C" UNIQUE,
  name text COLLATE "C" NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  type text COLLATE "C" NOT NULL,
  bytes bigint NOT NULL CHECK (bytes > 0),
  width bigint,
  height bigint,
  alt text COLLATE "C" CHECK (alt IS NULL OR length(alt) <= 500),
  stream_uid text COLLATE "C" UNIQUE,
  state text COLLATE "C",
  state_reason text COLLATE "C" CHECK (state_reason IS NULL OR length(state_reason) <= 200),
  duration double precision,
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C",
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C",
  deleted_at timestamptz,
  deleted_by text COLLATE "C",
  sha256 text COLLATE "C",
  CHECK ((kind = 'image' AND type IN ('image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif') AND key IS NOT NULL AND stream_uid IS NULL AND state IS NULL) OR (kind = 'file' AND type IN ('application/pdf') AND key IS NOT NULL AND stream_uid IS NULL AND state IS NULL) OR (kind = 'video' AND type = 'video/stream' AND key IS NULL AND stream_uid IS NOT NULL AND state IN ('uploading', 'processing', 'ready', 'failed')))
);

CREATE TABLE core_media_caption (
  media_id text COLLATE "C" NOT NULL,
  language text COLLATE "C" NOT NULL CHECK (length(language) BETWEEN 2 AND 35),
  label text COLLATE "C" NOT NULL CHECK (length(label) BETWEEN 1 AND 100),
  generated boolean NOT NULL DEFAULT false,
  state text COLLATE "C" NOT NULL CHECK (state IN ('processing', 'ready', 'failed')),
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C",
  PRIMARY KEY (media_id, language)
);

CREATE TABLE core_memory (
  id text COLLATE "C" PRIMARY KEY,
  user_id text COLLATE "C",
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('personal', 'shortcut', 'style', 'conditional', 'team')),
  text text COLLATE "C" NOT NULL CHECK (length(text) BETWEEN 1 AND 1000),
  condition jsonb,
  condition_label text COLLATE "C",
  status text COLLATE "C" NOT NULL CHECK (status IN ('active', 'proposed', 'paused')),
  source_thread_id text COLLATE "C",
  source_message_seq bigint,
  checked jsonb,
  author_id text COLLATE "C",
  history jsonb,
  active_since timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  CHECK ((kind = 'team') = (user_id IS NULL)),
  CHECK ((kind = 'conditional') = (condition IS NOT NULL))
);

CREATE TABLE core_memory_refs (
  memory_id text COLLATE "C" NOT NULL,
  ref text COLLATE "C" NOT NULL,
  PRIMARY KEY (memory_id, ref)
);

CREATE TABLE core_memory_settings (
  user_id text COLLATE "C" PRIMARY KEY,
  paused boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_meta (
  key text COLLATE "C" PRIMARY KEY,
  value text COLLATE "C" NOT NULL
);

CREATE TABLE core_native_handoff (
  code_hash text COLLATE "C" PRIMARY KEY,
  user_id text COLLATE "C" NOT NULL,
  challenge text COLLATE "C" NOT NULL,
  redirect_uri text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE core_native_sign_in_confirm (
  token_hash text COLLATE "C" PRIMARY KEY,
  user_id text COLLATE "C" NOT NULL,
  redirect_uri text COLLATE "C" NOT NULL,
  challenge text COLLATE "C" NOT NULL,
  state text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE core_note_guard (
  expected bigint NOT NULL,
  actual bigint NOT NULL
);

CREATE TABLE core_note_kind (
  id text COLLATE "C" PRIMARY KEY,
  key text COLLATE "C" UNIQUE CHECK (key IS NULL OR key IN ('note', 'session', 'sensitive', 'from_client')),
  name text COLLATE "C" NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  default_level text COLLATE "C" NOT NULL DEFAULT 'staff' CHECK (default_level IN ('staff', 'coaches', 'sensitive')),
  lowest_level text COLLATE "C" NOT NULL DEFAULT 'staff' CHECK (lowest_level IN ('staff', 'coaches', 'sensitive')),
  sections jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(sections) = 'array'),
  files_allowed boolean NOT NULL DEFAULT false,
  evidence boolean NOT NULL DEFAULT false,
  retention_years bigint CHECK (retention_years IS NULL OR retention_years BETWEEN 1 AND 100),
  active boolean NOT NULL DEFAULT true,
  "position" bigint NOT NULL DEFAULT 0,
  created_by text COLLATE "C",
  created_at timestamptz NOT NULL,
  updated_by text COLLATE "C",
  updated_at timestamptz NOT NULL,
  CHECK ((CASE default_level WHEN 'staff' THEN 0 WHEN 'coaches' THEN 1 ELSE 2 END) >= (CASE lowest_level WHEN 'staff' THEN 0 WHEN 'coaches' THEN 1 ELSE 2 END)),
  CHECK (key IS DISTINCT FROM 'note' OR (default_level = 'staff' AND lowest_level = 'staff' AND (active)))
);

CREATE TABLE core_notification_delivery (
  key text COLLATE "C" PRIMARY KEY,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('notification', 'escalation', 'digest', 'route')),
  channel text COLLATE "C" NOT NULL CHECK (channel IN ('email', 'slack', 'inApp')),
  user_id text COLLATE "C",
  status text COLLATE "C" NOT NULL CHECK (status IN ('sending', 'sent', 'pending', 'failed', 'skipped')),
  detail text COLLATE "C",
  created_at timestamptz NOT NULL
);

CREATE TABLE core_notification_preference (
  user_id text COLLATE "C" PRIMARY KEY,
  channels jsonb NOT NULL DEFAULT '{}'::jsonb,
  digest boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL,
  digest_in_app boolean NOT NULL DEFAULT true
);

CREATE TABLE core_notifications (
  id text COLLATE "C" PRIMARY KEY,
  user_id text COLLATE "C" NOT NULL,
  type text COLLATE "C" NOT NULL,
  title text COLLATE "C" NOT NULL,
  body text COLLATE "C",
  link text COLLATE "C",
  source jsonb NOT NULL DEFAULT '{}'::jsonb,
  dedupe_key text COLLATE "C",
  read_at timestamptz,
  created_at timestamptz NOT NULL,
  human_only boolean NOT NULL DEFAULT false
);

CREATE TABLE core_order (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C",
  email text COLLATE "C" CHECK (email IS NULL OR (email = lower(trim(email)) AND email <> '')),
  currency text COLLATE "C" NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  total bigint NOT NULL CHECK (total >= 0),
  paid bigint NOT NULL DEFAULT 0 CHECK (paid >= 0),
  state text COLLATE "C" NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'part_paid', 'paid', 'cancelled', 'expired', 'refunded')),
  pay text COLLATE "C" NOT NULL DEFAULT 'full' CHECK (pay IN ('full', 'deposit')),
  deposit bigint CHECK (deposit IS NULL OR deposit > 0),
  balance_due_at timestamptz,
  expires_at timestamptz,
  placed_as text COLLATE "C" NOT NULL CHECK (placed_as IN ('customer', 'public', 'staff')),
  provider text COLLATE "C",
  provider_ref text COLLATE "C",
  access_hash text COLLATE "C",
  access_until timestamptz,
  paid_at timestamptz,
  cancelled_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  version bigint NOT NULL DEFAULT 0,
  refunded bigint NOT NULL DEFAULT 0 CHECK (refunded >= 0),
  email_link_hash text COLLATE "C",
  tax_amount bigint NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  tax_refunded bigint NOT NULL DEFAULT 0 CHECK (tax_refunded >= 0),
  tax_country text COLLATE "C",
  subscription_id text COLLATE "C",
  period_start timestamptz,
  period_end timestamptz,
  invoice_ref text COLLATE "C",
  period_flag text COLLATE "C" CHECK (period_flag IS NULL OR period_flag IN ('paid_less', 'paid_more', 'not_as_agreed')),
  provider_paid_at timestamptz,
  channel text COLLATE "C" CHECK (channel IS NULL OR channel IN ('online', 'in_person')),
  discount bigint NOT NULL DEFAULT 0 CHECK (discount >= 0),
  invoice_id text COLLATE "C",
  credited bigint NOT NULL DEFAULT 0 CHECK (credited >= 0),
  CHECK (paid <= total),
  CHECK (pay = 'full' OR (deposit IS NOT NULL AND balance_due_at IS NOT NULL))
);

CREATE TABLE core_order_adjustment (
  id text COLLATE "C" PRIMARY KEY,
  order_id text COLLATE "C" NOT NULL,
  line_id text COLLATE "C",
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('code', 'automatic', 'staff', 'referral', 'prepaid')),
  source_object text COLLATE "C",
  source_id text COLLATE "C",
  given_by text COLLATE "C",
  reason text COLLATE "C",
  percent double precision CHECK (percent IS NULL OR (percent > 0 AND percent <= 100)),
  amount bigint NOT NULL CHECK (amount > 0),
  approval text COLLATE "C",
  created_at timestamptz NOT NULL,
  removed_at timestamptz,
  removed_by text COLLATE "C",
  CHECK (kind <> 'staff' OR given_by IS NOT NULL),
  CHECK ((removed_at IS NULL) = (removed_by IS NULL)),
  CHECK (kind NOT IN ('prepaid') OR (source_object = 'invoice' AND source_id IS NOT NULL))
);

CREATE TABLE core_order_checkout (
  provider text COLLATE "C" NOT NULL,
  ref text COLLATE "C" NOT NULL,
  order_id text COLLATE "C" NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  currency text COLLATE "C" NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('full', 'deposit', 'balance', 'part')),
  created_at timestamptz NOT NULL,
  tax_lines jsonb,
  PRIMARY KEY (provider, ref)
);

CREATE TABLE core_order_delivery (
  order_id text COLLATE "C" PRIMARY KEY,
  line_id text COLLATE "C" NOT NULL UNIQUE,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('post', 'collect', 'here')),
  name text COLLATE "C",
  line1 text COLLATE "C",
  line2 text COLLATE "C",
  city text COLLATE "C",
  region text COLLATE "C",
  postcode text COLLATE "C",
  country text COLLATE "C" CHECK (country IS NULL OR (length(country) = 2 AND country = upper(country))),
  created_at timestamptz NOT NULL,
  erased_at timestamptz,
  price bigint CHECK (price IS NULL OR price >= 0),
  free_over bigint CHECK (free_over IS NULL OR free_over >= 0),
  CHECK (kind = 'post' OR (name IS NULL AND line1 IS NULL AND line2 IS NULL AND city IS NULL AND region IS NULL AND postcode IS NULL AND country IS NULL)),
  CHECK (kind <> 'post' OR erased_at IS NOT NULL OR (name IS NOT NULL AND line1 IS NOT NULL AND country IS NOT NULL))
);

CREATE TABLE core_order_grant (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  order_id text COLLATE "C" NOT NULL,
  line_id text COLLATE "C" NOT NULL,
  code text COLLATE "C" UNIQUE,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id)
);

CREATE TABLE core_order_line (
  id text COLLATE "C" PRIMARY KEY,
  order_id text COLLATE "C" NOT NULL,
  "position" bigint NOT NULL,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  title text COLLATE "C" NOT NULL,
  quantity bigint NOT NULL CHECK (quantity > 0),
  unit_price bigint NOT NULL CHECK (unit_price >= 0),
  line_total bigint NOT NULL CHECK (line_total = unit_price * quantity),
  created_at timestamptz NOT NULL,
  tax_amount bigint NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  tax_code text COLLATE "C",
  line_discount bigint NOT NULL DEFAULT 0 CHECK (line_discount >= 0 AND line_discount <= line_total),
  UNIQUE (order_id, "position")
);

CREATE TABLE core_order_payment (
  provider text COLLATE "C" NOT NULL,
  event_id text COLLATE "C" NOT NULL,
  order_id text COLLATE "C" NOT NULL,
  amount bigint NOT NULL,
  currency text COLLATE "C" NOT NULL,
  outcome text COLLATE "C" NOT NULL CHECK (outcome IN ('applied', 'mismatch', 'late')),
  payment_ref text COLLATE "C",
  received_at timestamptz NOT NULL,
  resolved text COLLATE "C" CHECK (resolved IS NULL OR resolved IN ('honoured', 'refunded')),
  resolved_at timestamptz,
  tax_amount bigint CHECK (tax_amount IS NULL OR tax_amount >= 0),
  tax_country text COLLATE "C",
  invoice_ref text COLLATE "C",
  method text COLLATE "C" NOT NULL DEFAULT 'provider' CHECK (method IN ('provider', 'recorded', 'voucher', 'stored_value')),
  recorded_kind text COLLATE "C" CHECK (recorded_kind IS NULL OR recorded_kind IN ('transfer', 'cash', 'cheque', 'card_machine', 'other')),
  recorded_by text COLLATE "C",
  received_on date,
  reference text COLLATE "C",
  voucher_id text COLLATE "C",
  stored_value_id text COLLATE "C",
  reverses text COLLATE "C",
  reason text COLLATE "C",
  PRIMARY KEY (provider, event_id)
);

CREATE TABLE core_order_refund (
  id text COLLATE "C" PRIMARY KEY,
  order_id text COLLATE "C" NOT NULL,
  provider text COLLATE "C" NOT NULL,
  payment_ref text COLLATE "C",
  amount bigint NOT NULL CHECK (amount > 0),
  currency text COLLATE "C" NOT NULL,
  reason text COLLATE "C",
  status text COLLATE "C" NOT NULL CHECK (status IN ('requested', 'confirmed')),
  pending_action_id text COLLATE "C",
  requested_by text COLLATE "C",
  requested_at timestamptz,
  provider_refund_ref text COLLATE "C",
  event_id text COLLATE "C",
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL,
  tax_amount bigint CHECK (tax_amount IS NULL OR tax_amount >= 0),
  reported_tax bigint CHECK (reported_tax IS NULL OR reported_tax >= 0),
  method text COLLATE "C" NOT NULL DEFAULT 'provider' CHECK (method IN ('provider', 'recorded', 'voucher', 'stored_value')),
  recorded_kind text COLLATE "C" CHECK (recorded_kind IS NULL OR recorded_kind IN ('transfer', 'cash', 'cheque', 'card_machine', 'other')),
  reference text COLLATE "C"
);

CREATE TABLE core_organisation (
  id text COLLATE "C" PRIMARY KEY,
  name text COLLATE "C" NOT NULL CHECK (name <> ''),
  website text COLLATE "C",
  industry text COLLATE "C",
  parent_id text COLLATE "C" CHECK (parent_id <> id),
  avatar_key text COLLATE "C",
  owner_id text COLLATE "C",
  description text COLLATE "C",
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C",
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz,
  deleted_by text COLLATE "C",
  merged_into_id text COLLATE "C",
  name_key text COLLATE "C"
);

CREATE TABLE core_organisation_addresses (
  id text COLLATE "C" PRIMARY KEY,
  organisation_id text COLLATE "C" NOT NULL,
  label text COLLATE "C",
  line1 text COLLATE "C",
  line2 text COLLATE "C",
  city text COLLATE "C",
  region text COLLATE "C",
  postal_code text COLLATE "C",
  country text COLLATE "C",
  is_primary boolean NOT NULL DEFAULT false,
  "position" bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL
);

CREATE TABLE core_organisation_domains (
  id text COLLATE "C" PRIMARY KEY,
  organisation_id text COLLATE "C" NOT NULL,
  domain text COLLATE "C" NOT NULL CHECK (domain = lower(trim(domain)) AND domain <> ''),
  is_primary boolean NOT NULL DEFAULT false,
  "position" bigint NOT NULL DEFAULT 0,
  live boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL
);

CREATE TABLE core_outbound_kind (
  tag text COLLATE "C" PRIMARY KEY,
  vendor text COLLATE "C" NOT NULL,
  label text COLLATE "C" NOT NULL,
  auto_approvable boolean NOT NULL DEFAULT false,
  auto_approve boolean NOT NULL DEFAULT false,
  first_seen_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C",
  CHECK ((NOT auto_approve) OR (auto_approvable))
);

CREATE TABLE core_outside_booking (
  ref text COLLATE "C" PRIMARY KEY CHECK (length(ref) BETWEEN 1 AND 600),
  list_id text COLLATE "C" NOT NULL,
  class_ref text COLLATE "C" NOT NULL,
  person_ref text COLLATE "C" NOT NULL,
  state text COLLATE "C" NOT NULL CHECK (state IN ('booked', 'waiting', 'attended', 'late_cancelled', 'no_show', 'cancelled'))
);

CREATE TABLE core_outside_class (
  ref text COLLATE "C" PRIMARY KEY CHECK (length(ref) BETWEEN 1 AND 600),
  list_id text COLLATE "C" NOT NULL,
  class_type_ref text COLLATE "C" NOT NULL,
  title text COLLATE "C" NOT NULL CHECK (length(title) BETWEEN 1 AND 500),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  location_name text COLLATE "C" CHECK (location_name IS NULL OR length(location_name) <= 500),
  staff_ref text COLLATE "C",
  places bigint CHECK (places IS NULL OR places >= 0),
  booked bigint NOT NULL CHECK (booked >= 0),
  waiting bigint NOT NULL CHECK (waiting >= 0),
  cancelled boolean NOT NULL,
  CHECK (ends_at > starts_at)
);

CREATE TABLE core_outside_class_type (
  ref text COLLATE "C" PRIMARY KEY CHECK (length(ref) BETWEEN 1 AND 600),
  list_id text COLLATE "C" NOT NULL,
  name text COLLATE "C" NOT NULL CHECK (length(name) BETWEEN 1 AND 500),
  description text COLLATE "C" CHECK (description IS NULL OR length(description) <= 500),
  active boolean NOT NULL
);

CREATE TABLE core_outside_list (
  id text COLLATE "C" PRIMARY KEY,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('members', 'timetable')),
  source text COLLATE "C" NOT NULL CHECK (source IN ('file')),
  exported_on date NOT NULL,
  loaded_by text COLLATE "C" NOT NULL,
  loaded_at timestamptz NOT NULL,
  row_count bigint NOT NULL DEFAULT 0 CHECK (row_count >= 0),
  refused_count bigint NOT NULL DEFAULT 0 CHECK (refused_count >= 0),
  kept_count bigint NOT NULL DEFAULT 0 CHECK (kept_count >= 0),
  mapping jsonb NOT NULL DEFAULT '{}'::jsonb,
  state text COLLATE "C" NOT NULL DEFAULT 'current' CHECK (state IN ('current', 'replaced', 'removed')),
  ended_at timestamptz,
  told_soon_at timestamptz,
  told_old_at timestamptz,
  CHECK ((state = 'current') = (ended_at IS NULL))
);

CREATE TABLE core_outside_match (
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('person', 'staff')),
  ref text COLLATE "C" NOT NULL,
  why text COLLATE "C" NOT NULL CHECK (why IN ('several_people', 'shared_address', 'no_address')),
  candidates jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(candidates) = 'array'),
  created_at timestamptz NOT NULL,
  PRIMARY KEY (kind, ref)
);

CREATE TABLE core_outside_membership (
  ref text COLLATE "C" PRIMARY KEY CHECK (length(ref) BETWEEN 1 AND 1200),
  list_id text COLLATE "C" NOT NULL,
  person_ref text COLLATE "C" NOT NULL,
  type_ref text COLLATE "C" NOT NULL,
  name text COLLATE "C" NOT NULL CHECK (length(name) BETWEEN 1 AND 500),
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('membership', 'pass')),
  status text COLLATE "C" NOT NULL CHECK (status IN ('live', 'paused', 'ended', 'cancelled')),
  from_date date,
  until_date date,
  uses_total bigint CHECK (uses_total IS NULL OR uses_total >= 0),
  uses_left bigint CHECK (uses_left IS NULL OR uses_left >= 0),
  renews boolean NOT NULL
);

CREATE TABLE core_outside_membership_type (
  ref text COLLATE "C" PRIMARY KEY CHECK (length(ref) BETWEEN 1 AND 600),
  list_id text COLLATE "C" NOT NULL,
  name text COLLATE "C" NOT NULL CHECK (length(name) BETWEEN 1 AND 500),
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('membership', 'pass')),
  active boolean NOT NULL
);

CREATE TABLE core_outside_person (
  ref text COLLATE "C" PRIMARY KEY CHECK (length(ref) BETWEEN 1 AND 600),
  list_id text COLLATE "C" NOT NULL,
  address text COLLATE "C" CHECK (address IS NULL OR (address = lower(trim(address)) AND address <> '')),
  address_folded text COLLATE "C" CHECK ((address IS NULL) = (address_folded IS NULL)),
  given_name text COLLATE "C" CHECK (given_name IS NULL OR length(given_name) <= 500),
  family_name text COLLATE "C" CHECK (family_name IS NULL OR length(family_name) <= 500),
  member_status text COLLATE "C" NOT NULL CHECK (member_status IN ('member', 'not_member', 'suspended', 'expired', 'ended', 'declined')),
  active boolean NOT NULL,
  why_kept text COLLATE "C" NOT NULL CHECK (why_kept IN ('member', 'pass', 'booked', 'staff')),
  person_id text COLLATE "C",
  link_how text COLLATE "C" CHECK (link_how IS NULL OR link_how IN ('address', 'staff')),
  link_by text COLLATE "C",
  link_why text COLLATE "C" CHECK (link_why IS NULL OR length(link_why) <= 500),
  linked_at timestamptz,
  CHECK ((link_how IS NULL) = (linked_at IS NULL)),
  CHECK (link_how IS NOT NULL OR person_id IS NULL),
  CHECK (link_how IS DISTINCT FROM 'address' OR person_id IS NOT NULL),
  CHECK ((link_how IS NOT DISTINCT FROM 'staff') = (link_by IS NOT NULL))
);

CREATE TABLE core_outside_settings (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY CHECK (id = 1),
  source text COLLATE "C" NOT NULL DEFAULT 'file' CHECK (source IN ('file')),
  enabled boolean NOT NULL DEFAULT true,
  member_types jsonb CHECK (member_types IS NULL OR (jsonb_typeof(member_types) = 'array')),
  manage_url text COLLATE "C" CHECK (manage_url IS NULL OR (substr(manage_url, 1, 8) = 'https://' AND length(manage_url) <= 500)),
  book_url text COLLATE "C" CHECK (book_url IS NULL OR (substr(book_url, 1, 8) = 'https://' AND length(book_url) <= 500)),
  largest_age_days bigint NOT NULL DEFAULT 31 CHECK (largest_age_days BETWEEN 1 AND 90),
  mappings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by text COLLATE "C",
  updated_at timestamptz
);

CREATE TABLE core_outside_staff (
  ref text COLLATE "C" PRIMARY KEY CHECK (length(ref) BETWEEN 1 AND 600),
  list_id text COLLATE "C" NOT NULL,
  display_name text COLLATE "C" NOT NULL CHECK (length(display_name) BETWEEN 1 AND 500),
  address text COLLATE "C" CHECK (address IS NULL OR (address = lower(trim(address)) AND address <> '')),
  active boolean NOT NULL,
  user_id text COLLATE "C",
  link_how text COLLATE "C" CHECK (link_how IS NULL OR link_how IN ('address', 'staff')),
  link_by text COLLATE "C",
  link_why text COLLATE "C" CHECK (link_why IS NULL OR length(link_why) <= 500),
  linked_at timestamptz,
  CHECK ((link_how IS NULL) = (linked_at IS NULL)),
  CHECK (link_how IS NOT NULL OR user_id IS NULL),
  CHECK (link_how IS DISTINCT FROM 'address' OR user_id IS NOT NULL),
  CHECK ((link_how IS NOT DISTINCT FROM 'staff') = (link_by IS NOT NULL))
);

CREATE TABLE core_outside_suppressed (
  hash text COLLATE "C" PRIMARY KEY,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('ref', 'address')),
  created_at timestamptz NOT NULL,
  fingerprint text COLLATE "C"
);

CREATE TABLE core_outside_suppressed_erase (
  hash text COLLATE "C" NOT NULL,
  erase_id text COLLATE "C" NOT NULL,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('ref', 'address')),
  suppressed boolean NOT NULL DEFAULT true,
  PRIMARY KEY (hash, erase_id)
);

CREATE TABLE core_outside_unlinked (
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('person', 'staff')),
  hash text COLLATE "C" NOT NULL,
  unlinked_by text COLLATE "C" NOT NULL,
  unlinked_at timestamptz NOT NULL,
  PRIMARY KEY (kind, hash)
);

CREATE TABLE core_party (
  id text COLLATE "C" PRIMARY KEY,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  person_id text COLLATE "C",
  organisation_id text COLLATE "C",
  role text COLLATE "C" NOT NULL CHECK (length(role) BETWEEN 1 AND 40),
  note text COLLATE "C" CHECK (note IS NULL OR length(note) <= 1000),
  added_by text COLLATE "C",
  created_at timestamptz NOT NULL,
  CHECK ((person_id IS NULL) <> (organisation_id IS NULL))
);

CREATE TABLE core_pay_leave_line (
  period_id text COLLATE "C" NOT NULL,
  n bigint NOT NULL,
  account_id text COLLATE "C" NOT NULL,
  name text COLLATE "C" NOT NULL,
  email text COLLATE "C" NOT NULL,
  request_id text COLLATE "C" NOT NULL,
  local_date date NOT NULL,
  type_id text COLLATE "C" NOT NULL,
  type_name text COLLATE "C" NOT NULL,
  paid boolean NOT NULL,
  unit text COLLATE "C" NOT NULL CHECK (unit IN ('hours', 'days')),
  amount bigint NOT NULL CHECK (amount >= 0),
  approved_by text COLLATE "C",
  PRIMARY KEY (period_id, n)
);

CREATE TABLE core_pay_line (
  period_id text COLLATE "C" NOT NULL,
  n bigint NOT NULL,
  account_id text COLLATE "C" NOT NULL,
  name text COLLATE "C" NOT NULL,
  email text COLLATE "C" NOT NULL,
  basis text COLLATE "C" NOT NULL CHECK (basis IN ('by_time', 'by_class')),
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  kind_object text COLLATE "C",
  kind_record text COLLATE "C",
  kind_name text COLLATE "C" NOT NULL,
  title text COLLATE "C" NOT NULL,
  place text COLLATE "C",
  starts bigint NOT NULL,
  ends bigint NOT NULL,
  local_date date NOT NULL,
  local_start text COLLATE "C" NOT NULL,
  local_end text COLLATE "C" NOT NULL,
  shift_minutes bigint NOT NULL CHECK (shift_minutes >= 0),
  before_minutes bigint NOT NULL CHECK (before_minutes >= 0),
  after_minutes bigint NOT NULL CHECK (after_minutes >= 0),
  counted_minutes bigint NOT NULL CHECK (counted_minutes >= 0),
  counted boolean NOT NULL,
  not_worked_reason text COLLATE "C",
  list_taken boolean,
  marked_by text COLLATE "C",
  flagged boolean NOT NULL,
  source text COLLATE "C" NOT NULL DEFAULT 'roster' CHECK (source IN ('roster', 'entry')),
  rostered_minutes bigint CHECK (rostered_minutes IS NULL OR rostered_minutes >= 0),
  recorded_minutes bigint NOT NULL DEFAULT 0 CHECK (recorded_minutes >= 0),
  break_minutes bigint NOT NULL DEFAULT 0 CHECK (break_minutes >= 0),
  entries bigint NOT NULL DEFAULT 0 CHECK (entries >= 0),
  not_recorded boolean NOT NULL DEFAULT false,
  approved_by text COLLATE "C",
  PRIMARY KEY (period_id, n)
);

CREATE TABLE core_pay_period (
  id text COLLATE "C" PRIMARY KEY,
  start_date date NOT NULL,
  end_date date NOT NULL,
  zone text COLLATE "C" NOT NULL,
  starts bigint NOT NULL,
  ends bigint NOT NULL,
  version bigint NOT NULL CHECK (version >= 1),
  state text COLLATE "C" NOT NULL CHECK (state IN ('locking', 'locked', 'reopened')),
  locked_by text COLLATE "C" NOT NULL,
  locked_at timestamptz NOT NULL,
  reopened_by text COLLATE "C",
  reopened_at timestamptz,
  reopen_reason text COLLATE "C" CHECK (reopen_reason IS NULL OR length(reopen_reason) BETWEEN 1 AND 500),
  CHECK (end_date >= start_date),
  CHECK (ends > starts),
  CHECK ((state = 'reopened') = (reopened_by IS NOT NULL AND reopened_at IS NOT NULL AND reopen_reason IS NOT NULL)),
  UNIQUE (start_date, version)
);

CREATE TABLE core_payment_event (
  provider text COLLATE "C" NOT NULL,
  event_id text COLLATE "C" NOT NULL,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('payment', 'refund', 'subscription')),
  connection_id text COLLATE "C",
  payload jsonb NOT NULL,
  received_at timestamptz NOT NULL,
  applied_at timestamptz,
  outcome text COLLATE "C",
  attempts bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (provider, event_id)
);

CREATE TABLE core_payout (
  provider text COLLATE "C" NOT NULL,
  ref text COLLATE "C" NOT NULL,
  amount bigint NOT NULL,
  currency text COLLATE "C" NOT NULL CHECK (currency ~ '^[A-Z][A-Z][A-Z]$'),
  arrival_date date NOT NULL,
  status text COLLATE "C" NOT NULL CHECK (status IN ('paid', 'failed')),
  itemised boolean NOT NULL,
  line_count bigint NOT NULL CHECK (line_count >= 0),
  lines_net bigint NOT NULL,
  unreadable_lines bigint NOT NULL DEFAULT 0 CHECK (unreadable_lines >= 0),
  created_at timestamptz NOT NULL,
  read_at timestamptz NOT NULL,
  PRIMARY KEY (provider, ref)
);

CREATE TABLE core_payout_failure (
  provider text COLLATE "C" NOT NULL,
  payout_ref text COLLATE "C" NOT NULL,
  date date NOT NULL,
  seen_at timestamptz NOT NULL,
  PRIMARY KEY (provider, payout_ref)
);

CREATE TABLE core_payout_line (
  provider text COLLATE "C" NOT NULL,
  ref text COLLATE "C" NOT NULL,
  payout_ref text COLLATE "C" NOT NULL,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('payment', 'refund', 'dispute', 'adjustment', 'fee', 'payout_reversal')),
  amount bigint NOT NULL,
  fee bigint NOT NULL,
  currency text COLLATE "C" NOT NULL,
  payment_ref text COLLATE "C",
  refund_ref text COLLATE "C",
  reversal_of text COLLATE "C",
  occurred_at timestamptz NOT NULL,
  PRIMARY KEY (provider, ref)
);

CREATE TABLE core_payout_sync (
  provider text COLLATE "C" NOT NULL,
  account text COLLATE "C" NOT NULL,
  pass_date date NOT NULL,
  last_ok_date date,
  pending jsonb,
  done boolean NOT NULL,
  since date NOT NULL,
  cursor text COLLATE "C",
  reading jsonb,
  line_cursor text COLLATE "C",
  state text COLLATE "C" NOT NULL CHECK (state IN ('ok', 'unavailable', 'failing')),
  reason text COLLATE "C",
  failures bigint NOT NULL DEFAULT 0 CHECK (failures >= 0),
  next_at timestamptz NOT NULL,
  version bigint NOT NULL CHECK (version >= 1),
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (provider, account)
);

CREATE TABLE core_pending_action (
  id text COLLATE "C" PRIMARY KEY,
  change_set_id text COLLATE "C" NOT NULL,
  operation text COLLATE "C" NOT NULL,
  risk text COLLATE "C" NOT NULL CHECK (risk IN ('read', 'write', 'bulk-write', 'destructive', 'schema', 'extension', 'outbound')),
  input jsonb NOT NULL,
  reason text COLLATE "C" NOT NULL,
  actor text COLLATE "C" NOT NULL CHECK (actor IN ('human', 'assistant', 'mcp', 'automation', 'extension')),
  user_id text COLLATE "C" NOT NULL,
  origin jsonb NOT NULL,
  granted_permissions jsonb,
  bulk_size bigint NOT NULL DEFAULT 1,
  preview jsonb NOT NULL,
  simulated jsonb NOT NULL,
  provisional jsonb NOT NULL DEFAULT '[]'::jsonb,
  depends_on jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text COLLATE "C" NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'applied', 'failed', 'skipped', 'rejected', 'expired')),
  status_reason text COLLATE "C",
  error jsonb,
  bindings jsonb,
  result jsonb,
  request_audit_id text COLLATE "C",
  applied_audit_id text COLLATE "C",
  decided_by text COLLATE "C",
  decided_at timestamptz,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  compacted_at timestamptz,
  summary jsonb,
  connection_id text COLLATE "C",
  facet_key text COLLATE "C",
  gk_action bigint,
  action_kind text COLLATE "C",
  review_source text COLLATE "C" CHECK (review_source IS NULL OR review_source IN ('policy', 'floor', 'always', 'dependency')),
  outbound_check jsonb,
  execution_id text COLLATE "C",
  execution_at timestamptz,
  decided_via text COLLATE "C" CHECK (decided_via IS NULL OR decided_via IN ('tap', 'typed', 'spoken'))
);

CREATE TABLE core_pending_action_records (
  action_id text COLLATE "C" NOT NULL,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  action text COLLATE "C" NOT NULL,
  PRIMARY KEY (action_id, object_type, record_id)
);

CREATE TABLE core_person (
  id text COLLATE "C" PRIMARY KEY,
  given_name text COLLATE "C",
  family_name text COLLATE "C",
  display_name text COLLATE "C" NOT NULL,
  location text COLLATE "C",
  timezone text COLLATE "C",
  social_profiles jsonb NOT NULL DEFAULT '[]'::jsonb,
  avatar_key text COLLATE "C",
  owner_id text COLLATE "C",
  description text COLLATE "C",
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C",
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz,
  deleted_by text COLLATE "C",
  merged_into_id text COLLATE "C",
  name_key text COLLATE "C",
  birth_day bigint CHECK (birth_day IS NULL OR birth_day BETWEEN 1 AND 31),
  birth_month bigint CHECK (CASE WHEN birth_month IS NULL THEN birth_day IS NULL ELSE birth_month BETWEEN 1 AND 12 AND birth_day IS NOT NULL AND birth_day <= CASE WHEN birth_month = 2 THEN 29 WHEN birth_month IN (4, 6, 9, 11) THEN 30 ELSE 31 END END)
);

CREATE TABLE core_person_answer (
  person_id text COLLATE "C" NOT NULL,
  question_key text COLLATE "C" NOT NULL,
  value text COLLATE "C" NOT NULL,
  form_object text COLLATE "C" NOT NULL,
  form_id text COLLATE "C" NOT NULL,
  at timestamptz NOT NULL,
  PRIMARY KEY (person_id, question_key)
);

CREATE TABLE core_person_carer (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL,
  user_id text COLLATE "C" NOT NULL,
  set_by text COLLATE "C" NOT NULL,
  started_at timestamptz NOT NULL,
  ended_at timestamptz,
  ended_by text COLLATE "C"
);

CREATE TABLE core_person_code (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('app', 'card')),
  code_hmac text COLLATE "C",
  label text COLLATE "C",
  issued_by text COLLATE "C",
  secret_enc text COLLATE "C",
  device_session_id text COLLATE "C",
  customer_session_id text COLLATE "C",
  guardian_id text COLLATE "C",
  created_at timestamptz NOT NULL,
  last_used_at timestamptz,
  revoked_at timestamptz,
  revoked_by text COLLATE "C",
  CHECK (kind != 'card' OR (code_hmac IS NOT NULL AND label IS NOT NULL AND issued_by IS NOT NULL AND secret_enc IS NULL AND device_session_id IS NULL AND customer_session_id IS NULL AND guardian_id IS NULL)),
  CHECK (kind != 'app' OR (secret_enc IS NOT NULL AND code_hmac IS NULL AND ((device_session_id IS NULL) != (customer_session_id IS NULL)))),
  CHECK (guardian_id IS NULL OR guardian_id != person_id)
);

CREATE TABLE core_person_emails (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL,
  email text COLLATE "C" NOT NULL CHECK (email = lower(trim(email)) AND email <> ''),
  label text COLLATE "C",
  is_primary boolean NOT NULL DEFAULT false,
  "position" bigint NOT NULL DEFAULT 0,
  live boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL
);

CREATE TABLE core_person_link (
  id text COLLATE "C" PRIMARY KEY,
  kind text COLLATE "C" NOT NULL DEFAULT 'guardian' CHECK (kind IN ('guardian')),
  guardian_id text COLLATE "C" NOT NULL,
  dependant_id text COLLATE "C" NOT NULL,
  note text COLLATE "C",
  created_by text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  ended_at timestamptz,
  ended_by text COLLATE "C",
  end_reason text COLLATE "C",
  CHECK (guardian_id != dependant_id)
);

CREATE TABLE core_person_link_guard (
  guardian_id text COLLATE "C" NOT NULL,
  dependant_id text COLLATE "C" NOT NULL
);

CREATE TABLE core_person_phones (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL,
  number text COLLATE "C" NOT NULL CHECK (number <> ''),
  number_normalised text COLLATE "C" NOT NULL,
  label text COLLATE "C",
  is_primary boolean NOT NULL DEFAULT false,
  "position" bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL
);

CREATE TABLE core_person_pin (
  person_id text COLLATE "C" PRIMARY KEY,
  hash text COLLATE "C" NOT NULL,
  salt text COLLATE "C" NOT NULL,
  iterations bigint NOT NULL,
  set_at timestamptz NOT NULL,
  failed_count bigint NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  failed_since timestamptz,
  disabled_at timestamptz
);

CREATE TABLE core_person_signal (
  person_id text COLLATE "C" NOT NULL,
  signal text COLLATE "C" NOT NULL,
  last_at timestamptz NOT NULL,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  standing text COLLATE "C" NOT NULL CHECK (standing IN ('person', 'customer', 'public', 'default', 'host', 'ai')),
  bulk boolean NOT NULL DEFAULT false,
  PRIMARY KEY (person_id, signal)
);

CREATE TABLE core_person_signature (
  person_id text COLLATE "C" PRIMARY KEY,
  email text COLLATE "C" NOT NULL,
  signature_hash text COLLATE "C" NOT NULL,
  company text COLLATE "C",
  title text COLLATE "C",
  seen_at timestamptz NOT NULL
);

CREATE TABLE core_person_tally (
  person_id text COLLATE "C" NOT NULL,
  signal text COLLATE "C" NOT NULL,
  day date NOT NULL,
  n bigint NOT NULL DEFAULT 0,
  bulk bigint NOT NULL DEFAULT 0 CHECK (bulk >= 0),
  PRIMARY KEY (person_id, signal, day)
);

CREATE TABLE core_phone_check (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL,
  number text COLLATE "C" NOT NULL,
  number_hash text COLLATE "C" NOT NULL,
  how text COLLATE "C" NOT NULL DEFAULT 'code' CHECK (how IN ('code')),
  started_at timestamptz NOT NULL,
  checked_at timestamptz,
  tries bigint NOT NULL DEFAULT 0
);

CREATE TABLE core_practitioner (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL,
  email text COLLATE "C" NOT NULL UNIQUE CHECK (email = lower(trim(email)) AND email <> ''),
  email_verified boolean NOT NULL DEFAULT true CHECK ((email_verified)),
  name text COLLATE "C" NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  discipline text COLLATE "C" NOT NULL CHECK (length(trim(discipline)) BETWEEN 1 AND 80),
  practice_id text COLLATE "C",
  status text COLLATE "C" NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'ended')),
  invited_by text COLLATE "C" NOT NULL,
  invited_at timestamptz NOT NULL,
  activated_at timestamptz,
  ended_at timestamptz,
  ended_by text COLLATE "C",
  ended_reason text COLLATE "C" CHECK (ended_reason IS NULL OR length(ended_reason) <= 500),
  last_sign_in_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  CHECK ((status = 'ended') = (ended_at IS NOT NULL)),
  CHECK (status <> 'active' OR activated_at IS NOT NULL),
  CHECK (status <> 'invited' OR activated_at IS NULL)
);

CREATE TABLE core_practitioner_session (
  id text COLLATE "C" PRIMARY KEY,
  practitioner_id text COLLATE "C" NOT NULL,
  token text COLLATE "C" NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_practitioner_verification (
  id text COLLATE "C" PRIMARY KEY,
  identifier text COLLATE "C" NOT NULL,
  value text COLLATE "C" NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_preview_link (
  token_hash text COLLATE "C" PRIMARY KEY,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  expires_at timestamptz NOT NULL,
  created_by text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE core_product_setup (
  product text COLLATE "C" NOT NULL,
  key text COLLATE "C" NOT NULL,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('start', 'record', 'settings', 'call', 'starter')),
  made jsonb,
  entry_hash text COLLATE "C",
  shipped_hash text COLLATE "C",
  values_hash text COLLATE "C",
  state text COLLATE "C" NOT NULL CHECK (state IN ('new', 'running', 'applied', 'skipped', 'kept', 'failed')),
  reason text COLLATE "C",
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (product, key)
);

CREATE TABLE core_publish_ack (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  version bigint NOT NULL,
  account_id text COLLATE "C" NOT NULL,
  confirmed_at timestamptz NOT NULL,
  how text COLLATE "C" NOT NULL DEFAULT 'self' CHECK (how = 'self'),
  PRIMARY KEY (object_type, record_id, version, account_id)
);

CREATE TABLE core_publish_schedule (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  publish_at timestamptz NOT NULL,
  content jsonb NOT NULL,
  bytes bigint NOT NULL,
  note text COLLATE "C" CHECK (note IS NULL OR length(note) <= 500),
  scheduled_by text COLLATE "C" NOT NULL,
  scheduled_at timestamptz NOT NULL,
  requested_by text COLLATE "C",
  requested_via text COLLATE "C" CHECK (requested_via IS NULL OR requested_via IN ('human', 'assistant', 'mcp', 'automation', 'extension')),
  read_again boolean,
  PRIMARY KEY (object_type, record_id)
);

CREATE TABLE core_publish_version (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  version bigint NOT NULL CHECK (version >= 1),
  content jsonb NOT NULL,
  bytes bigint NOT NULL,
  current boolean NOT NULL DEFAULT false,
  published_at timestamptz NOT NULL,
  published_by text COLLATE "C",
  note text COLLATE "C" CHECK (note IS NULL OR length(note) <= 500),
  requested_by text COLLATE "C",
  requested_via text COLLATE "C" CHECK (requested_via IS NULL OR requested_via IN ('human', 'assistant', 'mcp', 'automation', 'extension')),
  read_again boolean,
  PRIMARY KEY (object_type, record_id, version)
);

CREATE TABLE core_published_media (
  media_id text COLLATE "C" NOT NULL,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  field text COLLATE "C" NOT NULL,
  reach text COLLATE "C" NOT NULL DEFAULT 'all' CHECK (reach IN ('all', 'holders', 'private')),
  PRIMARY KEY (media_id, object_type, record_id, field, reach)
);

CREATE TABLE core_published_text (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  version bigint NOT NULL,
  field text COLLATE "C" NOT NULL,
  section bigint NOT NULL CHECK (section >= 0),
  anchor text COLLATE "C",
  heading text COLLATE "C" NOT NULL DEFAULT '',
  body text COLLATE "C" NOT NULL DEFAULT '',
  UNIQUE (object_type, record_id, field, section)
);

CREATE TABLE core_quote (
  id text COLLATE "C" PRIMARY KEY,
  state text COLLATE "C" NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'sent', 'accepted', 'declined', 'expired', 'withdrawn')),
  number text COLLATE "C",
  number_seq bigint,
  currency text COLLATE "C" NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  tax_mode text COLLATE "C" NOT NULL CHECK (tax_mode IN ('exclusive', 'inclusive')),
  person_id text COLLATE "C",
  organisation_id text COLLATE "C",
  bill_to_name text COLLATE "C",
  bill_to_address text COLLATE "C",
  bill_to_tax_number text COLLATE "C",
  bill_to_email text COLLATE "C",
  site_address text COLLATE "C",
  about_object text COLLATE "C",
  about_id text COLLATE "C",
  title text COLLATE "C",
  notes text COLLATE "C",
  valid_until date,
  deposit_kind text COLLATE "C" NOT NULL DEFAULT 'none' CHECK (deposit_kind IN ('none', 'amount', 'percent')),
  deposit_value bigint,
  net_total bigint NOT NULL DEFAULT 0 CHECK (net_total >= 0),
  tax_total bigint NOT NULL DEFAULT 0 CHECK (tax_total >= 0),
  total bigint NOT NULL DEFAULT 0 CHECK (total >= 0),
  tax_by_rate jsonb NOT NULL DEFAULT '[]'::jsonb,
  replaces_quote_id text COLLATE "C",
  acceptance_id text COLLATE "C",
  sent_at timestamptz,
  accepted_at timestamptz,
  declined_at timestamptz,
  decline_reason text COLLATE "C",
  withdrawn_at timestamptz,
  expired_at timestamptz,
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C" NOT NULL,
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C" NOT NULL,
  version bigint NOT NULL DEFAULT 0,
  token_hash text COLLATE "C" CHECK (token_hash IS NULL OR (length(token_hash) = 64 AND token_hash !~ '^.*[^0-9a-f].*$')),
  CHECK (total = net_total + tax_total),
  CHECK (deposit_kind = 'none' OR deposit_value > 0),
  CHECK (deposit_kind != 'percent' OR deposit_value <= 10000),
  CHECK ((about_object IS NULL) = (about_id IS NULL))
);

CREATE TABLE core_quote_line (
  id text COLLATE "C" PRIMARY KEY,
  quote_id text COLLATE "C" NOT NULL,
  "position" bigint NOT NULL CHECK ("position" >= 0),
  description text COLLATE "C" NOT NULL,
  quantity_milli bigint NOT NULL CHECK (quantity_milli BETWEEN 1 AND 10000000),
  unit text COLLATE "C",
  unit_price bigint NOT NULL CHECK (unit_price >= 0),
  tax_key text COLLATE "C",
  tax_label text COLLATE "C",
  tax_rate bigint NOT NULL DEFAULT 0 CHECK (tax_rate BETWEEN 0 AND 10000),
  discount_kind text COLLATE "C" CHECK (discount_kind IS NULL OR discount_kind IN ('amount', 'percent')),
  discount_value bigint,
  discount_reason text COLLATE "C",
  discount bigint NOT NULL DEFAULT 0 CHECK (discount >= 0),
  line_net bigint NOT NULL CHECK (line_net >= 0),
  line_tax bigint NOT NULL CHECK (line_tax >= 0),
  line_total bigint NOT NULL CHECK (line_total >= 0),
  source text COLLATE "C" NOT NULL CHECK (source IN ('record', 'custom')),
  source_object text COLLATE "C",
  source_id text COLLATE "C",
  source_category text COLLATE "C",
  source_price bigint,
  created_at timestamptz NOT NULL,
  CHECK (line_total = line_net + line_tax),
  CHECK ((source = 'record') = (source_object IS NOT NULL AND source_id IS NOT NULL)),
  CHECK ((tax_key IS NULL) = (tax_rate = 0 AND tax_label IS NULL)),
  CHECK ((discount_kind IS NULL) = (discount_value IS NULL))
);

CREATE TABLE core_record_accept_guard (
  acceptance_id text COLLATE "C" NOT NULL
);

CREATE TABLE core_record_acceptance (
  id text COLLATE "C" PRIMARY KEY,
  object text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  point text COLLATE "C" NOT NULL,
  decision text COLLATE "C" NOT NULL CHECK (decision IN ('accepted', 'declined')),
  fingerprint text COLLATE "C" NOT NULL CHECK (length(fingerprint) = 64),
  snapshot jsonb NOT NULL,
  document_id text COLLATE "C",
  version_id text COLLATE "C",
  person_id text COLLATE "C",
  by text COLLATE "C" NOT NULL CHECK (by IN ('self', 'customer', 'present', 'office')),
  how text COLLATE "C" NOT NULL CHECK (how IN ('typed', 'drawn', 'office')),
  channel text COLLATE "C" NOT NULL CHECK (channel IN ('handover', 'link', 'account', 'office')),
  typed_name text COLLATE "C" CHECK (typed_name IS NULL OR length(typed_name) BETWEEN 1 AND 200),
  signature jsonb,
  note text COLLATE "C" CHECK (note IS NULL OR length(note) <= 2000),
  handover_id text COLLATE "C",
  started_by text COLLATE "C",
  recorded_by text COLLATE "C",
  account_id text COLLATE "C",
  email text COLLATE "C" CHECK (email IS NULL OR length(email) BETWEEN 3 AND 320),
  accepted_at timestamptz NOT NULL,
  erased_at timestamptz,
  CHECK ((channel = 'office') = (by = 'office')),
  CHECK ((channel = 'office') = (how = 'office')),
  CHECK ((channel = 'office') = (version_id IS NULL)),
  CHECK ((version_id IS NULL) = (document_id IS NULL)),
  CHECK (channel != 'office' OR (recorded_by IS NOT NULL AND typed_name IS NULL)),
  CHECK (channel = 'office' OR decision = 'declined' OR typed_name IS NOT NULL OR erased_at IS NOT NULL),
  CHECK ((channel = 'handover') = (handover_id IS NOT NULL)),
  CHECK ((channel = 'handover') = (started_by IS NOT NULL)),
  CHECK (by != 'customer' OR channel = 'handover'),
  CHECK (by != 'present' OR channel = 'handover'),
  CHECK ((how = 'drawn') = (signature IS NOT NULL))
);

CREATE TABLE core_record_copy (
  acceptance_id text COLLATE "C" PRIMARY KEY,
  to_address text COLLATE "C" CHECK (to_address IS NULL OR length(to_address) BETWEEN 3 AND 320),
  state text COLLATE "C" NOT NULL CHECK (state IN ('queued', 'sending', 'sent', 'waiting', 'failed', 'cancelled')),
  send_key text COLLATE "C" NOT NULL CHECK (send_key ILIKE 'agreement-copy:%'),
  attempts bigint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  queued_at timestamptz NOT NULL,
  next_at timestamptz,
  claimed_at timestamptz,
  sent_at timestamptz,
  pending_action_id text COLLATE "C",
  error text COLLATE "C" CHECK (error IS NULL OR length(error) <= 500),
  CHECK (state NOT IN ('queued', 'sending', 'waiting') OR next_at IS NOT NULL),
  CHECK (to_address IS NOT NULL OR state IN ('cancelled', 'sent', 'failed'))
);

CREATE TABLE core_record_file (
  id text COLLATE "C" PRIMARY KEY,
  note_id text COLLATE "C",
  key text COLLATE "C" NOT NULL UNIQUE CHECK (key = 'files/' || id),
  name text COLLATE "C" NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  type text COLLATE "C" NOT NULL CHECK (type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  bytes bigint NOT NULL CHECK (bytes > 0),
  width bigint,
  height bigint,
  sha256 text COLLATE "C" NOT NULL CHECK (length(sha256) = 64),
  uploaded_by text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  attached_at timestamptz,
  CHECK ((note_id IS NULL) = (attached_at IS NULL))
);

CREATE TABLE core_record_file_guard (
  rule text COLLATE "C" NOT NULL,
  ok boolean NOT NULL
);

CREATE TABLE core_record_handover (
  id text COLLATE "C" PRIMARY KEY,
  object text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  point text COLLATE "C" NOT NULL,
  started_by text COLLATE "C" NOT NULL,
  customer_present boolean NOT NULL DEFAULT false,
  person_id text COLLATE "C",
  email text COLLATE "C" CHECK (email IS NULL OR length(email) BETWEEN 3 AND 320),
  started_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  token_hash text COLLATE "C" CHECK (token_hash IS NULL OR length(token_hash) = 64),
  opened_at timestamptz,
  session_hash text COLLATE "C" CHECK (session_hash IS NULL OR length(session_hash) = 64),
  ended_at timestamptz,
  end_reason text COLLATE "C" CHECK (end_reason IN ('accepted', 'declined', 'replaced', 'expired', 'erased')),
  CHECK ((ended_at IS NULL) = (end_reason IS NULL)),
  CHECK (session_hash IS NULL OR opened_at IS NOT NULL)
);

CREATE TABLE core_record_tags (
  tag_id text COLLATE "C" NOT NULL,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id, tag_id)
);

CREATE TABLE core_recurrence_exception (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  field text COLLATE "C" NOT NULL,
  set_by text COLLATE "C" NOT NULL,
  set_at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id, field)
);

CREATE TABLE core_recurrence_guard (
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('occurrence', 'occurrences')),
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  from_date date,
  expected bigint NOT NULL
);

CREATE TABLE core_recurrence_occurrence (
  series_object text COLLATE "C" NOT NULL,
  series_id text COLLATE "C" NOT NULL,
  local_date date NOT NULL,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  edited_at timestamptz,
  created_at timestamptz NOT NULL,
  version bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (series_object, series_id, local_date)
);

CREATE TABLE core_recurrence_series (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  next_run_at timestamptz NOT NULL,
  generated_until date,
  version bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id)
);

CREATE TABLE core_release_cache (
  channel text COLLATE "C" PRIMARY KEY CHECK (channel IN ('stable', 'beta')),
  releases jsonb NOT NULL,
  fetched_at timestamptz NOT NULL
);

CREATE TABLE core_restricted_value (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  field text COLLATE "C" NOT NULL,
  value text COLLATE "C" NOT NULL CHECK (length(value) BETWEEN 1 AND 4000),
  written_at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id, field)
);

CREATE TABLE core_routine (
  id text COLLATE "C" PRIMARY KEY CHECK (id ~ '^rtn_.*$'),
  automation_id text COLLATE "C" NOT NULL UNIQUE,
  owner_user_id text COLLATE "C" NOT NULL,
  name text COLLATE "C" NOT NULL,
  what text COLLATE "C" NOT NULL,
  asked text COLLATE "C",
  asked_at timestamptz,
  definition jsonb NOT NULL,
  draft_id text COLLATE "C" UNIQUE,
  paused_until timestamptz,
  last_delivered_at timestamptz,
  last_error text COLLATE "C",
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_routine_mail (
  id text COLLATE "C" PRIMARY KEY,
  kind text COLLATE "C" NOT NULL,
  message text COLLATE "C" NOT NULL,
  extension_id text COLLATE "C" NOT NULL,
  record_object text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  channel text COLLATE "C" NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'text', 'push')),
  recipient text COLLATE "C" NOT NULL,
  recipient_rule text COLLATE "C" NOT NULL CHECK (recipient_rule IN ('person', 'guardian', 'order')),
  recipient_person_id text COLLATE "C",
  recipient_key text COLLATE "C" NOT NULL,
  about_person_id text COLLATE "C",
  automation_id text COLLATE "C",
  run_id text COLLATE "C",
  trigger_type text COLLATE "C" NOT NULL,
  triggered_by jsonb,
  idempotency_key text COLLATE "C" NOT NULL UNIQUE,
  routine boolean NOT NULL,
  ordinary boolean NOT NULL DEFAULT false,
  claimed_at timestamptz,
  held_reason text COLLATE "C",
  status text COLLATE "C" NOT NULL CHECK (status IN ('off', 'ready', 'sending', 'sent', 'delivered', 'waiting', 'held', 'denied', 'failed', 'stopped', 'expired', 'over_limit', 'no_channel')),
  connection_id text COLLATE "C",
  subject text COLLATE "C",
  body text COLLATE "C",
  calendar jsonb,
  related jsonb,
  sources jsonb,
  pending_action_id text COLLATE "C",
  error text COLLATE "C",
  segments bigint,
  cost_minor bigint,
  provider_ref text COLLATE "C",
  delivered_at timestamptz,
  wait_until timestamptz,
  until_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  form_link text COLLATE "C"
);

CREATE TABLE core_sample_records (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id)
);

CREATE TABLE core_saved_reply (
  id text COLLATE "C" PRIMARY KEY,
  title text COLLATE "C" NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  body text COLLATE "C" NOT NULL CHECK (length(body) BETWEEN 1 AND 10000),
  channels jsonb NOT NULL CHECK (jsonb_array_length(channels) > 0),
  owner_id text COLLATE "C",
  slots jsonb NOT NULL DEFAULT '[]'::jsonb,
  archived_at timestamptz,
  created_by text COLLATE "C",
  updated_by text COLLATE "C",
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  version bigint NOT NULL DEFAULT 0
);

CREATE TABLE core_screen_blob (
  sha256 text COLLATE "C" PRIMARY KEY CHECK (length(sha256) = 64),
  size bigint NOT NULL CHECK (size >= 0),
  object_key text COLLATE "C" NOT NULL UNIQUE CHECK (substr(object_key, 1, 73) = 'screens/' || sha256 || '/' AND length(object_key) = 103 AND substr(object_key, 74, 4) = 'scv_' AND substr(object_key, 78) !~ '^.*[^0-9A-HJKMNP-TV-Z].*$'),
  stored_at timestamptz NOT NULL,
  last_put_at timestamptz NOT NULL
);

CREATE TABLE core_screen_day (
  day date PRIMARY KEY,
  versions bigint NOT NULL DEFAULT 0 CHECK (versions >= 0),
  bytes bigint NOT NULL DEFAULT 0 CHECK (bytes >= 0)
);

CREATE TABLE core_screen_pair_lock (
  user_id text COLLATE "C" PRIMARY KEY,
  bad_codes bigint NOT NULL DEFAULT 0 CHECK (bad_codes >= 0),
  bad_codes_since timestamptz,
  locked_until timestamptz
);

CREATE TABLE core_screen_pairing (
  id text COLLATE "C" PRIMARY KEY,
  code_hash text COLLATE "C" NOT NULL CHECK (length(code_hash) = 64),
  secret_hash text COLLATE "C" NOT NULL CHECK (length(secret_hash) = 64),
  address_key text COLLATE "C" CHECK (address_key IS NULL OR length(address_key) = 64),
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  device_id text COLLATE "C",
  paired_by text COLLATE "C",
  paired_at timestamptz,
  CHECK ((device_id IS NULL) = (paired_at IS NULL) AND (device_id IS NULL) = (paired_by IS NULL))
);

CREATE TABLE core_screen_settings (
  device_id text COLLATE "C" PRIMARY KEY,
  home_view text COLLATE "C" CHECK (home_view IS NULL OR length(home_view) BETWEEN 3 AND 81),
  home_args jsonb CHECK (home_args IS NULL OR (length(CAST(home_args AS text)) <= 4000 AND TRUE AND jsonb_typeof(home_args) = 'object')),
  idle_from time CHECK (idle_from IS NULL OR (idle_from <= '23:59')),
  idle_until time CHECK (idle_until IS NULL OR (idle_until <= '23:59')),
  interval_seconds bigint NOT NULL DEFAULT 15 CHECK (interval_seconds BETWEEN 5 AND 300),
  updated_by text COLLATE "C" NOT NULL,
  updated_at timestamptz NOT NULL,
  CHECK ((home_view IS NULL) = (home_args IS NULL)),
  CHECK ((idle_from IS NULL) = (idle_until IS NULL)),
  CHECK (idle_from IS NULL OR idle_from <> idle_until)
);

CREATE TABLE core_screen_version (
  id text COLLATE "C" PRIMARY KEY,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('web')),
  state text COLLATE "C" NOT NULL CHECK (state IN ('open', 'sealed')),
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C" NOT NULL,
  expires_at timestamptz,
  sealed_at timestamptz,
  sealed_by text COLLATE "C",
  manifest jsonb,
  manifest_sha256 text COLLATE "C",
  entry text COLLATE "C",
  contract text COLLATE "C",
  build_tool text COLLATE "C",
  file_count bigint,
  total_bytes bigint,
  CHECK ((state = 'open' AND expires_at IS NOT NULL AND sealed_at IS NULL AND manifest IS NULL) OR (state = 'sealed' AND expires_at IS NULL AND sealed_at IS NOT NULL AND sealed_by IS NOT NULL AND manifest IS NOT NULL AND manifest_sha256 IS NOT NULL AND entry IS NOT NULL AND contract IS NOT NULL AND build_tool IS NOT NULL AND file_count IS NOT NULL AND total_bytes IS NOT NULL))
);

CREATE TABLE core_screen_version_file (
  version_id text COLLATE "C" NOT NULL,
  path text COLLATE "C" NOT NULL,
  sha256 text COLLATE "C" NOT NULL,
  size bigint NOT NULL CHECK (size >= 0),
  content_type text COLLATE "C" NOT NULL,
  PRIMARY KEY (version_id, path)
);

CREATE TABLE core_screen_version_hold (
  version_id text COLLATE "C" NOT NULL,
  reason text COLLATE "C" NOT NULL,
  until timestamptz,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (version_id, reason)
);

CREATE TABLE core_screen_version_upload (
  version_id text COLLATE "C" NOT NULL,
  sha256 text COLLATE "C" NOT NULL,
  size bigint NOT NULL CHECK (size >= 0),
  received_at timestamptz NOT NULL,
  PRIMARY KEY (version_id, sha256)
);

CREATE TABLE core_search_docs (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  title text COLLATE "C" NOT NULL DEFAULT '',
  body text COLLATE "C" NOT NULL DEFAULT '',
  UNIQUE (object_type, record_id)
);

CREATE TABLE core_sellable_once (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  order_id text COLLATE "C",
  state text COLLATE "C" NOT NULL CHECK (state IN ('held', 'used', 'released')),
  source text COLLATE "C" NOT NULL DEFAULT 'order' CHECK (source IN ('order', 'by_hand')),
  given_by text COLLATE "C",
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_sellable_refund_due (
  id text COLLATE "C" PRIMARY KEY,
  order_id text COLLATE "C" NOT NULL,
  payment_ref text COLLATE "C",
  amount bigint,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  entered text COLLATE "C" NOT NULL,
  reason text COLLATE "C" NOT NULL,
  state text COLLATE "C" NOT NULL DEFAULT 'due' CHECK (state IN ('due', 'asking', 'asked', 'done', 'lapsed', 'skipped')),
  attempt bigint NOT NULL DEFAULT 0,
  note text COLLATE "C",
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_session (
  id text COLLATE "C" PRIMARY KEY,
  user_id text COLLATE "C" NOT NULL,
  token text COLLATE "C" NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  ip_address text COLLATE "C",
  user_agent text COLLATE "C",
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_settings (
  key text COLLATE "C" PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C"
);

CREATE TABLE core_setup (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY CHECK (id = 1),
  status text COLLATE "C" NOT NULL CHECK (status IN ('pending', 'in_progress', 'completed', 'skipped')),
  step text COLLATE "C" NOT NULL DEFAULT 'admin',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C",
  completed_at timestamptz
);

CREATE TABLE core_slug_redirect (
  object_type text COLLATE "C" NOT NULL,
  slug text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (object_type, slug)
);

CREATE TABLE core_staff_away (
  id text COLLATE "C" PRIMARY KEY,
  account_id text COLLATE "C" NOT NULL,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('leave', 'regular', 'other')),
  note text COLLATE "C" CHECK (note IS NULL OR length(note) <= 500),
  starts_at timestamptz,
  ends_at timestamptz,
  weekdays text COLLATE "C",
  start_time time,
  end_time time,
  from_date date,
  until_date date,
  zone text COLLATE "C" NOT NULL,
  set_by text COLLATE "C" NOT NULL,
  set_at timestamptz NOT NULL,
  leave_request text COLLATE "C",
  CHECK (kind != 'regular' OR (weekdays IS NOT NULL AND start_time IS NOT NULL AND end_time IS NOT NULL AND from_date IS NOT NULL AND starts_at IS NULL AND ends_at IS NULL)),
  CHECK (kind = 'regular' OR (starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at > starts_at AND weekdays IS NULL AND start_time IS NULL AND end_time IS NULL)),
  CHECK (until_date IS NULL OR from_date IS NULL OR until_date >= from_date)
);

CREATE TABLE core_staff_feed (
  account_id text COLLATE "C" PRIMARY KEY,
  token_hash text COLLATE "C" NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  tool text COLLATE "C" NOT NULL CHECK (length(tool) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL
);

CREATE TABLE core_staff_guard (
  expected bigint NOT NULL,
  actual bigint NOT NULL
);

CREATE TABLE core_staff_hours (
  id text COLLATE "C" PRIMARY KEY,
  account_id text COLLATE "C" NOT NULL,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('weekly', 'extra')),
  weekdays text COLLATE "C",
  start_time time,
  end_time time,
  from_date date,
  until_date date,
  starts_at timestamptz,
  ends_at timestamptz,
  zone text COLLATE "C" NOT NULL,
  only_for jsonb CHECK (only_for IS NULL OR (jsonb_typeof(only_for) = 'array')),
  set_by text COLLATE "C" NOT NULL,
  set_at timestamptz NOT NULL,
  CHECK (kind != 'weekly' OR (weekdays IS NOT NULL AND start_time IS NOT NULL AND end_time IS NOT NULL AND from_date IS NOT NULL AND starts_at IS NULL AND ends_at IS NULL)),
  CHECK (kind != 'extra' OR (starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at > starts_at AND weekdays IS NULL AND start_time IS NULL AND end_time IS NULL AND from_date IS NULL AND until_date IS NULL)),
  CHECK (until_date IS NULL OR from_date IS NULL OR until_date >= from_date)
);

CREATE TABLE core_staff_not_worked (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  starts bigint NOT NULL,
  reason text COLLATE "C" NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
  marked_by text COLLATE "C" NOT NULL,
  marked_at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id)
);

CREATE TABLE core_staff_offer (
  id text COLLATE "C" PRIMARY KEY,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  from_account text COLLATE "C",
  made_by text COLLATE "C" NOT NULL,
  to_account text COLLATE "C",
  starts bigint NOT NULL,
  kind_object text COLLATE "C",
  kind_record text COLLATE "C",
  state text COLLATE "C" NOT NULL CHECK (state IN ('open', 'taken', 'withdrawn', 'cancelled', 'lapsed')),
  made_at timestamptz NOT NULL,
  taken_by text COLLATE "C",
  taken_at timestamptz,
  ended_at timestamptz,
  ended_by text COLLATE "C",
  why text COLLATE "C" CHECK (why IS NULL OR length(why) <= 200),
  CHECK (state != 'taken' OR (taken_by IS NOT NULL AND taken_at IS NOT NULL)),
  CHECK (state = 'open' OR ended_at IS NOT NULL),
  CHECK (from_account IS NULL OR to_account IS NULL OR to_account != from_account),
  CHECK (from_account IS NULL OR taken_by IS NULL OR taken_by != from_account)
);

CREATE TABLE core_staff_pay_basis (
  account_id text COLLATE "C" NOT NULL,
  from_date date NOT NULL,
  basis text COLLATE "C" NOT NULL CHECK (basis IN ('by_time', 'by_class', 'not_counted')),
  set_by text COLLATE "C" NOT NULL,
  set_at timestamptz NOT NULL,
  PRIMARY KEY (account_id, from_date)
);

CREATE TABLE core_staff_qualification (
  account_id text COLLATE "C" NOT NULL,
  kind_object text COLLATE "C" NOT NULL,
  kind_record text COLLATE "C" NOT NULL,
  set_by text COLLATE "C" NOT NULL,
  set_at timestamptz NOT NULL,
  PRIMARY KEY (account_id, kind_object, kind_record)
);

CREATE TABLE core_staff_run (
  name text COLLATE "C" PRIMARY KEY,
  last_date date NOT NULL
);

CREATE TABLE core_staff_time (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  account_id text COLLATE "C" NOT NULL,
  starts bigint NOT NULL,
  ends bigint NOT NULL,
  margin_before bigint NOT NULL DEFAULT 0,
  margin_after bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (object_type, record_id),
  CHECK (ends > starts)
);

CREATE TABLE core_stock_low (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  crossing text COLLATE "C" NOT NULL,
  since timestamptz NOT NULL,
  told_at timestamptz,
  PRIMARY KEY (object_type, record_id)
);

CREATE TABLE core_stock_movement (
  id text COLLATE "C" PRIMARY KEY,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  place text COLLATE "C" NOT NULL DEFAULT 'default',
  quantity bigint NOT NULL CHECK (quantity <> 0),
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('opening', 'received', 'sold', 'returned', 'written_off', 'counted', 'adjusted', 'used')),
  source_type text COLLATE "C" NOT NULL,
  source_id text COLLATE "C" NOT NULL,
  by_user text COLLATE "C",
  at timestamptz NOT NULL,
  note text COLLATE "C" CHECK (note IS NULL OR length(note) <= 500),
  unit_cost bigint CHECK (unit_cost IS NULL OR unit_cost >= 0),
  CHECK (kind <> 'sold' OR quantity < 0),
  CHECK (kind <> 'opening' OR quantity > 0)
);

CREATE TABLE core_storage_stats (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY CHECK (id = 1),
  size_bytes bigint,
  tables jsonb NOT NULL,
  measured_at timestamptz NOT NULL
);

CREATE TABLE core_subscription (
  id text COLLATE "C" PRIMARY KEY,
  payer_person_id text COLLATE "C",
  holder_person_id text COLLATE "C",
  email text COLLATE "C" CHECK (email IS NULL OR (email = lower(trim(email)) AND email <> '')),
  placed_as text COLLATE "C" NOT NULL CHECK (placed_as IN ('customer', 'public', 'staff')),
  plan_object text COLLATE "C" NOT NULL,
  plan_id text COLLATE "C" NOT NULL,
  plan_title text COLLATE "C" NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  currency text COLLATE "C" NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  "interval" text COLLATE "C" NOT NULL CHECK ("interval" IN ('week', 'month', 'year')),
  tax_code text COLLATE "C",
  state text COLLATE "C" NOT NULL DEFAULT 'incomplete' CHECK (state IN ('incomplete', 'expired', 'trialing', 'active', 'past_due', 'unpaid', 'paused', 'ended')),
  provider text COLLATE "C" NOT NULL,
  provider_ref text COLLATE "C" NOT NULL,
  customer_ref text COLLATE "C",
  trial_end timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  cancel_at timestamptz,
  canceled_at timestamptz,
  ended_at timestamptz,
  end_reason text COLLATE "C",
  action_url text COLLATE "C",
  failing_since timestamptz,
  observed_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  version bigint NOT NULL DEFAULT 0,
  failed_in_row bigint NOT NULL DEFAULT 0 CHECK (failed_in_row >= 0)
);

CREATE TABLE core_subscription_change (
  id text COLLATE "C" PRIMARY KEY,
  subscription_id text COLLATE "C" NOT NULL,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('upgrade', 'downgrade', 'pause')),
  state text COLLATE "C" NOT NULL CHECK (state IN ('requested', 'waiting', 'applied', 'lapsed', 'withdrawn')),
  from_plan_id text COLLATE "C" NOT NULL,
  from_plan_title text COLLATE "C" NOT NULL,
  from_amount bigint NOT NULL CHECK (from_amount > 0),
  to_plan_id text COLLATE "C",
  to_plan_title text COLLATE "C",
  to_amount bigint CHECK (to_amount IS NULL OR to_amount > 0),
  pause_from timestamptz,
  pause_until timestamptz,
  effective_at timestamptz,
  expires_at timestamptz NOT NULL,
  call_outcome text COLLATE "C" CHECK (call_outcome IS NULL OR call_outcome IN ('sent', 'pending', 'unknown', 'refused')),
  call_error text COLLATE "C",
  action_url text COLLATE "C",
  end_outcome text COLLATE "C" CHECK (end_outcome IS NULL OR end_outcome IN ('sent', 'pending', 'unknown', 'refused')),
  end_error text COLLATE "C",
  end_at timestamptz,
  reason text COLLATE "C" NOT NULL,
  requested_by text COLLATE "C" NOT NULL,
  requested_at timestamptz NOT NULL,
  applied_at timestamptz,
  updated_at timestamptz NOT NULL,
  CHECK ((kind = 'pause') = (to_plan_id IS NULL)),
  CHECK (kind <> 'pause' OR pause_until IS NOT NULL)
);

CREATE TABLE core_subscription_checkout (
  id text COLLATE "C" PRIMARY KEY,
  provider text COLLATE "C" NOT NULL,
  ref text COLLATE "C" NOT NULL,
  payer_person_id text COLLATE "C",
  holder_person_id text COLLATE "C",
  email text COLLATE "C" CHECK (email IS NULL OR (email = lower(trim(email)) AND email <> '')),
  placed_as text COLLATE "C" NOT NULL CHECK (placed_as IN ('customer', 'public', 'staff')),
  plan_object text COLLATE "C" NOT NULL,
  plan_id text COLLATE "C" NOT NULL,
  plan_title text COLLATE "C" NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  currency text COLLATE "C" NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  "interval" text COLLATE "C" NOT NULL CHECK ("interval" IN ('week', 'month', 'year')),
  trial_days bigint CHECK (trial_days IS NULL OR trial_days > 0),
  trial_end timestamptz,
  tax_code text COLLATE "C",
  subscription_ref text COLLATE "C",
  created_at timestamptz NOT NULL,
  offer_id text COLLATE "C",
  erased_at timestamptz,
  cooling_off_days bigint CHECK (cooling_off_days IS NULL OR cooling_off_days >= 0),
  CHECK (trial_days IS NULL OR trial_end IS NULL)
);

CREATE TABLE core_subscription_cool_off (
  subscription_id text COLLATE "C" PRIMARY KEY,
  holder_person_id text COLLATE "C",
  asked_by text COLLATE "C" NOT NULL CHECK (asked_by IN ('payer', 'staff')),
  asked_by_user text COLLATE "C",
  days bigint NOT NULL CHECK (days > 0),
  window_ends_at timestamptz NOT NULL,
  state text COLLATE "C" NOT NULL CHECK (state IN ('asked', 'ended', 'lapsed')),
  call_outcome text COLLATE "C" CHECK (call_outcome IS NULL OR call_outcome IN ('sent', 'pending', 'unknown', 'refused')),
  asked_at timestamptz NOT NULL,
  deadline_at timestamptz NOT NULL,
  last_asked_at timestamptz NOT NULL,
  ask_count bigint NOT NULL DEFAULT 1 CHECK (ask_count >= 1),
  ended_at timestamptz,
  finished boolean NOT NULL DEFAULT false,
  finish_state text COLLATE "C" CHECK (finish_state IS NULL OR finish_state IN ('asked', 'sent', 'pending', 'unknown', 'stuck')),
  finish_asked_at timestamptz,
  owed_from timestamptz,
  owed_to timestamptz,
  lapsed_because text COLLATE "C" CHECK (lapsed_because IS NULL OR lapsed_because IN ('deadline', 'action', 'end_time', 'used')),
  told_at timestamptz,
  release_left boolean NOT NULL DEFAULT false,
  released_count bigint NOT NULL DEFAULT 0 CHECK (released_count >= 0),
  release_stopped boolean NOT NULL DEFAULT false,
  release_failures bigint NOT NULL DEFAULT 0 CHECK (release_failures >= 0),
  mail_state text COLLATE "C" CHECK (mail_state IS NULL OR mail_state IN ('due', 'sending', 'sent', 'pending', 'failed')),
  mail_claimed_at timestamptz,
  mail_tries bigint NOT NULL DEFAULT 0 CHECK (mail_tries >= 0),
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_subscription_cool_off_action (
  subscription_id text COLLATE "C" NOT NULL,
  action_id text COLLATE "C" NOT NULL,
  ask bigint NOT NULL CHECK (ask >= 1),
  created_at timestamptz NOT NULL,
  PRIMARY KEY (subscription_id, action_id)
);

CREATE TABLE core_subscription_grant (
  subscription_id text COLLATE "C" PRIMARY KEY,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE core_subscription_offer (
  id text COLLATE "C" PRIMARY KEY,
  plan_object text COLLATE "C" NOT NULL,
  plan_id text COLLATE "C" NOT NULL,
  email text COLLATE "C" NOT NULL CHECK (email = lower(trim(email)) AND email <> ''),
  person_id text COLLATE "C",
  free_until timestamptz NOT NULL,
  reference text COLLATE "C",
  imported_by text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  checkout_id text COLLATE "C",
  checkout_ref text COLLATE "C",
  checkout_url text COLLATE "C",
  held_until timestamptz,
  subscription_id text COLLATE "C",
  taken_at timestamptz,
  charged_from_start boolean NOT NULL DEFAULT false,
  withdrawn_at timestamptz,
  withdrawn_by text COLLATE "C",
  withdraw_reason text COLLATE "C",
  reissued_as text COLLATE "C",
  version bigint NOT NULL DEFAULT 0
);

CREATE TABLE core_subscription_trial (
  checkout_id text COLLATE "C" PRIMARY KEY,
  holder_person_id text COLLATE "C" NOT NULL,
  plan_object text COLLATE "C" NOT NULL,
  plan_id text COLLATE "C" NOT NULL,
  url text COLLATE "C" NOT NULL,
  checkout_ref text COLLATE "C" NOT NULL,
  opened_by text COLLATE "C" NOT NULL,
  amount bigint NOT NULL,
  trial_days bigint NOT NULL CHECK (trial_days > 0),
  held_until timestamptz NOT NULL,
  used_at timestamptz,
  released_at timestamptz,
  created_at timestamptz NOT NULL
);

CREATE TABLE core_suggested_contact (
  email text COLLATE "C" PRIMARY KEY,
  domain text COLLATE "C" NOT NULL,
  name text COLLATE "C",
  message_count bigint NOT NULL DEFAULT 0,
  first_seen_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL,
  status text COLLATE "C" NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'added', 'dismissed')),
  person_id text COLLATE "C",
  decided_by text COLLATE "C",
  decided_at timestamptz
);

CREATE TABLE core_support_grants (
  id text COLLATE "C" PRIMARY KEY,
  staff_email text COLLATE "C" NOT NULL,
  reason text COLLATE "C" NOT NULL,
  role text COLLATE "C" NOT NULL CHECK (role IN ('admin', 'member', 'viewer')),
  requested_minutes bigint NOT NULL,
  status text COLLATE "C" NOT NULL CHECK (status IN ('requested', 'approved', 'denied', 'revoked')),
  requested_at timestamptz NOT NULL,
  decided_at timestamptz,
  decided_by text COLLATE "C",
  expires_at timestamptz,
  user_id text COLLATE "C"
);

CREATE TABLE core_sync_item (
  connection_id text COLLATE "C" NOT NULL,
  provider_id text COLLATE "C" NOT NULL,
  external_key text COLLATE "C" NOT NULL,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('email', 'meeting')),
  activity_id text COLLATE "C",
  updated_at timestamptz NOT NULL,
  occurred_at timestamptz,
  PRIMARY KEY (connection_id, provider_id)
);

CREATE TABLE core_tags (
  id text COLLATE "C" PRIMARY KEY,
  name text COLLATE "C" NOT NULL CHECK (name = trim(name) AND name <> ''),
  color text COLLATE "C",
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C"
);

CREATE TABLE core_task (
  id text COLLATE "C" PRIMARY KEY,
  title text COLLATE "C" NOT NULL CHECK (title <> ''),
  notes text COLLATE "C",
  due_at text COLLATE "C",
  status text COLLATE "C" NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
  completed_at timestamptz,
  completed_by text COLLATE "C",
  assignee_id text COLLATE "C",
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C",
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz,
  deleted_by text COLLATE "C"
);

CREATE TABLE core_task_links (
  task_id text COLLATE "C" NOT NULL,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  PRIMARY KEY (task_id, object_type, record_id)
);

CREATE TABLE core_text_spend (
  month text COLLATE "C" PRIMARY KEY,
  segments bigint NOT NULL DEFAULT 0,
  estimated_minor bigint NOT NULL DEFAULT 0,
  reported_minor bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_thing_time (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  thing_object text COLLATE "C" NOT NULL,
  thing_record text COLLATE "C" NOT NULL,
  starts bigint NOT NULL,
  ends bigint NOT NULL,
  PRIMARY KEY (object_type, record_id, thing_object, thing_record),
  CHECK (ends > starts)
);

CREATE TABLE core_time_entry (
  id text COLLATE "C" PRIMARY KEY,
  account_id text COLLATE "C" NOT NULL,
  starts bigint NOT NULL,
  ends bigint,
  break_minutes bigint NOT NULL DEFAULT 0 CHECK (break_minutes >= 0 AND break_minutes <= 1440),
  zone text COLLATE "C" NOT NULL,
  local_date date NOT NULL,
  against_object text COLLATE "C",
  against_record text COLLATE "C",
  how text COLLATE "C" NOT NULL CHECK (how IN ('clocked', 'entered', 'by_approver')),
  how_why text COLLATE "C" CHECK (how_why IS NULL OR length(how_why) <= 500),
  state text COLLATE "C" NOT NULL CHECK (state IN ('open', 'waiting', 'approved', 'rejected')),
  finish_missing boolean NOT NULL DEFAULT false,
  recorded_starts bigint,
  recorded_ends bigint,
  recorded_break_minutes bigint,
  approved_by text COLLATE "C",
  approved_at timestamptz,
  rejected_why text COLLATE "C" CHECK (rejected_why IS NULL OR length(rejected_why) <= 500),
  note text COLLATE "C" CHECK (note IS NULL OR length(note) <= 500),
  start_key text COLLATE "C" CHECK (start_key IS NULL OR length(start_key) BETWEEN 16 AND 128),
  made_by text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  held text COLLATE "C" CHECK (held IS NULL OR held IN ('person', 'approver')),
  reopened_why text COLLATE "C" CHECK (reopened_why IS NULL OR length(reopened_why) <= 500),
  CHECK ((state = 'open') = (ends IS NULL)),
  CHECK (ends IS NULL OR ends > starts),
  CHECK (ends IS NULL OR break_minutes * 60 < ends - starts),
  CHECK ((against_object IS NULL) = (against_record IS NULL)),
  CHECK ((how = 'by_approver') = (how_why IS NOT NULL)),
  CHECK ((NOT finish_missing) OR state = 'open'),
  CHECK ((recorded_starts IS NULL) = (recorded_ends IS NULL))
);

CREATE TABLE core_transition_history (
  id text COLLATE "C" PRIMARY KEY,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  form text COLLATE "C" NOT NULL DEFAULT 'stages' CHECK (form IN ('stages', 'states')),
  position_id text COLLATE "C" NOT NULL,
  group_id text COLLATE "C",
  position_type text COLLATE "C" NOT NULL,
  entered_at timestamptz NOT NULL,
  left_at timestamptz,
  entered_by text COLLATE "C",
  entered_as text COLLATE "C" NOT NULL DEFAULT 'staff' CHECK (entered_as IN ('staff', 'customer', 'host')),
  CHECK ((form = 'stages' AND position_type IN ('open', 'won', 'lost')) OR (form = 'states' AND position_type IN ('open', 'final')))
);

CREATE TABLE core_update_runs (
  id text COLLATE "C" PRIMARY KEY,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('update', 'rollback')),
  from_version text COLLATE "C",
  to_version text COLLATE "C" NOT NULL,
  status text COLLATE "C" NOT NULL CHECK (status IN ('running', 'succeeded', 'rolled_back', 'failed')),
  step text COLLATE "C",
  bookmark text COLLATE "C",
  bundle_digest text COLLATE "C",
  preflight jsonb,
  error text COLLATE "C",
  started_by text COLLATE "C",
  surface text COLLATE "C" NOT NULL CHECK (surface IN ('ui', 'cli')),
  started_at timestamptz NOT NULL,
  finished_at timestamptz
);

CREATE TABLE core_user (
  id text COLLATE "C" PRIMARY KEY,
  name text COLLATE "C" NOT NULL,
  email text COLLATE "C" NOT NULL UNIQUE,
  email_verified boolean NOT NULL DEFAULT false,
  image text COLLATE "C",
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  role text COLLATE "C" NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member', 'viewer')),
  kind text COLLATE "C" NOT NULL DEFAULT 'human' CHECK (kind IN ('human', 'extension')),
  deactivated_at timestamptz,
  support_grant_id text COLLATE "C",
  pack_role text COLLATE "C",
  granted_permissions jsonb
);

CREATE TABLE core_user_home (
  user_id text COLLATE "C" PRIMARY KEY,
  dashboard_id text COLLATE "C" NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_user_invite (
  id text COLLATE "C" PRIMARY KEY,
  email text COLLATE "C" NOT NULL,
  role text COLLATE "C" NOT NULL CHECK (role IN ('admin', 'member', 'viewer')),
  pack_role text COLLATE "C",
  granted_permissions jsonb,
  invited_by text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  accepted_user_id text COLLATE "C",
  revoked_at timestamptz,
  revoked_by text COLLATE "C"
);

CREATE TABLE core_value_mark (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  field text COLLATE "C" NOT NULL,
  value_hash text COLLATE "C" NOT NULL,
  standing text COLLATE "C" NOT NULL CHECK (standing IN ('person', 'customer', 'public', 'default', 'host', 'ai')),
  by_id text COLLATE "C",
  at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id, field)
);

CREATE TABLE core_verification (
  id text COLLATE "C" PRIMARY KEY,
  identifier text COLLATE "C" NOT NULL,
  value text COLLATE "C" NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_views (
  id text COLLATE "C" PRIMARY KEY,
  user_id text COLLATE "C" NOT NULL,
  object text COLLATE "C" NOT NULL,
  name text COLLATE "C" NOT NULL CHECK (name <> ''),
  spec jsonb NOT NULL,
  "position" bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  shared boolean NOT NULL DEFAULT false
);

CREATE TABLE core_voice_device (
  user_id text COLLATE "C" NOT NULL,
  device_id text COLLATE "C" NOT NULL,
  label text COLLATE "C" NOT NULL,
  mode text COLLATE "C" CHECK (mode IS NULL OR mode IN ('push_to_talk', 'hands_free')),
  last_seen_at timestamptz NOT NULL,
  PRIMARY KEY (user_id, device_id)
);

CREATE TABLE core_voice_prefs (
  user_id text COLLATE "C" PRIMARY KEY,
  voice_id text COLLATE "C" NOT NULL,
  speed double precision NOT NULL DEFAULT 1,
  default_mode text COLLATE "C" NOT NULL CHECK (default_mode IN ('push_to_talk', 'hands_free')),
  read_out text COLLATE "C" NOT NULL DEFAULT 'short' CHECK (read_out IN ('short', 'full')),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_voice_usage (
  day date NOT NULL,
  user_id text COLLATE "C" NOT NULL,
  role text COLLATE "C" NOT NULL,
  provider text COLLATE "C" NOT NULL,
  requests bigint NOT NULL DEFAULT 0,
  audio_seconds double precision NOT NULL DEFAULT 0,
  characters bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (day, user_id, role, provider)
);

CREATE TABLE core_write_guard (
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('claimed', 'claimant', 'series', 'full', 'unmoved', 'held_cap', 'agreements')),
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  expected bigint NOT NULL
);

CREATE TABLE core_written_policy (
  version bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  text text COLLATE "C" NOT NULL,
  hash text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C" NOT NULL
);

CREATE TABLE core_wrong_guess (
  guess_key text COLLATE "C" PRIMARY KEY,
  window_start timestamptz NOT NULL,
  wrong bigint NOT NULL DEFAULT 0 CHECK (wrong >= 0),
  locked_until timestamptz
);

-- Indexes

CREATE UNIQUE INDEX core_tags_name_nocase ON core_tags (lower(name));
CREATE INDEX core_account_user_id_idx ON core_account (user_id);
CREATE INDEX core_accounting_item_post ON core_accounting_item (post_id);
CREATE INDEX core_accounting_match_object ON core_accounting_match (object, object_id);
CREATE UNIQUE INDEX core_accounting_match_open ON core_accounting_match (connection_id, reason, object, object_id) WHERE state = 'open';
CREATE INDEX core_accounting_post_day ON core_accounting_post (carries_date, kind);
CREATE INDEX core_accounting_post_depends ON core_accounting_post (depends_on) WHERE depends_on IS NOT NULL;
CREATE INDEX core_accounting_post_due ON core_accounting_post (connection_id, state, next_attempt_at);
CREATE INDEX core_accounting_post_order ON core_accounting_post (connection_id, state, belongs_date, created_at, id, next_attempt_at);
CREATE INDEX core_activity_conversation_idx ON core_activity (conversation_id, occurred_at, id) WHERE conversation_id IS NOT NULL;
CREATE INDEX core_activity_deleted_idx ON core_activity (deleted_at) WHERE deleted_at IS NOT NULL;
CREATE UNIQUE INDEX core_activity_external_key_idx ON core_activity (external_key) WHERE external_key IS NOT NULL;
CREATE INDEX core_activity_kept_idx ON core_activity (id) WHERE level != 'staff';
CREATE INDEX core_activity_links_record_idx ON core_activity_links (object_type, record_id, activity_id);
CREATE INDEX core_activity_occurred_idx ON core_activity (occurred_at, id);
CREATE INDEX core_activity_thread_idx ON core_activity (thread_key, occurred_at) WHERE thread_key IS NOT NULL;
CREATE INDEX core_activity_type_idx ON core_activity (type);
CREATE UNIQUE INDEX core_adjudication_action_idx ON core_adjudication (action_id);
CREATE INDEX core_adjudication_judged_idx ON core_adjudication (judged_at);
CREATE INDEX core_affiliation_org_idx ON core_affiliation (organisation_id);
CREATE INDEX core_affiliation_person_idx ON core_affiliation (person_id);
CREATE UNIQUE INDEX core_affiliation_primary_uq ON core_affiliation (person_id) WHERE (is_primary) AND deleted_at IS NULL;
CREATE INDEX core_agent_job_refs_ref_idx ON core_agent_job_refs (ref);
CREATE INDEX core_agent_job_state_idx ON core_agent_job (state, created_at);
CREATE INDEX core_agent_job_user_idx ON core_agent_job (user_id, state, created_at);
CREATE INDEX core_agreement_acceptance_agent_idx ON core_agreement_acceptance (agent_person_id) WHERE agent_person_id IS NOT NULL;
CREATE INDEX core_agreement_acceptance_document_idx ON core_agreement_acceptance (document_id, accepted_at);
CREATE INDEX core_agreement_acceptance_erased_idx ON core_agreement_acceptance (erased_at) WHERE erased_at IS NOT NULL;
CREATE INDEX core_agreement_acceptance_person_idx ON core_agreement_acceptance (person_id, document_id, accepted_at);
CREATE INDEX core_agreement_copy_due_idx ON core_agreement_copy (state, next_at);
CREATE INDEX core_agreement_copy_guardian_idx ON core_agreement_copy (guardian_id) WHERE guardian_id IS NOT NULL;
CREATE INDEX core_agreement_copy_scrub_idx ON core_agreement_copy (scrub_due_at) WHERE scrub_due_at IS NOT NULL;
CREATE INDEX core_agreement_desk_session_code_idx ON core_agreement_desk_session (code_hash) WHERE code_hash IS NOT NULL;
CREATE INDEX core_agreement_desk_session_device_idx ON core_agreement_desk_session (device_id, ended_at);
CREATE INDEX core_agreement_desk_session_person_idx ON core_agreement_desk_session (person_id) WHERE person_id IS NOT NULL;
CREATE INDEX core_agreement_desk_session_started_idx ON core_agreement_desk_session (started_by, started_at);
CREATE INDEX core_agreement_desk_session_token_idx ON core_agreement_desk_session (token_hash) WHERE token_hash IS NOT NULL;
CREATE INDEX core_agreement_point_point_idx ON core_agreement_point (point);
CREATE INDEX core_agreement_version_due_idx ON core_agreement_version (effective_from);
CREATE INDEX core_ai_cache_estimate_history_at_idx ON core_ai_cache_estimate_history (at);
CREATE INDEX core_ai_cache_observation_at_idx ON core_ai_cache_observation (at);
CREATE INDEX core_ai_compaction_decision_at_idx ON core_ai_compaction_decision (at);
CREATE INDEX core_allowance_person_idx ON core_allowance (person_id, object_type);
CREATE INDEX core_allowance_use_holder_idx ON core_allowance_use (object_type, record_id, period);
CREATE UNIQUE INDEX core_allowance_use_open_idx ON core_allowance_use (spender_type, spender_id) WHERE returned_at IS NULL;
CREATE INDEX core_allowance_use_person_idx ON core_allowance_use (person_id);
CREATE INDEX core_assignment_rule_object_idx ON core_assignment_rule (object_type, "position");
CREATE INDEX core_assistant_conversation_refs_ref_idx ON core_assistant_conversation_refs (ref);
CREATE INDEX core_assistant_conversation_user_idx ON core_assistant_conversation (user_id, updated_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX core_assistant_thread_refs_ref_idx ON core_assistant_thread_refs (ref);
CREATE INDEX core_audit_actor_idx ON core_audit (actor, at);
CREATE INDEX core_audit_at_idx ON core_audit (at, id);
CREATE INDEX core_audit_changes_audit_idx ON core_audit_changes (audit_id);
CREATE INDEX core_audit_changes_record_idx ON core_audit_changes (object_type, record_id, id);
CREATE INDEX core_audit_operation_idx ON core_audit (operation, at);
CREATE INDEX core_audit_pending_action_idx ON core_audit (pending_action_id) WHERE pending_action_id IS NOT NULL;
CREATE INDEX core_audit_purges_cutoff_idx ON core_audit_purges (cutoff);
CREATE INDEX core_audit_read_counts_user_idx ON core_audit_read_counts (user_id, hour);
CREATE UNIQUE INDEX core_audit_redactions_audit_uq ON core_audit_redactions (audit_id) WHERE audit_id IS NOT NULL;
CREATE UNIQUE INDEX core_audit_redactions_change_uq ON core_audit_redactions (change_id) WHERE change_id IS NOT NULL;
CREATE INDEX core_audit_redactions_record_idx ON core_audit_redactions (object_type, record_id);
CREATE INDEX core_audit_user_idx ON core_audit (user_id, at);
CREATE INDEX core_automation_binding_connection_idx ON core_automation_binding (connection_id) WHERE revoked_at IS NULL;
CREATE INDEX core_automation_counters_hour_idx ON core_automation_counters (hour);
CREATE INDEX core_automation_run_records_run_idx ON core_automation_run_records (run_id);
CREATE INDEX core_automation_runs_automation_idx ON core_automation_runs (automation_id, started_at);
CREATE INDEX core_automation_runs_record_idx ON core_automation_runs (record_object, record_id) WHERE record_id IS NOT NULL;
CREATE INDEX core_automation_runs_root_idx ON core_automation_runs (root_event_id) WHERE root_event_id IS NOT NULL;
CREATE INDEX core_automation_runs_started_idx ON core_automation_runs (started_at);
CREATE INDEX core_automation_runs_status_idx ON core_automation_runs (status, started_at);
CREATE INDEX core_automation_runs_test_idx ON core_automation_runs (automation_id, started_at) WHERE (test);
CREATE UNIQUE INDEX core_automation_runs_workflow_idx ON core_automation_runs (workflow_id) WHERE workflow_id IS NOT NULL;
CREATE INDEX core_automations_extension_idx ON core_automations (extension_id);
CREATE INDEX core_automations_owner_idx ON core_automations (owner_user_id) WHERE owner_user_id IS NOT NULL;
CREATE INDEX core_automations_trigger_idx ON core_automations (trigger_type, trigger_object) WHERE (enabled) AND paused_reason IS NULL AND removed_at IS NULL;
CREATE INDEX core_billable_claim_invoice_idx ON core_billable_claim (invoice_id);
CREATE INDEX core_billable_claim_of_idx ON core_billable_claim (of_object, of_id);
CREATE INDEX core_blob_deletion_due_idx ON core_blob_deletion (attempts, queued_at);
CREATE INDEX core_build_change_draft ON core_build_change (draft_id, seq);
CREATE INDEX core_build_change_version ON core_build_change (version_id, seq);
CREATE INDEX core_build_would_send_at ON core_build_would_send (at);
CREATE INDEX core_capacity_claim_for_idx ON core_capacity_claim (for_type, for_id);
CREATE INDEX core_capacity_claim_record_idx ON core_capacity_claim (object_type, record_id, state);
CREATE INDEX core_capacity_claim_waitlist_idx ON core_capacity_claim (for_type, state, object_type, record_id) WHERE for_type = 'waitlist';
CREATE INDEX core_capacity_pool_idx ON core_capacity (pool_object_type, pool_record_id);
CREATE INDEX core_change_set_session_idx ON core_change_set (session_id, state, created_at);
CREATE INDEX core_change_set_state_idx ON core_change_set (state, created_at);
CREATE INDEX core_change_set_user_idx ON core_change_set (user_id, created_at);
CREATE INDEX core_checklist_name ON core_checklist (active, name);
CREATE INDEX core_checklist_note_run ON core_checklist_note (run_id, written_at);
CREATE INDEX core_checklist_run_account ON core_checklist_run (account_id, opens);
CREATE INDEX core_checklist_run_open ON core_checklist_run (closes) WHERE state = 'open';
CREATE INDEX core_checklist_run_opens ON core_checklist_run (opens);
CREATE INDEX core_checklist_run_template ON core_checklist_run (checklist_id, opens);
CREATE INDEX core_checklist_scheduled ON core_checklist (active) WHERE days IS NOT NULL;
CREATE INDEX core_checklist_tick_run ON core_checklist_tick (run_id, "position", ticked_at, id);
CREATE INDEX core_connected_app_grant_idx ON core_connected_app (grant_id);
CREATE INDEX core_connected_app_user_idx ON core_connected_app (user_id, created_at);
CREATE INDEX core_contact_choice_person_idx ON core_contact_choice (person_id, channel, scope, at);
CREATE INDEX core_contact_stop_token_person_idx ON core_contact_stop_token (person_id);
CREATE INDEX core_conversation_about_idx ON core_conversation (about_object, about_id) WHERE about_id IS NOT NULL;
CREATE INDEX core_conversation_activity_idx ON core_conversation ((coalesce(last_inbound_at, opened_at)), id);
CREATE INDEX core_conversation_assignee_idx ON core_conversation (assignee_id, status);
CREATE INDEX core_conversation_person_idx ON core_conversation (person_id, last_inbound_at) WHERE person_id IS NOT NULL;
CREATE INDEX core_conversation_sender_idx ON core_conversation (sender_hash) WHERE sender_hash IS NOT NULL;
CREATE INDEX core_conversation_status_due_idx ON core_conversation (status, reply_due_at);
CREATE INDEX core_credit_note_invoice_idx ON core_credit_note (invoice_id);
CREATE INDEX core_credit_note_line_note_idx ON core_credit_note_line (credit_note_id, "position");
CREATE INDEX core_credit_note_line_tax_idx ON core_credit_note_line (tax_key) WHERE tax_key IS NOT NULL;
CREATE UNIQUE INDEX core_credit_note_number_uq ON core_credit_note (number_seq) WHERE number_seq IS NOT NULL;
CREATE INDEX core_credit_note_refund_note_idx ON core_credit_note_refund (credit_note_id);
CREATE INDEX core_credit_note_refund_open_idx ON core_credit_note_refund (created_at) WHERE method = 'provider' AND confirmed_at IS NULL;
CREATE INDEX core_credit_note_refund_order_idx ON core_credit_note_refund (order_id, payment_ref);
CREATE INDEX core_customer_email_change_customer_idx ON core_customer_email_change (customer_id, created_at);
CREATE INDEX core_customer_email_change_mailbox_idx ON core_customer_email_change (new_mailbox, created_at);
CREATE UNIQUE INDEX core_customer_email_change_open_uq ON core_customer_email_change (customer_id) WHERE confirmed_at IS NULL AND ended_at IS NULL;
CREATE UNIQUE INDEX core_customer_person_uq ON core_customer (person_id) WHERE person_id IS NOT NULL;
CREATE INDEX core_customer_session_customer_idx ON core_customer_session (customer_id);
CREATE INDEX core_customer_verification_identifier_idx ON core_customer_verification (identifier);
CREATE INDEX core_dashboards_owner_idx ON core_dashboards (owner_id, title);
CREATE INDEX core_dashboards_shared_idx ON core_dashboards (title) WHERE (shared);
CREATE INDEX core_demo_records_position ON core_demo_records (dataset, "position");
CREATE INDEX core_device_credential_idx ON core_device (credential_hash) WHERE credential_hash IS NOT NULL;
CREATE INDEX core_device_enrol_idx ON core_device (enrol_code_hash) WHERE enrol_code_hash IS NOT NULL;
CREATE INDEX core_device_list_idx ON core_device (revoked_at, enrolled_at);
CREATE INDEX core_device_pending_idx ON core_device (pending_credential_hash) WHERE pending_credential_hash IS NOT NULL;
CREATE INDEX core_device_previous_idx ON core_device (previous_credential_hash) WHERE previous_credential_hash IS NOT NULL;
CREATE UNIQUE INDEX core_device_session_access_uq ON core_device_session (access_hash);
CREATE INDEX core_device_session_customer_idx ON core_device_session (customer_id);
CREATE INDEX core_device_session_user_idx ON core_device_session (user_id);
CREATE INDEX core_discount_use_code_idx ON core_discount_use (code_object, code_id, state) WHERE code_id IS NOT NULL;
CREATE INDEX core_discount_use_discount_idx ON core_discount_use (discount_object, discount_id, state);
CREATE INDEX core_discount_use_order_idx ON core_discount_use (order_id);
CREATE INDEX core_discount_use_person_idx ON core_discount_use (person_id, discount_object, discount_id) WHERE person_id IS NOT NULL;
CREATE INDEX core_duplicate_pair_b_idx ON core_duplicate_pair (object, b_id);
CREATE INDEX core_duplicate_pair_status_idx ON core_duplicate_pair (object, status, a_id, b_id);
CREATE INDEX core_embedding_queue_at_idx ON core_embedding_queue (attempts, queued_at);
CREATE INDEX core_erase_request_customer_idx ON core_erase_request (customer_id);
CREATE INDEX core_erase_request_due_idx ON core_erase_request (status, due_at);
CREATE UNIQUE INDEX core_erase_request_open_uq ON core_erase_request (person_id) WHERE status = 'open';
CREATE UNIQUE INDEX core_extension_fields_column_uq ON core_extension_fields (table_name, column_name) WHERE column_name IS NOT NULL;
CREATE UNIQUE INDEX core_extension_fields_name_uq ON core_extension_fields (object, name);
CREATE INDEX core_extension_runs_ext_idx ON core_extension_runs (extension_id, started_at);
CREATE INDEX core_extension_runs_outcome_idx ON core_extension_runs (outcome, started_at);
CREATE INDEX core_finance_counted_period ON core_finance_counted (period_id);
CREATE UNIQUE INDEX core_finance_entry_n ON core_finance_entry (period_id, n);
CREATE UNIQUE INDEX core_finance_period_held ON core_finance_period (month) WHERE state IN ('closing', 'closed');
CREATE INDEX core_finance_period_state ON core_finance_period (state, month);
CREATE INDEX core_finance_row_person ON core_finance_row (person_id) WHERE person_id IS NOT NULL;
CREATE INDEX core_idempotency_claim_claimed_idx ON core_idempotency_claim (claimed_at);
CREATE INDEX core_idempotency_key_created_idx ON core_idempotency_key (created_at);
CREATE INDEX core_import_key_record_idx ON core_import_key (object_type, record_id);
CREATE UNIQUE INDEX core_intake_link_about ON core_intake_link (form_object, (coalesce(form_id, '')), person_id, record_object, record_id) WHERE record_id IS NOT NULL;
CREATE INDEX core_intake_link_person ON core_intake_link (person_id, created_at);
CREATE INDEX core_intake_link_submission ON core_intake_link (submission_id) WHERE submission_id IS NOT NULL;
CREATE INDEX core_intake_link_token_link ON core_intake_link_token (link_id);
CREATE INDEX core_intake_link_token_sent_to ON core_intake_link_token (sent_to);
CREATE INDEX core_integration_connection_owner_idx ON core_integration_connection (owner_user_id, status);
CREATE INDEX core_integration_connection_scope_idx ON core_integration_connection (scope, status);
CREATE INDEX core_integration_connection_vendor_idx ON core_integration_connection (vendor, status);
CREATE INDEX core_integration_event_created_idx ON core_integration_event (created_at);
CREATE UNIQUE INDEX core_integration_event_dedupe_idx ON core_integration_event (source, connection_id, external_id) WHERE external_id IS NOT NULL;
CREATE INDEX core_integration_event_type_idx ON core_integration_event (source, type, id);
CREATE INDEX core_integration_event_unconsumed_idx ON core_integration_event (id) WHERE consumed_at IS NULL;
CREATE INDEX core_invoice_event_document_idx ON core_invoice_event (document_id, seq);
CREATE INDEX core_invoice_line_invoice_idx ON core_invoice_line (invoice_id, "position");
CREATE INDEX core_invoice_line_tax_idx ON core_invoice_line (tax_key) WHERE tax_key IS NOT NULL;
CREATE UNIQUE INDEX core_invoice_number_uq ON core_invoice (number_seq) WHERE number_seq IS NOT NULL;
CREATE INDEX core_invoice_organisation_idx ON core_invoice (organisation_id, created_at) WHERE organisation_id IS NOT NULL;
CREATE INDEX core_invoice_person_idx ON core_invoice (person_id, created_at);
CREATE INDEX core_invoice_quote_idx ON core_invoice (quote_id) WHERE quote_id IS NOT NULL;
CREATE INDEX core_invoice_state_idx ON core_invoice (state, created_at);
CREATE UNIQUE INDEX core_job_change_suggestion_dedupe_idx ON core_job_change_suggestion (person_id, dedupe_key);
CREATE INDEX core_job_change_suggestion_status_idx ON core_job_change_suggestion (status, created_at);
CREATE INDEX core_journey_entry_due_idx ON core_journey_entry (state, next_at);
CREATE INDEX core_journey_entry_journey_idx ON core_journey_entry (journey_id, state, entered_at);
CREATE UNIQUE INDEX core_journey_entry_live_idx ON core_journey_entry (journey_id, person_id) WHERE state IN ('active', 'waiting', 'held');
CREATE INDEX core_journey_entry_person_idx ON core_journey_entry (person_id, journey_id);
CREATE INDEX core_journey_status_idx ON core_journey (status);
CREATE INDEX core_journey_step_log_entry_idx ON core_journey_step_log (entry_id, at);
CREATE INDEX core_leave_balance_entry_account ON core_leave_balance_entry (account_id, type_id);
CREATE UNIQUE INDEX core_leave_balance_entry_request ON core_leave_balance_entry (request_id, why) WHERE request_id IS NOT NULL;
CREATE INDEX core_leave_day_date ON core_leave_day (date);
CREATE INDEX core_leave_request_account ON core_leave_request (account_id, end_date);
CREATE INDEX core_leave_request_dates ON core_leave_request (start_date, end_date);
CREATE INDEX core_leave_request_waiting ON core_leave_request (start_date) WHERE state = 'requested';
CREATE UNIQUE INDEX core_leave_type_name ON core_leave_type ((lower(name)));
CREATE UNIQUE INDEX core_location_main_idx ON core_location (main) WHERE (main);
CREATE UNIQUE INDEX core_location_name_idx ON core_location (lower(name));
CREATE INDEX core_media_deleted_idx ON core_media (deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX core_media_live_idx ON core_media (created_at) WHERE deleted_at IS NULL;
CREATE INDEX core_media_sha256_idx ON core_media (sha256) WHERE deleted_at IS NULL AND sha256 IS NOT NULL;
CREATE INDEX core_memory_refs_ref_idx ON core_memory_refs (ref);
CREATE INDEX core_memory_source_idx ON core_memory (source_thread_id, source_message_seq) WHERE source_thread_id IS NOT NULL;
CREATE INDEX core_memory_team_idx ON core_memory (kind, status) WHERE kind = 'team';
CREATE INDEX core_memory_user_idx ON core_memory (user_id, kind);
CREATE INDEX core_native_sign_in_confirm_expires ON core_native_sign_in_confirm (expires_at);
CREATE UNIQUE INDEX core_note_kind_name_uq ON core_note_kind ((lower(name)));
CREATE INDEX core_notification_delivery_created_idx ON core_notification_delivery (created_at);
CREATE INDEX core_notifications_created_idx ON core_notifications (created_at);
CREATE UNIQUE INDEX core_notifications_dedupe_idx ON core_notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX core_notifications_unread_idx ON core_notifications (user_id) WHERE read_at IS NULL;
CREATE INDEX core_notifications_user_idx ON core_notifications (user_id, created_at);
CREATE UNIQUE INDEX core_order_access_uq ON core_order (access_hash) WHERE access_hash IS NOT NULL;
CREATE INDEX core_order_adjustment_order_idx ON core_order_adjustment (order_id, created_at);
CREATE INDEX core_order_balance_due_idx ON core_order (balance_due_at) WHERE state = 'part_paid';
CREATE INDEX core_order_checkout_order_idx ON core_order_checkout (order_id, created_at);
CREATE INDEX core_order_email_idx ON core_order (email) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX core_order_email_link_uq ON core_order (email_link_hash) WHERE email_link_hash IS NOT NULL;
CREATE INDEX core_order_expiry_idx ON core_order (expires_at) WHERE state = 'pending';
CREATE INDEX core_order_grant_order_idx ON core_order_grant (order_id);
CREATE INDEX core_order_invoice_due_idx ON core_order (balance_due_at) WHERE state = 'pending' AND invoice_id IS NOT NULL;
CREATE UNIQUE INDEX core_order_invoice_id_uq ON core_order (invoice_id) WHERE invoice_id IS NOT NULL;
CREATE UNIQUE INDEX core_order_invoice_uq ON core_order (provider, invoice_ref) WHERE invoice_ref IS NOT NULL;
CREATE INDEX core_order_line_record_idx ON core_order_line (object_type, record_id);
CREATE INDEX core_order_payment_honoured_idx ON core_order_payment (resolved_at) WHERE outcome = 'late' AND resolved = 'honoured';
CREATE INDEX core_order_payment_late_idx ON core_order_payment (received_at) WHERE outcome = 'late' AND resolved IS NULL;
CREATE INDEX core_order_payment_order_idx ON core_order_payment (order_id, received_at);
CREATE INDEX core_order_payment_provider_received_idx ON core_order_payment (received_at) WHERE method = 'provider';
CREATE INDEX core_order_payment_received_idx ON core_order_payment (received_at) WHERE outcome = 'applied';
CREATE INDEX core_order_payment_ref_idx ON core_order_payment (provider, payment_ref) WHERE method = 'provider' AND payment_ref IS NOT NULL;
CREATE UNIQUE INDEX core_order_payment_reverses_uq ON core_order_payment (reverses) WHERE reverses IS NOT NULL;
CREATE INDEX core_order_person_idx ON core_order (person_id, created_at);
CREATE UNIQUE INDEX core_order_provider_ref_uq ON core_order (provider, provider_ref) WHERE provider_ref IS NOT NULL;
CREATE INDEX core_order_refund_confirmed_idx ON core_order_refund (confirmed_at) WHERE status = 'confirmed';
CREATE INDEX core_order_refund_order_idx ON core_order_refund (order_id, created_at);
CREATE UNIQUE INDEX core_order_refund_provider_uq ON core_order_refund (provider, provider_refund_ref) WHERE provider_refund_ref IS NOT NULL;
CREATE INDEX core_order_subscription_idx ON core_order (subscription_id, period_start) WHERE subscription_id IS NOT NULL;
CREATE INDEX core_organisation_addresses_org_idx ON core_organisation_addresses (organisation_id, "position");
CREATE UNIQUE INDEX core_organisation_addresses_primary_uq ON core_organisation_addresses (organisation_id) WHERE (is_primary);
CREATE INDEX core_organisation_created_idx ON core_organisation (created_at) WHERE deleted_at IS NULL;
CREATE INDEX core_organisation_deleted_idx ON core_organisation (deleted_at) WHERE deleted_at IS NOT NULL;
CREATE UNIQUE INDEX core_organisation_domains_live_domain_uq ON core_organisation_domains (domain) WHERE (live);
CREATE UNIQUE INDEX core_organisation_domains_org_domain_uq ON core_organisation_domains (organisation_id, domain);
CREATE INDEX core_organisation_domains_org_idx ON core_organisation_domains (organisation_id, "position");
CREATE UNIQUE INDEX core_organisation_domains_primary_uq ON core_organisation_domains (organisation_id) WHERE (is_primary);
CREATE INDEX core_organisation_merged_into_idx ON core_organisation (merged_into_id) WHERE merged_into_id IS NOT NULL;
CREATE INDEX core_organisation_name_idx ON core_organisation (lower(name), id);
CREATE INDEX core_organisation_name_key_idx ON core_organisation (name_key, id) WHERE deleted_at IS NULL;
CREATE INDEX core_organisation_no_name_key_idx ON core_organisation (id) WHERE name_key IS NULL;
CREATE INDEX core_organisation_owner_idx ON core_organisation (owner_id);
CREATE INDEX core_organisation_parent_idx ON core_organisation (parent_id);
CREATE INDEX core_organisation_updated_idx ON core_organisation (updated_at, id);
CREATE INDEX core_outside_booking_class ON core_outside_booking (class_ref);
CREATE INDEX core_outside_booking_person ON core_outside_booking (person_ref);
CREATE INDEX core_outside_class_staff ON core_outside_class (staff_ref) WHERE staff_ref IS NOT NULL;
CREATE INDEX core_outside_class_starts ON core_outside_class (starts_at);
CREATE UNIQUE INDEX core_outside_list_current ON core_outside_list (kind) WHERE state = 'current';
CREATE INDEX core_outside_list_ended ON core_outside_list (ended_at) WHERE ended_at IS NOT NULL;
CREATE INDEX core_outside_membership_person ON core_outside_membership (person_ref);
CREATE INDEX core_outside_person_address ON core_outside_person (address_folded) WHERE address_folded IS NOT NULL;
CREATE INDEX core_outside_person_person ON core_outside_person (person_id) WHERE person_id IS NOT NULL;
CREATE INDEX core_outside_staff_user ON core_outside_staff (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX core_outside_suppressed_erase_by ON core_outside_suppressed_erase (erase_id);
CREATE INDEX core_party_organisation_idx ON core_party (organisation_id) WHERE organisation_id IS NOT NULL;
CREATE INDEX core_party_person_idx ON core_party (person_id) WHERE person_id IS NOT NULL;
CREATE INDEX core_party_record_idx ON core_party (object_type, record_id, created_at);
CREATE UNIQUE INDEX core_party_unique_idx ON core_party (object_type, record_id, (coalesce(person_id, organisation_id)), role);
CREATE INDEX core_pay_leave_line_account ON core_pay_leave_line (period_id, account_id);
CREATE INDEX core_pay_line_account ON core_pay_line (period_id, account_id);
CREATE UNIQUE INDEX core_pay_period_held ON core_pay_period (start_date) WHERE state IN ('locking', 'locked');
CREATE INDEX core_pay_period_state ON core_pay_period (state, ends, starts);
CREATE INDEX core_payment_event_unapplied_idx ON core_payment_event (received_at) WHERE applied_at IS NULL;
CREATE INDEX core_payout_arrival ON core_payout (arrival_date);
CREATE INDEX core_payout_failure_date ON core_payout_failure (date);
CREATE INDEX core_payout_line_payment ON core_payout_line (provider, payment_ref) WHERE payment_ref IS NOT NULL;
CREATE INDEX core_payout_line_payout ON core_payout_line (provider, payout_ref);
CREATE INDEX core_payout_line_refund ON core_payout_line (provider, refund_ref) WHERE refund_ref IS NOT NULL;
CREATE INDEX core_pending_action_compact_idx ON core_pending_action ((coalesce(decided_at, expires_at))) WHERE compacted_at IS NULL AND status <> 'pending';
CREATE INDEX core_pending_action_execution_idx ON core_pending_action (execution_id) WHERE execution_id IS NOT NULL;
CREATE UNIQUE INDEX core_pending_action_outbound_idx ON core_pending_action (connection_id, facet_key, gk_action) WHERE connection_id IS NOT NULL;
CREATE INDEX core_pending_action_records_record_idx ON core_pending_action_records (object_type, record_id);
CREATE INDEX core_pending_action_set_idx ON core_pending_action (change_set_id, id);
CREATE INDEX core_pending_action_status_idx ON core_pending_action (status, expires_at);
CREATE INDEX core_person_answer_key_idx ON core_person_answer (question_key, value);
CREATE INDEX core_person_birthday_idx ON core_person (birth_month, birth_day, id) WHERE birth_month IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX core_person_carer_live_uq ON core_person_carer (person_id, user_id) WHERE ended_at IS NULL;
CREATE INDEX core_person_carer_user_idx ON core_person_carer (user_id, person_id, ended_at);
CREATE UNIQUE INDEX core_person_code_card_uq ON core_person_code (code_hmac) WHERE kind = 'card' AND revoked_at IS NULL;
CREATE UNIQUE INDEX core_person_code_device_uq ON core_person_code (device_session_id, person_id) WHERE device_session_id IS NOT NULL;
CREATE INDEX core_person_code_guardian ON core_person_code (guardian_id) WHERE guardian_id IS NOT NULL;
CREATE INDEX core_person_code_person ON core_person_code (person_id);
CREATE UNIQUE INDEX core_person_code_session_uq ON core_person_code (customer_session_id, person_id) WHERE customer_session_id IS NOT NULL;
CREATE INDEX core_person_created_idx ON core_person (created_at) WHERE deleted_at IS NULL;
CREATE INDEX core_person_deleted_idx ON core_person (deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX core_person_display_name_idx ON core_person (lower(display_name), id);
CREATE INDEX core_person_display_name_lower_idx ON core_person ((lower(display_name))) WHERE deleted_at IS NULL;
CREATE INDEX core_person_emails_folded_idx ON core_person_emails ((CASE WHEN strpos(email, '+') > 1 AND strpos(email, '+') < strpos(email, '@') THEN substr(email, 1, strpos(email, '+') - 1) || substr(email, strpos(email, '@')) ELSE email END));
CREATE UNIQUE INDEX core_person_emails_live_email_uq ON core_person_emails (email) WHERE (live);
CREATE INDEX core_person_emails_mailbox_idx ON core_person_emails ((CASE WHEN substr(email, strpos(email, '@') + 1) IN ('gmail.com', 'googlemail.com') THEN replace(CASE WHEN strpos(email, '+') > 1 AND strpos(email, '+') < strpos(email, '@') THEN substr(email, 1, strpos(email, '+') - 1) ELSE substr(email, 1, strpos(email, '@') - 1) END, '.', '') || '@gmail.com' ELSE CASE WHEN strpos(email, '+') > 1 AND strpos(email, '+') < strpos(email, '@') THEN substr(email, 1, strpos(email, '+') - 1) || substr(email, strpos(email, '@')) ELSE email END END));
CREATE UNIQUE INDEX core_person_emails_person_email_uq ON core_person_emails (person_id, email);
CREATE INDEX core_person_emails_person_idx ON core_person_emails (person_id, "position");
CREATE UNIQUE INDEX core_person_emails_primary_uq ON core_person_emails (person_id) WHERE (is_primary);
CREATE INDEX core_person_link_dependant_idx ON core_person_link (dependant_id, ended_at);
CREATE UNIQUE INDEX core_person_link_live_uq ON core_person_link (guardian_id, dependant_id, kind) WHERE ended_at IS NULL;
CREATE INDEX core_person_merged_into_idx ON core_person (merged_into_id) WHERE merged_into_id IS NOT NULL;
CREATE INDEX core_person_name_key_idx ON core_person (name_key, id) WHERE deleted_at IS NULL;
CREATE INDEX core_person_no_name_key_idx ON core_person (id) WHERE name_key IS NULL;
CREATE INDEX core_person_owner_idx ON core_person (owner_id);
CREATE INDEX core_person_phones_number_idx ON core_person_phones (number_normalised);
CREATE INDEX core_person_phones_person_idx ON core_person_phones (person_id, "position");
CREATE UNIQUE INDEX core_person_phones_primary_uq ON core_person_phones (person_id) WHERE (is_primary);
CREATE INDEX core_person_signal_scan_idx ON core_person_signal (signal, last_at);
CREATE INDEX core_person_tally_day_idx ON core_person_tally (signal, day);
CREATE INDEX core_person_updated_idx ON core_person (updated_at, id);
CREATE INDEX core_phone_check_number_idx ON core_phone_check (number_hash, started_at);
CREATE INDEX core_phone_check_person_idx ON core_phone_check (person_id, started_at);
CREATE UNIQUE INDEX core_practitioner_person_uq ON core_practitioner (person_id);
CREATE INDEX core_practitioner_session_practitioner_idx ON core_practitioner_session (practitioner_id);
CREATE INDEX core_practitioner_status_idx ON core_practitioner (status, invited_at);
CREATE INDEX core_practitioner_verification_identifier_idx ON core_practitioner_verification (identifier);
CREATE INDEX core_preview_link_expiry_idx ON core_preview_link (expires_at);
CREATE INDEX core_publish_ack_account_idx ON core_publish_ack (account_id);
CREATE INDEX core_publish_schedule_due_idx ON core_publish_schedule (publish_at);
CREATE UNIQUE INDEX core_publish_version_current_idx ON core_publish_version (object_type, record_id) WHERE (current);
CREATE INDEX core_published_media_record_idx ON core_published_media (object_type, record_id);
CREATE INDEX core_quote_expiry_idx ON core_quote (valid_until) WHERE state = 'sent';
CREATE INDEX core_quote_line_quote_idx ON core_quote_line (quote_id, "position");
CREATE INDEX core_quote_line_tax_idx ON core_quote_line (tax_key) WHERE tax_key IS NOT NULL;
CREATE UNIQUE INDEX core_quote_number_uq ON core_quote (number_seq) WHERE number_seq IS NOT NULL;
CREATE INDEX core_quote_organisation_idx ON core_quote (organisation_id, created_at) WHERE organisation_id IS NOT NULL;
CREATE INDEX core_quote_person_idx ON core_quote (person_id, created_at);
CREATE INDEX core_quote_state_idx ON core_quote (state, created_at);
CREATE INDEX core_record_acceptance_person_idx ON core_record_acceptance (person_id) WHERE person_id IS NOT NULL;
CREATE INDEX core_record_acceptance_record_idx ON core_record_acceptance (object, record_id, accepted_at);
CREATE INDEX core_record_copy_due_idx ON core_record_copy (state, next_at);
CREATE INDEX core_record_file_bytes_idx ON core_record_file (bytes);
CREATE INDEX core_record_file_note_idx ON core_record_file (note_id, created_at) WHERE note_id IS NOT NULL;
CREATE INDEX core_record_file_staged_age_idx ON core_record_file (created_at) WHERE note_id IS NULL;
CREATE INDEX core_record_file_staged_idx ON core_record_file (uploaded_by, created_at) WHERE note_id IS NULL;
CREATE INDEX core_record_handover_person_idx ON core_record_handover (person_id) WHERE person_id IS NOT NULL;
CREATE INDEX core_record_handover_record_idx ON core_record_handover (object, record_id, ended_at);
CREATE INDEX core_record_handover_session_idx ON core_record_handover (session_hash) WHERE session_hash IS NOT NULL;
CREATE INDEX core_record_handover_token_idx ON core_record_handover (token_hash) WHERE token_hash IS NOT NULL;
CREATE INDEX core_record_tags_tag_idx ON core_record_tags (tag_id, object_type);
CREATE UNIQUE INDEX core_recurrence_occurrence_record_idx ON core_recurrence_occurrence (object_type, record_id);
CREATE INDEX core_recurrence_series_due_idx ON core_recurrence_series (next_run_at);
CREATE INDEX core_routine_mail_about_idx ON core_routine_mail (about_person_id) WHERE about_person_id IS NOT NULL;
CREATE INDEX core_routine_mail_claimed_idx ON core_routine_mail (claimed_at) WHERE claimed_at IS NOT NULL;
CREATE INDEX core_routine_mail_created_idx ON core_routine_mail (created_at);
CREATE INDEX core_routine_mail_kind_idx ON core_routine_mail (kind, created_at);
CREATE INDEX core_routine_mail_pending_idx ON core_routine_mail (pending_action_id) WHERE pending_action_id IS NOT NULL;
CREATE INDEX core_routine_mail_person_idx ON core_routine_mail (recipient_person_id) WHERE recipient_person_id IS NOT NULL;
CREATE INDEX core_routine_mail_recipient_idx ON core_routine_mail (recipient_key, claimed_at);
CREATE INDEX core_routine_mail_record_idx ON core_routine_mail (record_object, record_id);
CREATE INDEX core_routine_mail_texts_idx ON core_routine_mail (status, updated_at) WHERE channel = 'text' AND status IN ('ready', 'held');
CREATE INDEX core_routine_mail_texts_sending_idx ON core_routine_mail (updated_at) WHERE channel = 'text' AND status = 'sending';
CREATE INDEX core_routine_mail_wait_idx ON core_routine_mail (wait_until) WHERE status = 'waiting' AND wait_until IS NOT NULL;
CREATE INDEX core_routine_owner_idx ON core_routine (owner_user_id, created_at);
CREATE INDEX core_saved_reply_owner_idx ON core_saved_reply (owner_id) WHERE owner_id IS NOT NULL;
CREATE INDEX core_saved_reply_title_idx ON core_saved_reply (lower(title), id);
CREATE INDEX core_screen_blob_stored ON core_screen_blob (stored_at);
CREATE INDEX core_screen_pairing_address_idx ON core_screen_pairing (address_key, created_at);
CREATE UNIQUE INDEX core_screen_pairing_code_uq ON core_screen_pairing (code_hash);
CREATE INDEX core_screen_pairing_expires_idx ON core_screen_pairing (expires_at);
CREATE UNIQUE INDEX core_screen_pairing_secret_uq ON core_screen_pairing (secret_hash);
CREATE UNIQUE INDEX core_screen_version_file_folded ON core_screen_version_file (version_id, (lower(path)));
CREATE INDEX core_screen_version_file_sha ON core_screen_version_file (sha256);
CREATE INDEX core_screen_version_kind ON core_screen_version (kind, state, sealed_at);
CREATE INDEX core_screen_version_upload_sha ON core_screen_version_upload (sha256);
CREATE UNIQUE INDEX core_sellable_once_one ON core_sellable_once (person_id, object_type) WHERE state IN ('held', 'used');
CREATE INDEX core_sellable_once_order_idx ON core_sellable_once (order_id);
CREATE INDEX core_sellable_refund_due_state_idx ON core_sellable_refund_due (state, created_at);
CREATE UNIQUE INDEX core_sellable_refund_due_uq ON core_sellable_refund_due (order_id, (coalesce(payment_ref, '')));
CREATE INDEX core_session_user_id_idx ON core_session (user_id);
CREATE INDEX core_slug_redirect_record_idx ON core_slug_redirect (object_type, record_id);
CREATE INDEX core_staff_away_account ON core_staff_away (account_id);
CREATE UNIQUE INDEX core_staff_away_leave_request ON core_staff_away (leave_request) WHERE leave_request IS NOT NULL;
CREATE INDEX core_staff_hours_account ON core_staff_hours (account_id);
CREATE INDEX core_staff_not_worked_starts ON core_staff_not_worked (starts);
CREATE INDEX core_staff_offer_due ON core_staff_offer (starts) WHERE state = 'open';
CREATE INDEX core_staff_offer_from ON core_staff_offer (from_account) WHERE state = 'open';
CREATE UNIQUE INDEX core_staff_offer_open ON core_staff_offer (object_type, record_id) WHERE state = 'open';
CREATE INDEX core_staff_offer_to ON core_staff_offer (to_account) WHERE state = 'open';
CREATE INDEX core_staff_qualification_kind ON core_staff_qualification (kind_object, kind_record);
CREATE INDEX core_staff_time_account ON core_staff_time (account_id, ends, starts);
CREATE INDEX core_stock_movement_record_idx ON core_stock_movement (object_type, record_id, at);
CREATE INDEX core_stock_movement_source_idx ON core_stock_movement (source_type, source_id);
CREATE UNIQUE INDEX core_subscription_change_open_uq ON core_subscription_change (subscription_id) WHERE state IN ('requested', 'waiting');
CREATE INDEX core_subscription_change_subscription_idx ON core_subscription_change (subscription_id, requested_at);
CREATE INDEX core_subscription_checkout_holder_idx ON core_subscription_checkout (holder_person_id, plan_object);
CREATE UNIQUE INDEX core_subscription_checkout_ref_uq ON core_subscription_checkout (provider, ref);
CREATE INDEX core_subscription_cool_off_finish_idx ON core_subscription_cool_off (finish_state, updated_at) WHERE state = 'lapsed' AND finish_state IN ('asked', 'sent', 'pending', 'unknown');
CREATE INDEX core_subscription_cool_off_holder_idx ON core_subscription_cool_off (holder_person_id, state);
CREATE INDEX core_subscription_cool_off_mail_idx ON core_subscription_cool_off (mail_state) WHERE mail_state IN ('due', 'sending');
CREATE INDEX core_subscription_cool_off_open_idx ON core_subscription_cool_off (state, updated_at) WHERE state = 'asked';
CREATE INDEX core_subscription_cool_off_release_idx ON core_subscription_cool_off (release_left) WHERE (release_left);
CREATE INDEX core_subscription_failing_idx ON core_subscription (failing_since) WHERE state IN ('past_due', 'unpaid');
CREATE UNIQUE INDEX core_subscription_grant_record_idx ON core_subscription_grant (object_type, record_id);
CREATE INDEX core_subscription_holder_idx ON core_subscription (holder_person_id, plan_object, state);
CREATE UNIQUE INDEX core_subscription_offer_key_uq ON core_subscription_offer (plan_object, email) WHERE withdrawn_at IS NULL;
CREATE INDEX core_subscription_offer_person_idx ON core_subscription_offer (person_id, plan_object);
CREATE INDEX core_subscription_payer_idx ON core_subscription (payer_person_id, created_at);
CREATE UNIQUE INDEX core_subscription_provider_ref_uq ON core_subscription (provider, provider_ref);
CREATE INDEX core_subscription_trial_holder_idx ON core_subscription_trial (holder_person_id, plan_object);
CREATE INDEX core_suggested_contact_open_idx ON core_suggested_contact (status, domain, message_count);
CREATE INDEX core_suggested_contact_person_idx ON core_suggested_contact (person_id) WHERE person_id IS NOT NULL;
CREATE INDEX core_support_grants_status_idx ON core_support_grants (status);
CREATE INDEX core_sync_item_key_idx ON core_sync_item (external_key);
CREATE INDEX core_sync_item_window_idx ON core_sync_item (connection_id, kind, occurred_at) WHERE activity_id IS NOT NULL;
CREATE INDEX core_task_assignee_idx ON core_task (assignee_id, status, due_at);
CREATE INDEX core_task_deleted_idx ON core_task (deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX core_task_due_at_idx ON core_task (due_at, id);
CREATE INDEX core_task_due_idx ON core_task (status, due_at);
CREATE INDEX core_task_links_record_idx ON core_task_links (object_type, record_id, task_id);
CREATE INDEX core_thing_time_thing ON core_thing_time (thing_object, thing_record, starts, ends);
CREATE INDEX core_time_entry_account_date ON core_time_entry (account_id, local_date);
CREATE INDEX core_time_entry_account_end ON core_time_entry (account_id, (coalesce(ends, 9223372036854775807)), starts);
CREATE INDEX core_time_entry_against ON core_time_entry (against_object, against_record) WHERE against_object IS NOT NULL;
CREATE INDEX core_time_entry_date ON core_time_entry (local_date);
CREATE UNIQUE INDEX core_time_entry_open ON core_time_entry (account_id) WHERE ends IS NULL;
CREATE INDEX core_time_entry_open_starts ON core_time_entry (starts) WHERE ends IS NULL AND (NOT finish_missing);
CREATE UNIQUE INDEX core_time_entry_start_key ON core_time_entry (account_id, start_key) WHERE start_key IS NOT NULL;
CREATE UNIQUE INDEX core_transition_history_current_idx ON core_transition_history (object_type, record_id) WHERE left_at IS NULL;
CREATE INDEX core_transition_history_position_idx ON core_transition_history (position_id, entered_at);
CREATE INDEX core_transition_history_record_idx ON core_transition_history (object_type, record_id, entered_at);
CREATE INDEX core_update_runs_started_idx ON core_update_runs (started_at);
CREATE INDEX core_user_invite_created ON core_user_invite (created_at);
CREATE UNIQUE INDEX core_user_invite_pending ON core_user_invite (email) WHERE accepted_at IS NULL AND revoked_at IS NULL;
CREATE INDEX core_verification_identifier_idx ON core_verification (identifier);
CREATE INDEX core_views_shared_object_idx ON core_views (object, "position") WHERE (shared);
CREATE INDEX core_views_user_object_idx ON core_views (user_id, object, "position");
CREATE INDEX core_wrong_guess_window ON core_wrong_guess (window_start);

-- Foreign keys

ALTER TABLE core_account ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_activity ADD FOREIGN KEY (author_user_id) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_activity ADD FOREIGN KEY (deleted_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_activity_links ADD FOREIGN KEY (activity_id) REFERENCES core_activity (id) ON DELETE CASCADE;
ALTER TABLE core_affiliation ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_affiliation ADD FOREIGN KEY (organisation_id) REFERENCES core_organisation (id) ON DELETE CASCADE;
ALTER TABLE core_affiliation ADD FOREIGN KEY (created_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_affiliation ADD FOREIGN KEY (deleted_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_agent_job ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_agent_job_refs ADD FOREIGN KEY (job_id) REFERENCES core_agent_job (id) ON DELETE CASCADE;
ALTER TABLE core_agreement_point ADD FOREIGN KEY (document_id) REFERENCES core_agreement_document (id);
ALTER TABLE core_agreement_version ADD FOREIGN KEY (document_id) REFERENCES core_agreement_document (id);
ALTER TABLE core_allowance_period ADD FOREIGN KEY (object_type, record_id) REFERENCES core_allowance (object_type, record_id) ON DELETE CASCADE;
ALTER TABLE core_allowance_use ADD FOREIGN KEY (object_type, record_id, period, zone) REFERENCES core_allowance_period (object_type, record_id, period, zone) ON DELETE CASCADE;
ALTER TABLE core_assistant_conversation_refs ADD FOREIGN KEY (conversation_id) REFERENCES core_assistant_conversation (id);
ALTER TABLE core_assistant_thread_refs ADD FOREIGN KEY (thread_id) REFERENCES core_assistant_thread (id);
ALTER TABLE core_audit_changes ADD FOREIGN KEY (audit_id) REFERENCES core_audit (id);
ALTER TABLE core_audit_redactions ADD FOREIGN KEY (audit_id) REFERENCES core_audit (id);
ALTER TABLE core_audit_redactions ADD FOREIGN KEY (change_id) REFERENCES core_audit_changes (id);
ALTER TABLE core_billable_claim ADD FOREIGN KEY (invoice_id) REFERENCES core_invoice (id);
ALTER TABLE core_billable_claim ADD FOREIGN KEY (invoice_line_id) REFERENCES core_invoice_line (id);
ALTER TABLE core_capacity ADD FOREIGN KEY (pool_object_type, pool_record_id) REFERENCES core_capacity (object_type, record_id) ON DELETE SET NULL;
ALTER TABLE core_capacity_claim ADD FOREIGN KEY (object_type, record_id) REFERENCES core_capacity (object_type, record_id);
ALTER TABLE core_connected_app ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_contact_choice ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_contact_stop_token ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_conversation ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_credit_note ADD FOREIGN KEY (invoice_id) REFERENCES core_invoice (id);
ALTER TABLE core_credit_note ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE SET NULL;
ALTER TABLE core_credit_note ADD FOREIGN KEY (organisation_id) REFERENCES core_organisation (id) ON DELETE SET NULL;
ALTER TABLE core_credit_note_line ADD FOREIGN KEY (credit_note_id) REFERENCES core_credit_note (id);
ALTER TABLE core_credit_note_line ADD FOREIGN KEY (credits_line_id) REFERENCES core_invoice_line (id);
ALTER TABLE core_credit_note_refund ADD FOREIGN KEY (credit_note_id) REFERENCES core_credit_note (id);
ALTER TABLE core_credit_note_refund ADD FOREIGN KEY (order_id) REFERENCES core_order (id);
ALTER TABLE core_customer ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_customer_email_change ADD FOREIGN KEY (customer_id) REFERENCES core_customer (id) ON DELETE CASCADE;
ALTER TABLE core_customer_feed ADD FOREIGN KEY (customer_id) REFERENCES core_customer (id) ON DELETE CASCADE;
ALTER TABLE core_customer_session ADD FOREIGN KEY (customer_id) REFERENCES core_customer (id) ON DELETE CASCADE;
ALTER TABLE core_dashboards ADD FOREIGN KEY (owner_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_device_session ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_device_session ADD FOREIGN KEY (customer_id) REFERENCES core_customer (id) ON DELETE CASCADE;
ALTER TABLE core_discount_use ADD FOREIGN KEY (order_id) REFERENCES core_order (id);
ALTER TABLE core_email_confirmation ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_erase_request ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_erase_request ADD FOREIGN KEY (customer_id) REFERENCES core_customer (id) ON DELETE SET NULL;
ALTER TABLE core_extension_proposals ADD FOREIGN KEY (action_id) REFERENCES core_pending_action (id);
ALTER TABLE core_extension_settings ADD FOREIGN KEY (updated_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_extension_versions ADD FOREIGN KEY (extension_id) REFERENCES core_extensions (id) ON DELETE CASCADE;
ALTER TABLE core_extension_versions ADD FOREIGN KEY (installed_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_extensions ADD FOREIGN KEY (user_id) REFERENCES core_user (id);
ALTER TABLE core_extensions ADD FOREIGN KEY (installed_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_intake_link ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_intake_link ADD FOREIGN KEY (used_by) REFERENCES core_person (id) ON DELETE SET NULL;
ALTER TABLE core_intake_link_token ADD FOREIGN KEY (link_id) REFERENCES core_intake_link (id) ON DELETE CASCADE;
ALTER TABLE core_intake_link_token ADD FOREIGN KEY (sent_to) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_integration_connection ADD FOREIGN KEY (owner_user_id) REFERENCES core_user (id);
ALTER TABLE core_invoice ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE SET NULL;
ALTER TABLE core_invoice ADD FOREIGN KEY (organisation_id) REFERENCES core_organisation (id) ON DELETE SET NULL;
ALTER TABLE core_invoice ADD FOREIGN KEY (quote_id) REFERENCES core_quote (id);
ALTER TABLE core_invoice_line ADD FOREIGN KEY (invoice_id) REFERENCES core_invoice (id);
ALTER TABLE core_invoice_line ADD FOREIGN KEY (deducts_invoice_id) REFERENCES core_invoice (id);
ALTER TABLE core_journey_entry ADD FOREIGN KEY (journey_id) REFERENCES core_journey (id);
ALTER TABLE core_journey_entry ADD FOREIGN KEY (version_id) REFERENCES core_journey_version (id);
ALTER TABLE core_journey_step_log ADD FOREIGN KEY (entry_id) REFERENCES core_journey_entry (id);
ALTER TABLE core_journey_version ADD FOREIGN KEY (journey_id) REFERENCES core_journey (id);
ALTER TABLE core_leave_balance_entry ADD FOREIGN KEY (type_id) REFERENCES core_leave_type (id);
ALTER TABLE core_leave_balance_entry ADD FOREIGN KEY (request_id) REFERENCES core_leave_request (id);
ALTER TABLE core_leave_day ADD FOREIGN KEY (request_id) REFERENCES core_leave_request (id);
ALTER TABLE core_leave_request ADD FOREIGN KEY (type_id) REFERENCES core_leave_type (id);
ALTER TABLE core_memory ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_memory ADD FOREIGN KEY (author_id) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_memory_refs ADD FOREIGN KEY (memory_id) REFERENCES core_memory (id) ON DELETE CASCADE;
ALTER TABLE core_memory_settings ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_native_handoff ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_native_sign_in_confirm ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_order ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE SET NULL;
ALTER TABLE core_order ADD FOREIGN KEY (subscription_id) REFERENCES core_subscription (id) ON DELETE SET NULL;
ALTER TABLE core_order ADD FOREIGN KEY (invoice_id) REFERENCES core_invoice (id);
ALTER TABLE core_order_adjustment ADD FOREIGN KEY (order_id) REFERENCES core_order (id);
ALTER TABLE core_order_adjustment ADD FOREIGN KEY (line_id) REFERENCES core_order_line (id);
ALTER TABLE core_order_checkout ADD FOREIGN KEY (order_id) REFERENCES core_order (id) ON DELETE CASCADE;
ALTER TABLE core_order_delivery ADD FOREIGN KEY (order_id) REFERENCES core_order (id);
ALTER TABLE core_order_delivery ADD FOREIGN KEY (line_id) REFERENCES core_order_line (id);
ALTER TABLE core_order_grant ADD FOREIGN KEY (order_id) REFERENCES core_order (id) ON DELETE CASCADE;
ALTER TABLE core_order_grant ADD FOREIGN KEY (line_id) REFERENCES core_order_line (id) ON DELETE CASCADE;
ALTER TABLE core_order_line ADD FOREIGN KEY (order_id) REFERENCES core_order (id) ON DELETE CASCADE;
ALTER TABLE core_order_payment ADD FOREIGN KEY (order_id) REFERENCES core_order (id) ON DELETE CASCADE;
ALTER TABLE core_order_refund ADD FOREIGN KEY (order_id) REFERENCES core_order (id) ON DELETE CASCADE;
ALTER TABLE core_organisation ADD FOREIGN KEY (parent_id) REFERENCES core_organisation (id) ON DELETE SET NULL;
ALTER TABLE core_organisation ADD FOREIGN KEY (owner_id) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_organisation ADD FOREIGN KEY (created_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_organisation ADD FOREIGN KEY (deleted_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_organisation ADD FOREIGN KEY (merged_into_id) REFERENCES core_organisation (id) ON DELETE SET NULL;
ALTER TABLE core_organisation_addresses ADD FOREIGN KEY (organisation_id) REFERENCES core_organisation (id) ON DELETE CASCADE;
ALTER TABLE core_organisation_domains ADD FOREIGN KEY (organisation_id) REFERENCES core_organisation (id) ON DELETE CASCADE;
ALTER TABLE core_pending_action ADD FOREIGN KEY (change_set_id) REFERENCES core_change_set (id);
ALTER TABLE core_pending_action_records ADD FOREIGN KEY (action_id) REFERENCES core_pending_action (id);
ALTER TABLE core_person ADD FOREIGN KEY (owner_id) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_person ADD FOREIGN KEY (created_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_person ADD FOREIGN KEY (deleted_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_person ADD FOREIGN KEY (merged_into_id) REFERENCES core_person (id) ON DELETE SET NULL;
ALTER TABLE core_person_carer ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_person_carer ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_person_code ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_person_code ADD FOREIGN KEY (device_session_id) REFERENCES core_device_session (id) ON DELETE CASCADE;
ALTER TABLE core_person_code ADD FOREIGN KEY (customer_session_id) REFERENCES core_customer_session (id) ON DELETE CASCADE;
ALTER TABLE core_person_code ADD FOREIGN KEY (guardian_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_person_emails ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_person_link ADD FOREIGN KEY (guardian_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_person_link ADD FOREIGN KEY (dependant_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_person_phones ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_person_pin ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_phone_check ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_practitioner ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_practitioner ADD FOREIGN KEY (practice_id) REFERENCES core_organisation (id) ON DELETE SET NULL;
ALTER TABLE core_practitioner_session ADD FOREIGN KEY (practitioner_id) REFERENCES core_practitioner (id) ON DELETE CASCADE;
ALTER TABLE core_quote ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE SET NULL;
ALTER TABLE core_quote ADD FOREIGN KEY (organisation_id) REFERENCES core_organisation (id) ON DELETE SET NULL;
ALTER TABLE core_quote ADD FOREIGN KEY (replaces_quote_id) REFERENCES core_quote (id);
ALTER TABLE core_quote_line ADD FOREIGN KEY (quote_id) REFERENCES core_quote (id);
ALTER TABLE core_record_tags ADD FOREIGN KEY (tag_id) REFERENCES core_tags (id) ON DELETE CASCADE;
ALTER TABLE core_saved_reply ADD FOREIGN KEY (owner_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_sellable_once ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_sellable_once ADD FOREIGN KEY (order_id) REFERENCES core_order (id) ON DELETE CASCADE;
ALTER TABLE core_sellable_refund_due ADD FOREIGN KEY (order_id) REFERENCES core_order (id) ON DELETE CASCADE;
ALTER TABLE core_session ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_settings ADD FOREIGN KEY (updated_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_setup ADD FOREIGN KEY (updated_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_subscription ADD FOREIGN KEY (payer_person_id) REFERENCES core_person (id) ON DELETE SET NULL;
ALTER TABLE core_subscription ADD FOREIGN KEY (holder_person_id) REFERENCES core_person (id) ON DELETE SET NULL;
ALTER TABLE core_subscription_change ADD FOREIGN KEY (subscription_id) REFERENCES core_subscription (id) ON DELETE CASCADE;
ALTER TABLE core_subscription_checkout ADD FOREIGN KEY (payer_person_id) REFERENCES core_person (id) ON DELETE SET NULL;
ALTER TABLE core_subscription_checkout ADD FOREIGN KEY (holder_person_id) REFERENCES core_person (id) ON DELETE SET NULL;
ALTER TABLE core_subscription_cool_off ADD FOREIGN KEY (subscription_id) REFERENCES core_subscription (id) ON DELETE CASCADE;
ALTER TABLE core_subscription_cool_off ADD FOREIGN KEY (holder_person_id) REFERENCES core_person (id) ON DELETE SET NULL;
ALTER TABLE core_subscription_cool_off_action ADD FOREIGN KEY (subscription_id) REFERENCES core_subscription_cool_off (subscription_id) ON DELETE CASCADE;
ALTER TABLE core_subscription_grant ADD FOREIGN KEY (subscription_id) REFERENCES core_subscription (id) ON DELETE CASCADE;
ALTER TABLE core_subscription_offer ADD FOREIGN KEY (person_id) REFERENCES core_person (id) ON DELETE SET NULL;
ALTER TABLE core_subscription_trial ADD FOREIGN KEY (checkout_id) REFERENCES core_subscription_checkout (id) ON DELETE CASCADE;
ALTER TABLE core_subscription_trial ADD FOREIGN KEY (holder_person_id) REFERENCES core_person (id) ON DELETE CASCADE;
ALTER TABLE core_tags ADD FOREIGN KEY (created_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_task ADD FOREIGN KEY (completed_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_task ADD FOREIGN KEY (assignee_id) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_task ADD FOREIGN KEY (created_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_task ADD FOREIGN KEY (deleted_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_task_links ADD FOREIGN KEY (task_id) REFERENCES core_task (id) ON DELETE CASCADE;
ALTER TABLE core_update_runs ADD FOREIGN KEY (started_by) REFERENCES core_user (id) ON DELETE SET NULL;
ALTER TABLE core_user_home ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_views ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_voice_device ADD FOREIGN KEY (user_id) REFERENCES core_user (id);
ALTER TABLE core_voice_prefs ADD FOREIGN KEY (user_id) REFERENCES core_user (id);
