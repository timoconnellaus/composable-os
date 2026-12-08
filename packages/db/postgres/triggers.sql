-- The Postgres baseline's triggers, ported by hand from the SQLite migrations (stage 67 step 3).
-- Applied after baseline.sql. The conventions are in README.md beside this file; follow them for
-- every trigger ported later, so that the same rule codes are raised in the same order.
--
-- Ported so far (worked examples, 4 of the 369 SQLite triggers at schema version 1870):
--   core_write_guard_check            the write guard (0560, remade in 0670, 0690 and 0851)
--   core_staff_time_insert, _update   the staffed time claim (0811)
--   core_agreement_document_draft_rev an ordinary RAISE(ABORT) rule (0850)

-- core_write_guard (migration 0851's form): stores nothing. A statement inserts what the plan
-- read; the trigger compares it with what is there now and raises, or drops the row (SQLite's
-- RAISE(IGNORE) is RETURN NULL from a BEFORE row trigger).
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
  FOR EACH ROW EXECUTE FUNCTION core_write_guard_check();

-- core_staff_time (0811): one person cannot be staffed on two records whose times overlap.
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
  FOR EACH ROW EXECUTE FUNCTION core_staff_time_insert();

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
  FOR EACH ROW EXECUTE FUNCTION core_staff_time_update();

-- core_agreement_document (0850): a draft's revision moves one step at a time. SQLite's
-- "UPDATE OF … WHEN" is the same clause on Postgres; the function only raises.
CREATE FUNCTION core_agreement_document_draft_rev() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_draft_changed';
END
$$;
CREATE TRIGGER core_agreement_document_draft_rev BEFORE UPDATE OF draft_rev ON core_agreement_document
  FOR EACH ROW WHEN (NEW.draft_rev <> OLD.draft_rev + 1)
  EXECUTE FUNCTION core_agreement_document_draft_rev();
