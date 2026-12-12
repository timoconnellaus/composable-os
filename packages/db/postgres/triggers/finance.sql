-- The triggers of finance: closed months, payouts and posts to the accounting system,
-- ported by hand from the SQLite migrations (stage 67 step 3). Applied after baseline.sql and
-- views.sql. The conventions are in ../README.md: each function has its SQLite trigger's name, and
-- so does its trigger, but for the order prefix (<table>_<nn>_…) where two triggers on one table
-- and event can refuse one write with different codes. The number after each name is the
-- migration that made the trigger's final form.

-- core_finance_guard ------------------------------------------------------------------------------

-- core_finance_guard_check (1150)
CREATE FUNCTION core_finance_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.actual != NEW.expected THEN
    RAISE EXCEPTION 'core_finance_changed';
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_finance_guard_check BEFORE INSERT ON core_finance_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_guard_check();

-- core_finance_period -----------------------------------------------------------------------------

-- core_finance_period_insert (1150): month is text, YYYY-MM; the month before is worked out as a date
CREATE FUNCTION core_finance_period_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state != 'closing' OR NEW.reopened_by IS NOT NULL
      OR EXISTS (SELECT 1 FROM core_finance_period p WHERE p.id = NEW.id) THEN
    RAISE EXCEPTION 'core_finance_period_fixed';
  END IF;
  -- Two closes of one month at once: the second finds the first's version (it is held).
  IF EXISTS (SELECT 1 FROM core_finance_period p WHERE p.month = NEW.month
      AND (p.version = NEW.version OR p.state IN ('closing', 'closed'))) THEN
    RAISE EXCEPTION 'core_finance_period_held';
  END IF;
  IF EXISTS (SELECT 1 FROM core_finance_period p WHERE p.month != NEW.month
      AND p.state IN ('closing', 'closed') AND p.starts < NEW.ends AND p.ends > NEW.starts) THEN
    RAISE EXCEPTION 'core_finance_period_overlap';
  END IF;
  -- In order, for every writer (the review of PR #337): no later month is closed, and the month
  -- before is closed, unless this is the first month. The first month is the earliest month with
  -- a version, fixed by the first close: a month before it never gets one.
  IF EXISTS (SELECT 1 FROM core_finance_period p WHERE p.month > NEW.month
      AND p.state IN ('closing', 'closed')) OR NOT (EXISTS (SELECT 1 FROM core_finance_period p
      WHERE p.month = to_char(CAST(NEW.month || '-01' AS date) - interval '1 month', 'YYYY-MM')
      AND p.state = 'closed') OR (NOT EXISTS (SELECT 1 FROM core_finance_period p
      WHERE p.month < NEW.month) AND (EXISTS (SELECT 1 FROM core_finance_period p
      WHERE p.month = NEW.month) OR NOT EXISTS (SELECT 1 FROM core_finance_period p
      WHERE p.month > NEW.month)))) THEN
    RAISE EXCEPTION 'core_finance_period_order';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_finance_period_insert BEFORE INSERT ON core_finance_period
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_period_insert();

-- core_finance_period_update (1150)
CREATE FUNCTION core_finance_period_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.month IS DISTINCT FROM OLD.month
      OR NEW.start_date IS DISTINCT FROM OLD.start_date
      OR NEW.end_date IS DISTINCT FROM OLD.end_date OR NEW.zone IS DISTINCT FROM OLD.zone
      OR NEW.starts IS DISTINCT FROM OLD.starts OR NEW.ends IS DISTINCT FROM OLD.ends
      OR NEW.version IS DISTINCT FROM OLD.version OR NEW.closed_by IS DISTINCT FROM OLD.closed_by
      OR NEW.closed_at IS DISTINCT FROM OLD.closed_at OR NOT ((OLD.state = 'closing'
      AND NEW.state = 'closed' AND NEW.reopened_by IS NULL) OR (OLD.state = 'closed'
      AND NEW.state = 'reopened' AND NEW.entry_count IS NOT DISTINCT FROM OLD.entry_count
      AND NEW.line_count IS NOT DISTINCT FROM OLD.line_count
      AND NEW.row_count IS NOT DISTINCT FROM OLD.row_count) OR (OLD.state = 'reopened'
      AND NEW.state = 'reopened' AND NEW.entry_count IS NOT DISTINCT FROM OLD.entry_count
      AND NEW.line_count IS NOT DISTINCT FROM OLD.line_count
      AND NEW.row_count IS NOT DISTINCT FROM OLD.row_count
      AND NEW.reopened_by IS NOT DISTINCT FROM OLD.reopened_by
      AND NEW.reopened_at IS NOT DISTINCT FROM OLD.reopened_at
      AND NEW.reopen_reason = '[erased]')) THEN
    RAISE EXCEPTION 'core_finance_period_fixed';
  END IF;
  IF OLD.state = 'closed' AND NEW.state = 'reopened'
      AND EXISTS (SELECT 1 FROM core_finance_period p WHERE p.month > OLD.month
      AND p.state IN ('closing', 'closed')) THEN
    RAISE EXCEPTION 'core_finance_period_order';
  END IF;
  -- Closed with exactly what was written into it.
  IF OLD.state = 'closing' AND (NEW.entry_count != (SELECT count(*) FROM core_finance_entry e
      WHERE e.period_id = NEW.id) OR NEW.line_count != (SELECT count(*) FROM core_finance_entry_line l
      WHERE l.period_id = NEW.id) OR NEW.row_count != (SELECT count(*) FROM core_finance_row r
      WHERE r.period_id = NEW.id)) THEN
    RAISE EXCEPTION 'core_finance_period_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_finance_period_update BEFORE UPDATE ON core_finance_period
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_period_update();

-- core_finance_period_delete (1150)
CREATE FUNCTION core_finance_period_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_finance_period_fixed';
END
$$;
CREATE TRIGGER core_finance_period_delete BEFORE DELETE ON core_finance_period
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_period_delete();

-- core_finance_entry ------------------------------------------------------------------------------

-- core_finance_entry_insert (1150)
CREATE FUNCTION core_finance_entry_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_finance_period p WHERE p.id = NEW.period_id
      AND p.state = 'closing') OR EXISTS (SELECT 1 FROM core_finance_entry e
      WHERE e.period_id = NEW.period_id AND (e.entry_key = NEW.entry_key OR e.n = NEW.n)) THEN
    RAISE EXCEPTION 'core_finance_period_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_finance_entry_insert BEFORE INSERT ON core_finance_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_entry_insert();

