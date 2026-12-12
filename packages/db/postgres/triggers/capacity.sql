-- The triggers of capacity, claims, staffed and booked time, and the write guards,
-- ported by hand from the SQLite migrations (stage 67 step 3). Applied after baseline.sql and
-- views.sql. The conventions are in ../README.md: each function has its SQLite trigger's name, and
-- so does its trigger, but for the order prefix (<table>_<nn>_…) where two triggers on one table
-- and event can refuse one write with different codes. The number after each name is the
-- migration that made the trigger's final form.

-- core_capacity -----------------------------------------------------------------------------------

-- core_capacity_refuse_update (0440): the message carries the numbers as JSON, as SQLite's json_object did (json_build_object keeps the keys' order; SQLite's scalar max is greatest, its operands never NULL here)
CREATE FUNCTION core_capacity_refuse_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '%', format('core_capacity_refused %s', json_build_object(
    'object', NEW.object_type,
    'record', NEW.record_id,
    'places', NEW.places,
    'held', OLD.held,
    'taken', OLD.taken,
    'asked', (NEW.held + NEW.taken) - (OLD.held + OLD.taken),
    'available', greatest(coalesce(OLD.places, NEW.places) - OLD.held - OLD.taken, 0)
  ));
  RETURN NEW;
END
$$;
CREATE TRIGGER core_capacity_refuse_update BEFORE UPDATE OF places, held, taken ON core_capacity
  FOR EACH ROW WHEN (NEW.places IS NOT NULL AND NEW.held + NEW.taken > NEW.places)
  EXECUTE FUNCTION core_capacity_refuse_update();

-- core_capacity_refuse_insert (0440): the message carries the numbers as JSON
CREATE FUNCTION core_capacity_refuse_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '%', format('core_capacity_refused %s', json_build_object(
    'object', NEW.object_type,
    'record', NEW.record_id,
    'places', NEW.places,
    'held', NEW.held,
    'taken', NEW.taken,
    'asked', 0,
    'available', 0
  ));
  RETURN NEW;
END
$$;
CREATE TRIGGER core_capacity_refuse_insert BEFORE INSERT ON core_capacity
  FOR EACH ROW WHEN (NEW.places IS NOT NULL AND NEW.held + NEW.taken > NEW.places)
  EXECUTE FUNCTION core_capacity_refuse_insert();

-- core_recurrence_guard ---------------------------------------------------------------------------

-- core_recurrence_guard_check (0810): stores nothing: raises when what the plan read has moved, else drops the row
CREATE FUNCTION core_recurrence_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- A missing occurrence (its date removed by a series change meanwhile) is stale too.
  IF NEW.kind = 'occurrence' AND coalesce((SELECT version FROM core_recurrence_occurrence
      WHERE object_type = NEW.object_type AND record_id = NEW.record_id), -1) <> NEW.expected THEN
    RAISE EXCEPTION 'core_recurrence_stale';
  ELSIF NEW.kind = 'occurrences' AND coalesce((SELECT sum(version) FROM core_recurrence_occurrence
      WHERE series_object = NEW.object_type AND series_id = NEW.record_id
        AND local_date >= NEW.from_date), 0) <> NEW.expected THEN
    RAISE EXCEPTION 'core_recurrence_stale';
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_recurrence_guard_check BEFORE INSERT ON core_recurrence_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_recurrence_guard_check();

-- core_staff_time ---------------------------------------------------------------------------------

-- core_staff_time_insert (0811): one person cannot be staffed on two records whose times overlap
CREATE FUNCTION core_staff_time_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM core_staff_time c
    WHERE c.account_id = NEW.account_id
      AND NOT (c.object_type = NEW.object_type AND c.record_id = NEW.record_id)
      AND c.ends > NEW.starts AND c.starts < NEW.ends
  ) THEN
    RAISE EXCEPTION 'core_staff_double_booked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_staff_time_insert BEFORE INSERT ON core_staff_time
  FOR EACH ROW
  EXECUTE FUNCTION core_staff_time_insert();

-- core_staff_time_update (0811)
CREATE FUNCTION core_staff_time_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM core_staff_time c
    WHERE c.account_id = NEW.account_id
      AND NOT (c.object_type = OLD.object_type AND c.record_id = OLD.record_id)
      AND NOT (c.object_type = NEW.object_type AND c.record_id = NEW.record_id)
      AND c.ends > NEW.starts AND c.starts < NEW.ends
  ) THEN
    RAISE EXCEPTION 'core_staff_double_booked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_staff_time_update BEFORE UPDATE ON core_staff_time
  FOR EACH ROW
  EXECUTE FUNCTION core_staff_time_update();

-- core_staff_offer --------------------------------------------------------------------------------

-- core_staff_offer_insert (0812)
CREATE FUNCTION core_staff_offer_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_staff_offer WHERE id = NEW.id) THEN
    RAISE EXCEPTION 'core_staff_offer_replaced';
  END IF;
  IF NEW.state <> 'open' THEN
    RAISE EXCEPTION 'core_staff_offer_closed';
  END IF;
  IF EXISTS (SELECT 1 FROM core_staff_offer
      WHERE object_type = NEW.object_type AND record_id = NEW.record_id AND state = 'open') THEN
    RAISE EXCEPTION 'core_staff_offer_open';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_staff_offer_insert BEFORE INSERT ON core_staff_offer
  FOR EACH ROW
  EXECUTE FUNCTION core_staff_offer_insert();

