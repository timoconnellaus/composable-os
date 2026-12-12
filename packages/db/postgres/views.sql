-- The views, ported by hand from the SQLite migrations (stage 67 step 3): the final form of each
-- of the 36 views of the migrated SQLite schema, in the types of the map (types.tsv). Applied after
-- baseline.sql and before the triggers; in the order SQLite made them, so a view comes after the
-- views it reads. The conventions are in README.md beside this file. The number after each name
-- is the migration that made its final form.

-- core_base_people (0020): the address and tag lists are jsonb arrays (SQLite's json_group_array, '[]' when empty)
CREATE VIEW core_base_people AS
SELECT
  person.id,
  person.display_name,
  person.given_name,
  person.family_name,
  (SELECT e.email FROM core_person_emails e
    WHERE e.person_id = person.id AND e.is_primary) AS primary_email,
  (SELECT coalesce(jsonb_agg(e.email ORDER BY e.position), '[]'::jsonb)
    FROM core_person_emails e WHERE e.person_id = person.id) AS emails,
  (SELECT ph.number FROM core_person_phones ph
    WHERE ph.person_id = person.id AND ph.is_primary) AS primary_phone,
  aff.id AS primary_affiliation_id,
  aff.title AS job_title,
  aff.organisation_id AS organisation_id,
  org.name AS organisation_name,
  person.location,
  person.timezone,
  person.owner_id,
  person.avatar_key,
  (SELECT coalesce(jsonb_agg(tg.name ORDER BY tg.name), '[]'::jsonb)
    FROM core_record_tags rt JOIN core_tags tg ON tg.id = rt.tag_id
    WHERE rt.object_type = 'person' AND rt.record_id = person.id) AS tags,
  person.created_at,
  person.updated_at
FROM core_person person
LEFT JOIN core_affiliation aff
  ON aff.person_id = person.id AND aff.is_primary AND aff.deleted_at IS NULL
LEFT JOIN core_organisation org
  ON org.id = aff.organisation_id AND org.deleted_at IS NULL
WHERE person.deleted_at IS NULL;

-- core_base_organisations (0020)
CREATE VIEW core_base_organisations AS
SELECT
  organisation.id,
  organisation.name,
  (SELECT d.domain FROM core_organisation_domains d
    WHERE d.organisation_id = organisation.id AND d.is_primary) AS primary_domain,
  (SELECT coalesce(jsonb_agg(d.domain ORDER BY d.position), '[]'::jsonb)
    FROM core_organisation_domains d WHERE d.organisation_id = organisation.id) AS domains,
  organisation.website,
  organisation.industry,
  organisation.parent_id,
  parent.name AS parent_name,
  organisation.owner_id,
  organisation.avatar_key,
  (SELECT count(*) FROM core_affiliation a JOIN core_person p ON p.id = a.person_id
    WHERE a.organisation_id = organisation.id AND a.is_current
      AND a.deleted_at IS NULL AND p.deleted_at IS NULL) AS current_people_count,
  (SELECT coalesce(jsonb_agg(tg.name ORDER BY tg.name), '[]'::jsonb)
    FROM core_record_tags rt JOIN core_tags tg ON tg.id = rt.tag_id
    WHERE rt.object_type = 'organisation' AND rt.record_id = organisation.id) AS tags,
  organisation.created_at,
  organisation.updated_at
FROM core_organisation organisation
LEFT JOIN core_organisation parent
  ON parent.id = organisation.parent_id AND parent.deleted_at IS NULL
WHERE organisation.deleted_at IS NULL;

-- core_base_tasks (0020)
CREATE VIEW core_base_tasks AS
SELECT
  task.id,
  task.title,
  task.notes,
  task.due_at,
  task.status,
  task.completed_at,
  task.assignee_id,
  task.created_by,
  task.created_at,
  task.updated_at
FROM core_task task
WHERE task.deleted_at IS NULL;

-- rec_person (0380)
CREATE VIEW rec_person AS
SELECT b.* FROM core_base_people b;

-- rec_organisation (0380)
CREATE VIEW rec_organisation AS
SELECT b.* FROM core_base_organisations b;

-- rec_task (0380)
CREATE VIEW rec_task AS
SELECT b.* FROM core_base_tasks b;

-- rec_affiliation (0380)
CREATE VIEW rec_affiliation AS
SELECT
  affiliation.id,
  affiliation.person_id,
  affiliation.organisation_id,
  affiliation.title,
  affiliation.role,
  affiliation.started_on,
  affiliation.ended_on,
  affiliation.is_current,
  affiliation.is_primary,
  affiliation.created_at,
  affiliation.updated_at
FROM core_affiliation affiliation
JOIN core_person p ON p.id = affiliation.person_id AND p.deleted_at IS NULL
JOIN core_organisation o ON o.id = affiliation.organisation_id AND o.deleted_at IS NULL
WHERE affiliation.deleted_at IS NULL;

-- rec_task_link (0380)
CREATE VIEW rec_task_link AS
SELECT l.task_id, l.object_type, l.record_id
FROM core_task_links l
JOIN core_task t ON t.id = l.task_id AND t.deleted_at IS NULL;

-- rec_record_tag (0380)
CREATE VIEW rec_record_tag AS
SELECT rt.object_type, rt.record_id, tg.id AS tag_id, tg.name AS tag
FROM core_record_tags rt
JOIN core_tags tg ON tg.id = rt.tag_id;

-- rec_stage_history (0420): days are numeric, from the two instants (SQLite subtracted julian days); is_current is a boolean
CREATE VIEW rec_stage_history AS
SELECT
  id,
  object_type,
  record_id,
  position_id AS stage_id,
  group_id,
  position_type AS stage_type,
  entered_at,
  left_at,
  left_at IS NULL AS is_current,
  round(extract(epoch FROM coalesce(left_at, now()) - entered_at) / 86400, 4) AS days_in_stage,
  entered_by
FROM core_transition_history
WHERE form = 'stages';

-- rec_state_history (0420)
CREATE VIEW rec_state_history AS
SELECT
  id,
  object_type,
  record_id,
  position_id AS state,
  position_type = 'final' AS is_final,
  entered_at,
  left_at,
  left_at IS NULL AS is_current,
  round(extract(epoch FROM coalesce(left_at, now()) - entered_at) / 86400, 4) AS days_in_state,
  entered_by,
  entered_as
FROM core_transition_history
WHERE form = 'states';

-- rec_capacity (0441): SQLite's scalar max is NULL when a value is: the CASE keeps that, where greatest would not
CREATE VIEW rec_capacity AS
SELECT
  c.object_type,
  c.record_id,
  c.places,
  c.held,
  c.taken,
  CASE WHEN c.places IS NULL THEN NULL ELSE CASE WHEN c.places - c.held - c.taken IS NULL THEN NULL ELSE greatest(c.places - c.held - c.taken, 0) END END AS available,
  c.pool_object_type,
  c.pool_record_id,
  CASE WHEN p.places IS NULL THEN NULL ELSE CASE WHEN p.places - p.held - p.taken IS NULL THEN NULL ELSE greatest(p.places - p.held - p.taken, 0) END END
    AS pool_available,
  c.updated_at
FROM core_capacity c
LEFT JOIN core_capacity p
  ON p.object_type = c.pool_object_type AND p.record_id = c.pool_record_id;

-- rec_capacity_claim (0441)
CREATE VIEW rec_capacity_claim AS
SELECT
  id,
  object_type,
  record_id,
  pool_object_type,
  pool_record_id,
  quantity,
  state,
  for_type,
  for_id,
  created_at,
  updated_at,
  confirmed_at,
  released_at
FROM core_capacity_claim;

-- rec_user (0471)
CREATE VIEW rec_user AS
SELECT u.id, u.name, u.email, u.role, u.pack_role, u.granted_permissions, u.image, u.created_at
FROM core_user u
WHERE u.kind = 'human' AND u.support_grant_id IS NULL;

-- rec_media (0510)
CREATE VIEW rec_media AS
SELECT id, kind, key, name, type, bytes, width, height, alt, stream_uid, state, state_reason,
    duration, created_at, created_by, updated_at, updated_by
  FROM core_media WHERE deleted_at IS NULL;

-- rec_publish_version (0520)
CREATE VIEW rec_publish_version AS
SELECT object_type, record_id, version, current, bytes, published_at, published_by, note,
    requested_by, requested_via
  FROM core_publish_version;

-- rec_allowance (0533): now is now(); SQLite's date('now') is the UTC date
CREATE VIEW rec_allowance AS
WITH c AS (
  SELECT
    a.*,
    now() AS now_at,
    CASE WHEN a.applies_from IS NOT NULL AND a.applies_from > now()
      THEN a.prev_per ELSE a.per END AS cur_per,
    CASE WHEN a.applies_from IS NOT NULL AND a.applies_from > now()
      THEN a.prev_zone ELSE a.zone END AS cur_zone
  FROM core_allowance a
), n AS (
  SELECT
    c.*,
    coalesce((
      SELECT p.used FROM core_allowance_period p
      WHERE p.object_type = c.object_type AND p.record_id = c.record_id
        AND p.per = c.cur_per AND p.zone = c.cur_zone
        AND p.starts_at <= c.now_at AND p.ends_at > c.now_at
    ), 0) AS cur_used
  FROM c
)
SELECT
  object_type,
  record_id,
  person_id,
  uses,
  per,
  zone,
  valid_from,
  valid_until,
  from_date,
  until_date,
  live,
  trashed,
  cur_used AS used,
  CASE
    WHEN NOT live OR trashed
      OR (valid_from IS NOT NULL AND valid_from > now_at)
      OR (valid_until IS NOT NULL AND valid_until <= now_at)
      OR (from_date IS NOT NULL AND from_date > CAST(now() AT TIME ZONE 'UTC' AS date))
      OR (until_date IS NOT NULL AND until_date < CAST(now() AT TIME ZONE 'UTC' AS date))
      THEN 0
    WHEN uses IS NULL THEN NULL
    ELSE CASE WHEN uses - cur_used IS NULL THEN NULL ELSE greatest(uses - cur_used, 0) END
  END AS "left",
  updated_at
FROM n;

-- rec_allowance_period (0533)
CREATE VIEW rec_allowance_period AS
SELECT
  object_type,
  record_id,
  period,
  per,
  zone,
  starts_at,
  ends_at,
  uses,
  used,
  CASE WHEN uses IS NULL THEN NULL ELSE CASE WHEN uses - used IS NULL THEN NULL ELSE greatest(uses - used, 0) END END AS "left",
  updated_at
FROM core_allowance_period;

-- rec_allowance_use (0533)
CREATE VIEW rec_allowance_use AS
SELECT
  id,
  object_type,
  record_id,
  period,
  zone,
  spender_type,
  spender_id,
  person_id,
  at,
  at_date,
  spent_at,
  spent_by,
  returned_at,
  returned_by,
  moved_from
FROM core_allowance_use;

-- rec_subscription_change (0630)
CREATE VIEW rec_subscription_change AS
SELECT
  id, subscription_id, kind, state, from_plan_id, from_plan_title, from_amount, to_plan_id,
  to_plan_title, to_amount, pause_from, pause_until, effective_at, expires_at, call_outcome,
  end_outcome, reason, requested_at,
  applied_at
FROM core_subscription_change;

-- rec_subscription (0630): now is now()
CREATE VIEW rec_subscription AS
SELECT
  s.id, s.payer_person_id, s.holder_person_id, s.email, s.placed_as, s.plan_object, s.plan_id,
  s.plan_title, s.amount, s.currency, s.interval, s.tax_code IS NOT NULL AS taxed, s.state,
  s.provider, s.provider_ref, s.trial_end, s.current_period_start, s.current_period_end,
  s.cancel_at_period_end, s.cancel_at, s.canceled_at, s.ended_at, s.end_reason, s.action_url,
  s.failing_since, s.created_at, s.updated_at,
  c.id AS change_id,
  c.kind AS change_kind,
  CASE
    WHEN c.state IN ('requested', 'waiting')
      AND c.expires_at <= now() THEN 'lapsed'
    ELSE c.state
  END AS change_state,
  c.call_outcome AS change_call_outcome,
  -- Only while the change is open: a lapsed or withdrawn upgrade shows no page to pay.
  CASE
    WHEN c.state = 'requested' AND c.expires_at > now()
      THEN c.action_url
  END AS change_action_url,
  c.end_outcome AS change_end_outcome,
  c.to_plan_id AS change_to_plan_id,
  c.to_plan_title AS change_to_plan_title,
  c.to_amount AS change_to_amount,
  c.pause_from AS pause_from,
  c.pause_until AS pause_until,
  c.effective_at AS change_effective_at,
  c.requested_at AS change_requested_at
FROM core_subscription s
LEFT JOIN core_subscription_change c ON c.id = (
  SELECT x.id FROM core_subscription_change x
  WHERE x.subscription_id = s.id
    AND (x.state IN ('requested', 'waiting')
      OR (x.kind = 'pause' AND x.state = 'applied' AND s.state = 'paused'))
  ORDER BY x.state IN ('requested', 'waiting') DESC, x.requested_at DESC
  LIMIT 1
);

-- rec_stock_movement (0930)
CREATE VIEW rec_stock_movement AS
SELECT
  id,
  object_type,
  record_id,
  place,
  quantity,
  kind,
  source_type,
  source_id,
  by_user,
  at,
  note,
  unit_cost
FROM core_stock_movement;

-- rec_order_line (0950)
CREATE VIEW rec_order_line AS
SELECT
  l.id, l.order_id, o.person_id, l.position, l.object_type, l.record_id, l.title, l.quantity,
  l.unit_price, l.line_total, l.created_at, l.tax_amount, l.tax_code,
  l.line_discount, l.line_total - l.line_discount AS line_net
FROM core_order_line l
JOIN core_order o ON o.id = l.order_id;

-- rec_order_payment (0952)
CREATE VIEW rec_order_payment AS
SELECT
  p.provider || ':' || p.event_id AS id, p.provider, p.event_id, p.order_id, o.person_id,
  p.method, p.recorded_kind, p.recorded_by, p.received_on, p.reference, p.voucher_id,
  p.stored_value_id, p.reverses, p.reason, p.amount, p.currency, p.outcome, p.resolved,
  p.tax_amount, p.received_at, o.state AS order_state
FROM core_order_payment p
JOIN core_order o ON o.id = p.order_id;

-- rec_order_refund (0952)
CREATE VIEW rec_order_refund AS
SELECT
  r.id, r.order_id, o.person_id, r.provider, r.payment_ref, r.method, r.recorded_kind,
  r.reference, r.reason, r.amount, r.currency, r.status, r.requested_by, r.requested_at,
  r.confirmed_at, r.tax_amount, r.created_at, o.state AS order_state
FROM core_order_refund r
JOIN core_order o ON o.id = r.order_id;

-- rec_discount_use (0953)
CREATE VIEW rec_discount_use AS
SELECT
  u.id, u.discount_object, u.discount_id, u.code_object, u.code_id, u.kind, u.person_id,
  u.order_id, u.state, u.amount, u.created_at, u.updated_at,
  o.state AS order_state, o.currency, o.total AS order_total
FROM core_discount_use u
JOIN core_order o ON o.id = u.order_id;

-- rec_quote (1030)
CREATE VIEW rec_quote AS
SELECT
  id, number, state, currency, tax_mode, person_id, organisation_id, about_object, about_id,
  valid_until, deposit_kind, deposit_value, net_total, tax_total, total, replaces_quote_id,
  sent_at, accepted_at, declined_at, withdrawn_at, expired_at, created_at, updated_at
FROM core_quote;

-- rec_invoice (1030)
CREATE VIEW rec_invoice AS
SELECT
  id, number, state, kind, currency, tax_mode, person_id, organisation_id, about_object, about_id,
  quote_id, order_id, payment_terms_days, issued_on, due_on, issued_at, sent_at,
  allow_part_payments, reminders_paused, net_total, tax_total, total, created_at, updated_at
FROM core_invoice;

-- rec_credit_note (1030)
CREATE VIEW rec_credit_note AS
SELECT
  id, number, state, invoice_id, currency, tax_mode, person_id, organisation_id, settle,
  issued_on, issued_at, net_total, tax_total, total, created_at, updated_at
FROM core_credit_note;

-- rec_order (1031)
CREATE VIEW rec_order AS
SELECT
  o.id, o.person_id, o.email, o.currency, o.total, o.paid,
  o.total - o.paid - o.credited AS balance, o.refunded, o.state, o.pay, o.deposit,
  o.balance_due_at, o.expires_at, o.placed_as, o.paid_at, o.cancelled_at, o.refunded_at,
  o.created_at, o.updated_at,
  CASE WHEN o.invoice_id IS NULL THEN o.tax_amount
    ELSE coalesce((SELECT i.tax_total FROM core_invoice i WHERE i.id = o.invoice_id), 0)
  END AS tax_amount,
  o.tax_refunded, o.tax_country,
  (o.paid - o.refunded) - (o.tax_amount - o.tax_refunded) AS net,
  o.subscription_id, o.period_start, o.period_end, o.period_flag,
  o.discount, o.invoice_id, o.credited
FROM core_order o;

-- rec_order_adjustment (1031)
CREATE VIEW rec_order_adjustment AS
SELECT
  a.id, a.order_id, o.person_id, a.line_id, a.kind, a.source_object, a.source_id, a.given_by,
  a.reason, a.percent, a.amount, a.approval, a.created_at, a.removed_at, a.removed_by,
  o.state AS order_state, o.currency
FROM core_order_adjustment a
JOIN core_order o ON o.id = a.order_id;

-- rec_location (1390): public is a boolean
CREATE VIEW rec_location AS
SELECT id, name, short_name, address, timezone, public, drop_in_price, state, notes, main,
    CASE WHEN public AND state = 'open' THEN 'yes' ELSE 'no' END AS listed,
    created_at, created_by, updated_at, updated_by
  FROM core_location;

-- core_outside_version (1413): the copy's version, compared only (core_load_guard_check). Postgres has no rowid: the suppressions' newest created_at stands for SQLite's max(rowid) (an erase writes a suppression with the time it was made). Instants are written in one fixed form, never the session's
CREATE VIEW core_outside_version AS
SELECT
  coalesce((SELECT string_agg(id, ',' ORDER BY id) FROM core_outside_list WHERE state = 'current'), '')
  || '|' || (SELECT count(*) || ':' || coalesce(to_char(max(created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), '')
      FROM core_outside_suppressed)
  || '|' || (SELECT count(*) || ':' || coalesce(to_char(max(erased_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), '')
      FROM core_erased_address)
  || '|' || (SELECT count(*) || ':' || coalesce(to_char(max(linked_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), '') || ':'
      || coalesce(sum(length(person_id)), 0) FROM core_outside_person WHERE link_how IS NOT NULL)
  || '|' || (SELECT count(*) || ':' || coalesce(to_char(max(linked_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), '') || ':'
      || coalesce(sum(length(user_id)), 0) FROM core_outside_staff WHERE link_how IS NOT NULL)
  || '|' || (SELECT count(*) || ':' || coalesce(to_char(max(unlinked_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), '')
      FROM core_outside_unlinked)
  AS version;

-- core_base_activities (1430)
CREATE VIEW core_base_activities AS
SELECT
  activity.id,
  activity.type,
  activity.subject,
  activity.body,
  activity.payload,
  activity.occurred_at,
  activity.author_user_id,
  activity.author_actor,
  activity.created_at,
  activity.updated_at
FROM core_activity activity
WHERE activity.deleted_at IS NULL AND activity.private_to IS NULL AND activity.level = 'staff'
  AND (activity.conversation_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM core_conversation c
    WHERE c.id = activity.conversation_id AND c.private_at IS NOT NULL));

-- rec_activity (1430)
CREATE VIEW rec_activity AS
SELECT b.* FROM core_base_activities b;

-- rec_activity_link (1430)
CREATE VIEW rec_activity_link AS
SELECT l.activity_id, l.object_type, l.record_id
FROM core_activity_links l
JOIN core_activity a ON a.id = l.activity_id AND a.deleted_at IS NULL AND a.private_to IS NULL
  AND a.level = 'staff'
WHERE a.conversation_id IS NULL OR NOT EXISTS (
  SELECT 1 FROM core_conversation c WHERE c.id = a.conversation_id AND c.private_at IS NOT NULL);