-- core_finance_entry_update (1150)
CREATE FUNCTION core_finance_entry_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_finance_period_fixed';
END
$$;
CREATE TRIGGER core_finance_entry_update BEFORE UPDATE ON core_finance_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_entry_update();

-- core_finance_entry_delete (1150)
CREATE FUNCTION core_finance_entry_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_finance_period_fixed';
END
$$;
CREATE TRIGGER core_finance_entry_delete BEFORE DELETE ON core_finance_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_entry_delete();

-- core_finance_entry_line -------------------------------------------------------------------------

-- core_finance_entry_line_insert (1150)
CREATE FUNCTION core_finance_entry_line_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_finance_period p WHERE p.id = NEW.period_id
      AND p.state = 'closing') OR NOT EXISTS (SELECT 1 FROM core_finance_entry e
      WHERE e.period_id = NEW.period_id AND e.entry_key = NEW.entry_key)
      OR EXISTS (SELECT 1 FROM core_finance_entry_line l WHERE l.period_id = NEW.period_id
      AND l.entry_key = NEW.entry_key AND l.n = NEW.n) THEN
    RAISE EXCEPTION 'core_finance_period_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_finance_entry_line_insert BEFORE INSERT ON core_finance_entry_line
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_entry_line_insert();

-- core_finance_entry_line_update (1150)
CREATE FUNCTION core_finance_entry_line_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_finance_period_fixed';
END
$$;
CREATE TRIGGER core_finance_entry_line_update BEFORE UPDATE ON core_finance_entry_line
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_entry_line_update();

-- core_finance_entry_line_delete (1150)
CREATE FUNCTION core_finance_entry_line_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_finance_period_fixed';
END
$$;
CREATE TRIGGER core_finance_entry_line_delete BEFORE DELETE ON core_finance_entry_line
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_entry_line_delete();

-- core_finance_row --------------------------------------------------------------------------------

-- core_finance_row_insert (1150)
CREATE FUNCTION core_finance_row_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_finance_period p WHERE p.id = NEW.period_id
      AND p.state = 'closing') OR EXISTS (SELECT 1 FROM core_finance_row r
      WHERE r.period_id = NEW.period_id AND r.report = NEW.report AND r.n = NEW.n) THEN
    RAISE EXCEPTION 'core_finance_period_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_finance_row_insert BEFORE INSERT ON core_finance_row
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_row_insert();