-- core_staff_offer_update (0812)
CREATE FUNCTION core_staff_offer_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.state <> 'open' THEN
    RAISE EXCEPTION 'core_staff_offer_closed';
  END IF;
  IF NEW.id <> OLD.id OR NEW.object_type <> OLD.object_type OR NEW.record_id <> OLD.record_id
      OR NEW.from_account IS DISTINCT FROM OLD.from_account
      OR NEW.to_account IS DISTINCT FROM OLD.to_account
      OR NEW.made_by <> OLD.made_by OR NEW.made_at <> OLD.made_at THEN
    RAISE EXCEPTION 'core_staff_offer_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_staff_offer_update BEFORE UPDATE ON core_staff_offer
  FOR EACH ROW
  EXECUTE FUNCTION core_staff_offer_update();

-- core_staff_guard --------------------------------------------------------------------------------

-- core_staff_guard_check (0812): stores nothing; actual is the count of the statement before it (SQLite's changes(), step 5's WITH … RETURNING)
CREATE FUNCTION core_staff_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.actual <> NEW.expected THEN
    RAISE EXCEPTION 'core_staff_changed';
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_staff_guard_check BEFORE INSERT ON core_staff_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_staff_guard_check();

-- core_write_guard --------------------------------------------------------------------------------

-- core_write_guard_check (0851): stores nothing. A statement inserts what the plan read; the trigger compares it with what is there now and raises, or drops the row (RAISE(IGNORE) is RETURN NULL)
CREATE FUNCTION core_write_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.kind = 'claimed' AND coalesce((SELECT held + taken FROM core_capacity
      WHERE object_type = NEW.object_type AND record_id = NEW.record_id), 0) <> NEW.expected THEN
    RAISE EXCEPTION 'core_recurrence_stale';
  ELSIF NEW.kind = 'series' AND coalesce((SELECT version FROM core_recurrence_series
      WHERE object_type = NEW.object_type AND record_id = NEW.record_id), 0) <> NEW.expected THEN
    RAISE EXCEPTION 'core_recurrence_stale';
  ELSIF NEW.kind = 'claimant' AND (SELECT count(*) FROM core_capacity_claim
      WHERE for_type = NEW.object_type AND for_id = NEW.record_id
        AND state IN ('held', 'confirmed')) <> NEW.expected THEN
    RAISE EXCEPTION 'core_claim_live';
  ELSIF NEW.kind = 'full' AND NOT EXISTS (SELECT 1 FROM core_capacity
      WHERE object_type = NEW.object_type AND record_id = NEW.record_id
        AND places IS NOT NULL AND held + taken >= places) THEN
    RAISE EXCEPTION 'core_waitlist_not_full';
  ELSIF NEW.kind = 'unmoved' AND (SELECT count(*) FROM core_transition_history
      WHERE object_type = NEW.object_type AND record_id = NEW.record_id) <> NEW.expected THEN
    RAISE EXCEPTION 'core_moved_meanwhile';
  ELSIF NEW.kind = 'held_cap' AND (SELECT count(*) FROM core_capacity_claim
      WHERE object_type = NEW.object_type AND record_id = NEW.record_id
        AND state = 'held' AND for_type <> 'waitlist') > NEW.expected THEN
    RAISE EXCEPTION 'core_holds_capped';
  ELSIF NEW.kind = 'agreements' AND coalesce((SELECT rev FROM core_agreement_rev
      WHERE id = 1), 0) <> NEW.expected THEN
    RAISE EXCEPTION 'core_agreements_changed';
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_write_guard_check BEFORE INSERT ON core_write_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_write_guard_check();

-- core_billable_claim -----------------------------------------------------------------------------

-- core_billable_claim_insert (1070): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_billable_claim_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_invoice_line l JOIN core_invoice i ON i.id = l.invoice_id
      WHERE l.id = NEW.invoice_line_id AND l.invoice_id = NEW.invoice_id AND i.state = 'draft') THEN
    RAISE EXCEPTION 'core_billable_claim_not_draft';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_billable_claim_insert BEFORE INSERT ON core_billable_claim
  FOR EACH ROW
  EXECUTE FUNCTION core_billable_claim_insert();

-- core_billable_claim_update (1070)
CREATE FUNCTION core_billable_claim_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_billable_claim_final';
END
$$;
CREATE TRIGGER core_billable_claim_update BEFORE UPDATE ON core_billable_claim
  FOR EACH ROW
  EXECUTE FUNCTION core_billable_claim_update();

-- core_thing_time ---------------------------------------------------------------------------------

-- core_thing_time_insert (1095)
CREATE FUNCTION core_thing_time_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT c.ends FROM core_thing_time c WHERE c.thing_object = NEW.thing_object
      AND c.thing_record = NEW.thing_record AND NOT (c.object_type = NEW.object_type
      AND c.record_id = NEW.record_id) AND c.starts < NEW.ends ORDER BY c.starts DESC LIMIT 1) > NEW.starts THEN
    RAISE EXCEPTION 'core_thing_double_booked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_thing_time_insert BEFORE INSERT ON core_thing_time
  FOR EACH ROW
  EXECUTE FUNCTION core_thing_time_insert();

-- core_thing_time_update (1095)
CREATE FUNCTION core_thing_time_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT c.ends FROM core_thing_time c WHERE c.thing_object = NEW.thing_object
      AND c.thing_record = NEW.thing_record AND NOT (c.object_type = OLD.object_type
      AND c.record_id = OLD.record_id AND c.thing_object = OLD.thing_object
      AND c.thing_record = OLD.thing_record) AND NOT (c.object_type = NEW.object_type
      AND c.record_id = NEW.record_id) AND c.starts < NEW.ends ORDER BY c.starts DESC LIMIT 1) > NEW.starts THEN
    RAISE EXCEPTION 'core_thing_double_booked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_thing_time_update BEFORE UPDATE ON core_thing_time
  FOR EACH ROW
  EXECUTE FUNCTION core_thing_time_update();