-- core_finance_row_update (1150)
CREATE FUNCTION core_finance_row_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.period_id IS DISTINCT FROM OLD.period_id OR NEW.report IS DISTINCT FROM OLD.report
      OR NEW.n IS DISTINCT FROM OLD.n OR NEW.person_id IS DISTINCT FROM OLD.person_id
      OR NEW.data IS DISTINCT FROM OLD.data OR OLD.person_id IS NULL
      OR NEW.name IS DISTINCT FROM 'Erased person' OR NEW.email IS NOT NULL THEN
    RAISE EXCEPTION 'core_finance_period_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_finance_row_update BEFORE UPDATE ON core_finance_row
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_row_update();

-- core_finance_row_delete (1150)
CREATE FUNCTION core_finance_row_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_finance_period_fixed';
END
$$;
CREATE TRIGGER core_finance_row_delete BEFORE DELETE ON core_finance_row
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_row_delete();

-- core_finance_counted ----------------------------------------------------------------------------

-- core_finance_counted_insert (1150)
CREATE FUNCTION core_finance_counted_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_finance_period p WHERE p.id = NEW.period_id
      AND p.state = 'closing' AND p.month = NEW.month)
      OR EXISTS (SELECT 1 FROM core_finance_counted c WHERE c.source_kind = NEW.source_kind
      AND c.source_id = NEW.source_id AND c.period_id = NEW.period_id) THEN
    RAISE EXCEPTION 'core_finance_period_fixed';
  END IF;
  -- Counted once: never in two months' closed versions.
  IF EXISTS (SELECT 1 FROM core_finance_counted c
      JOIN core_finance_period p ON p.id = c.period_id WHERE c.source_kind = NEW.source_kind
      AND c.source_id = NEW.source_id AND c.month != NEW.month AND p.state = 'closed') THEN
    RAISE EXCEPTION 'core_finance_counted_twice';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_finance_counted_insert BEFORE INSERT ON core_finance_counted
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_counted_insert();

-- core_finance_counted_update (1150)
CREATE FUNCTION core_finance_counted_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_finance_period_fixed';
END
$$;
CREATE TRIGGER core_finance_counted_update BEFORE UPDATE ON core_finance_counted
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_counted_update();

-- core_finance_counted_delete (1150)
CREATE FUNCTION core_finance_counted_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_finance_period_fixed';
END
$$;
CREATE TRIGGER core_finance_counted_delete BEFORE DELETE ON core_finance_counted
  FOR EACH ROW
  EXECUTE FUNCTION core_finance_counted_delete();

-- core_payout -------------------------------------------------------------------------------------

-- core_payout_insert (1151)
CREATE FUNCTION core_payout_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_payout p WHERE p.provider = NEW.provider AND p.ref = NEW.ref)
      OR NEW.line_count != (SELECT count(*) FROM core_payout_line l
      WHERE l.provider = NEW.provider AND l.payout_ref = NEW.ref)
      OR NEW.lines_net != (SELECT coalesce(sum(l.amount - l.fee), 0) FROM core_payout_line l
      WHERE l.provider = NEW.provider AND l.payout_ref = NEW.ref) OR ((NOT NEW.itemised)
      AND NEW.line_count != 0) THEN
    RAISE EXCEPTION 'core_payout_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_payout_insert BEFORE INSERT ON core_payout
  FOR EACH ROW
  EXECUTE FUNCTION core_payout_insert();

-- core_payout_update (1151)
CREATE FUNCTION core_payout_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_payout_fixed';
END
$$;
CREATE TRIGGER core_payout_update BEFORE UPDATE ON core_payout
  FOR EACH ROW
  EXECUTE FUNCTION core_payout_update();

-- core_payout_delete (1151)
CREATE FUNCTION core_payout_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_payout_fixed';
END
$$;
CREATE TRIGGER core_payout_delete BEFORE DELETE ON core_payout
  FOR EACH ROW
  EXECUTE FUNCTION core_payout_delete();

-- core_payout_line --------------------------------------------------------------------------------

-- core_payout_line_insert (1151)
CREATE FUNCTION core_payout_line_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_payout_line l WHERE l.provider = NEW.provider
      AND l.ref = NEW.ref) OR EXISTS (SELECT 1 FROM core_payout p WHERE p.provider = NEW.provider
      AND p.ref = NEW.payout_ref) THEN
    RAISE EXCEPTION 'core_payout_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_payout_line_insert BEFORE INSERT ON core_payout_line
  FOR EACH ROW
  EXECUTE FUNCTION core_payout_line_insert();

-- core_payout_line_update (1151)
CREATE FUNCTION core_payout_line_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_payout_fixed';
END
$$;
CREATE TRIGGER core_payout_line_update BEFORE UPDATE ON core_payout_line
  FOR EACH ROW
  EXECUTE FUNCTION core_payout_line_update();

-- core_payout_line_delete (1151)
CREATE FUNCTION core_payout_line_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_payout_fixed';
END
$$;
CREATE TRIGGER core_payout_line_delete BEFORE DELETE ON core_payout_line
  FOR EACH ROW
  EXECUTE FUNCTION core_payout_line_delete();

-- core_payout_failure -----------------------------------------------------------------------------

-- core_payout_failure_insert (1151)
CREATE FUNCTION core_payout_failure_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_payout_failure f WHERE f.provider = NEW.provider
      AND f.payout_ref = NEW.payout_ref) OR NOT EXISTS (SELECT 1 FROM core_payout p
      WHERE p.provider = NEW.provider AND p.ref = NEW.payout_ref) THEN
    RAISE EXCEPTION 'core_payout_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_payout_failure_insert BEFORE INSERT ON core_payout_failure
  FOR EACH ROW
  EXECUTE FUNCTION core_payout_failure_insert();

-- core_payout_failure_update (1151)
CREATE FUNCTION core_payout_failure_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_payout_fixed';
END
$$;
CREATE TRIGGER core_payout_failure_update BEFORE UPDATE ON core_payout_failure
  FOR EACH ROW
  EXECUTE FUNCTION core_payout_failure_update();

-- core_payout_failure_delete (1151)
CREATE FUNCTION core_payout_failure_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_payout_fixed';
END
$$;
CREATE TRIGGER core_payout_failure_delete BEFORE DELETE ON core_payout_failure
  FOR EACH ROW
  EXECUTE FUNCTION core_payout_failure_delete();

-- core_accounting_post ----------------------------------------------------------------------------

-- core_accounting_post_identity (1332)
CREATE FUNCTION core_accounting_post_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.reference IS DISTINCT FROM OLD.reference
      OR NEW.connection_id IS DISTINCT FROM OLD.connection_id THEN
    RAISE EXCEPTION 'core_accounting_post_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_accounting_post_14_identity BEFORE UPDATE OF id, reference, connection_id ON core_accounting_post
  FOR EACH ROW
  EXECUTE FUNCTION core_accounting_post_identity();

-- core_accounting_post_sent (1332)
CREATE FUNCTION core_accounting_post_sent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state IS DISTINCT FROM OLD.state OR NEW.connection_id IS DISTINCT FROM OLD.connection_id
      OR NEW.kind IS DISTINCT FROM OLD.kind OR NEW.source_kind IS DISTINCT FROM OLD.source_kind
      OR NEW.source_id IS DISTINCT FROM OLD.source_id OR NEW.n IS DISTINCT FROM OLD.n
      OR NEW.carries_date IS DISTINCT FROM OLD.carries_date
      OR NEW.belongs_date IS DISTINCT FROM OLD.belongs_date
      OR NEW.amount IS DISTINCT FROM OLD.amount OR NEW.lines IS DISTINCT FROM OLD.lines
      OR NEW.body IS DISTINCT FROM OLD.body OR NEW.request IS DISTINCT FROM OLD.request
      OR (NEW.detail IS DISTINCT FROM OLD.detail AND NEW.detail IS NOT NULL)
      OR NEW.depends_on IS DISTINCT FROM OLD.depends_on
      OR NEW.attempts IS DISTINCT FROM OLD.attempts
      OR NEW.next_attempt_at IS DISTINCT FROM OLD.next_attempt_at
      OR NEW.error_code IS DISTINCT FROM OLD.error_code
      OR NEW.error_text IS DISTINCT FROM OLD.error_text
      OR NEW.books_ref IS DISTINCT FROM OLD.books_ref OR NEW.sent_at IS DISTINCT FROM OLD.sent_at
      OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
      OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
      OR NEW.skipped_by IS DISTINCT FROM OLD.skipped_by
      OR NEW.skipped_at IS DISTINCT FROM OLD.skipped_at
      OR NEW.skip_reason IS DISTINCT FROM OLD.skip_reason
      OR NEW.applied_at IS DISTINCT FROM OLD.applied_at
      OR NEW.lookups IS DISTINCT FROM OLD.lookups OR NEW.unknowns IS DISTINCT FROM OLD.unknowns
      OR NEW.pending_action_id IS DISTINCT FROM OLD.pending_action_id
      OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'core_accounting_post_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_accounting_post_13_sent BEFORE UPDATE ON core_accounting_post
  FOR EACH ROW WHEN (OLD.state IN ('sent', 'skipped'))
  EXECUTE FUNCTION core_accounting_post_sent();

-- core_accounting_post_outcome (1332)
CREATE FUNCTION core_accounting_post_outcome() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT ((OLD.state = 'sending' AND NEW.state IN ('sent', 'retrying', 'held', 'unknown'))
      OR (OLD.state = 'unknown' AND NEW.state IN ('sent', 'queued', 'held'))) THEN
    RAISE EXCEPTION 'core_accounting_post_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_accounting_post_12_outcome BEFORE UPDATE OF state ON core_accounting_post
  FOR EACH ROW WHEN (OLD.state IN ('sending', 'unknown') AND NEW.state IS DISTINCT FROM OLD.state)
  EXECUTE FUNCTION core_accounting_post_outcome();

-- core_accounting_post_applied (1332)
CREATE FUNCTION core_accounting_post_applied() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.applied_at IS DISTINCT FROM OLD.applied_at
      OR NEW.state IN ('queued', 'sending', 'retrying', 'skipped', 'awaiting_approval') THEN
    RAISE EXCEPTION 'core_accounting_post_applied';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_accounting_post_11_applied BEFORE UPDATE ON core_accounting_post
  FOR EACH ROW WHEN (OLD.applied_at IS NOT NULL)
  EXECUTE FUNCTION core_accounting_post_applied();

-- core_accounting_post_claim (1332)
CREATE FUNCTION core_accounting_post_claim() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.request IS NULL OR OLD.state NOT IN ('queued', 'retrying') THEN
    RAISE EXCEPTION 'core_accounting_post_claim';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_accounting_post_10_claim BEFORE UPDATE OF state ON core_accounting_post
  FOR EACH ROW WHEN (NEW.state = 'sending' AND NEW.state IS DISTINCT FROM OLD.state)
  EXECUTE FUNCTION core_accounting_post_claim();

-- core_accounting_post_delete (1332)
CREATE FUNCTION core_accounting_post_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_accounting_post_fixed';
END
$$;
CREATE TRIGGER core_accounting_post_delete BEFORE DELETE ON core_accounting_post
  FOR EACH ROW WHEN (OLD.state IN ('sending', 'sent', 'unknown', 'skipped')
      OR OLD.applied_at IS NOT NULL)
  EXECUTE FUNCTION core_accounting_post_delete();

-- core_accounting_post_insert (1332)
CREATE FUNCTION core_accounting_post_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_accounting_post p WHERE p.id = NEW.id
      OR (p.connection_id = NEW.connection_id AND p.reference = NEW.reference)) THEN
    RAISE EXCEPTION 'core_accounting_post_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_accounting_post_insert BEFORE INSERT ON core_accounting_post
  FOR EACH ROW
  EXECUTE FUNCTION core_accounting_post_insert();

-- core_accounting_settings ------------------------------------------------------------------------

-- core_accounting_settings_start (1332)
CREATE FUNCTION core_accounting_settings_start() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_accounting_post p WHERE p.connection_id = NEW.connection_id
      AND (p.state IN ('sending', 'sent', 'unknown') OR p.applied_at IS NOT NULL)) THEN
    RAISE EXCEPTION 'core_accounting_start_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_accounting_settings_start BEFORE UPDATE OF start_date ON core_accounting_settings
  FOR EACH ROW WHEN (NEW.start_date IS DISTINCT FROM OLD.start_date)
  EXECUTE FUNCTION core_accounting_settings_start();

-- core_accounting_settings_start_replace (1332)
CREATE FUNCTION core_accounting_settings_start_replace() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_accounting_settings s WHERE s.id = NEW.id
      AND s.start_date IS DISTINCT FROM NEW.start_date)
      AND EXISTS (SELECT 1 FROM core_accounting_post p WHERE p.connection_id = NEW.connection_id
      AND (p.state IN ('sending', 'sent', 'unknown') OR p.applied_at IS NOT NULL)) THEN
    RAISE EXCEPTION 'core_accounting_start_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_accounting_settings_start_replace BEFORE INSERT ON core_accounting_settings
  FOR EACH ROW
  EXECUTE FUNCTION core_accounting_settings_start_replace();
