-- The triggers of rostering: pay periods and lines, pay bases, time entries and leave,
-- ported by hand from the SQLite migrations (stage 67 step 3). Applied after baseline.sql and
-- views.sql. The conventions are in ../README.md: each function has its SQLite trigger's name, and
-- so does its trigger, but for the order prefix (<table>_<nn>_…) where two triggers on one table
-- and event can refuse one write with different codes. The number after each name is the
-- migration that made the trigger's final form.

-- core_pay_period ---------------------------------------------------------------------------------

-- core_pay_period_insert (0813)
CREATE FUNCTION core_pay_period_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state != 'locking' OR EXISTS (SELECT 1 FROM core_pay_period p WHERE p.id = NEW.id) THEN
    RAISE EXCEPTION 'core_pay_period_fixed';
  END IF;
  -- Two locks of one period at once: the second finds the first's version (it is held).
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.start_date = NEW.start_date
      AND p.version = NEW.version) THEN
    RAISE EXCEPTION 'core_pay_period_held';
  END IF;
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND p.starts < NEW.ends AND p.ends > NEW.starts) THEN
    RAISE EXCEPTION 'core_pay_period_overlap';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_pay_period_insert BEFORE INSERT ON core_pay_period
  FOR EACH ROW
  EXECUTE FUNCTION core_pay_period_insert();

-- core_pay_period_update (0813)
CREATE FUNCTION core_pay_period_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.start_date IS DISTINCT FROM OLD.start_date
      OR NEW.end_date IS DISTINCT FROM OLD.end_date OR NEW.zone IS DISTINCT FROM OLD.zone
      OR NEW.starts IS DISTINCT FROM OLD.starts OR NEW.ends IS DISTINCT FROM OLD.ends
      OR NEW.version IS DISTINCT FROM OLD.version OR NEW.locked_by IS DISTINCT FROM OLD.locked_by
      OR NEW.locked_at IS DISTINCT FROM OLD.locked_at OR NOT ((OLD.state = 'locking'
      AND NEW.state = 'locked' AND NEW.reopened_by IS NULL) OR (OLD.state = 'locked'
      AND NEW.state = 'reopened')) THEN
    RAISE EXCEPTION 'core_pay_period_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_pay_period_update BEFORE UPDATE ON core_pay_period
  FOR EACH ROW
  EXECUTE FUNCTION core_pay_period_update();

-- core_pay_period_delete (0813)
CREATE FUNCTION core_pay_period_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_pay_period_fixed';
END
$$;
CREATE TRIGGER core_pay_period_delete BEFORE DELETE ON core_pay_period
  FOR EACH ROW
  EXECUTE FUNCTION core_pay_period_delete();

-- core_pay_line -----------------------------------------------------------------------------------

-- core_pay_line_insert (0813)
CREATE FUNCTION core_pay_line_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_pay_period p WHERE p.id = NEW.period_id
      AND p.state = 'locking') OR EXISTS (SELECT 1 FROM core_pay_line l
      WHERE l.period_id = NEW.period_id AND l.n = NEW.n) THEN
    RAISE EXCEPTION 'core_pay_period_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_pay_line_insert BEFORE INSERT ON core_pay_line
  FOR EACH ROW
  EXECUTE FUNCTION core_pay_line_insert();

-- core_pay_line_update (0813)
CREATE FUNCTION core_pay_line_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_pay_period_fixed';
END
$$;
CREATE TRIGGER core_pay_line_update BEFORE UPDATE ON core_pay_line
  FOR EACH ROW
  EXECUTE FUNCTION core_pay_line_update();

-- core_pay_line_delete (0813)
CREATE FUNCTION core_pay_line_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_pay_period_fixed';
END
$$;
CREATE TRIGGER core_pay_line_delete BEFORE DELETE ON core_pay_line
  FOR EACH ROW
  EXECUTE FUNCTION core_pay_line_delete();

-- core_staff_pay_basis ----------------------------------------------------------------------------

-- core_staff_pay_basis_insert (0813)
CREATE FUNCTION core_staff_pay_basis_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND p.end_date >= NEW.from_date) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_staff_pay_basis_insert BEFORE INSERT ON core_staff_pay_basis
  FOR EACH ROW
  EXECUTE FUNCTION core_staff_pay_basis_insert();

-- core_staff_pay_basis_update (0813)
CREATE FUNCTION core_staff_pay_basis_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND (p.end_date >= NEW.from_date OR p.end_date >= OLD.from_date)) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_staff_pay_basis_update BEFORE UPDATE ON core_staff_pay_basis
  FOR EACH ROW
  EXECUTE FUNCTION core_staff_pay_basis_update();

-- core_staff_pay_basis_delete (0813)
CREATE FUNCTION core_staff_pay_basis_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND p.end_date >= OLD.from_date) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_staff_pay_basis_delete BEFORE DELETE ON core_staff_pay_basis
  FOR EACH ROW
  EXECUTE FUNCTION core_staff_pay_basis_delete();

-- core_staff_not_worked ---------------------------------------------------------------------------

-- core_staff_not_worked_insert (0813)
CREATE FUNCTION core_staff_not_worked_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND ((p.ends > NEW.starts AND p.starts <= NEW.starts)
      OR EXISTS (SELECT 1 FROM core_staff_not_worked m WHERE m.object_type = NEW.object_type
      AND m.record_id = NEW.record_id AND p.ends > m.starts AND p.starts <= m.starts))) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_staff_not_worked_insert BEFORE INSERT ON core_staff_not_worked
  FOR EACH ROW
  EXECUTE FUNCTION core_staff_not_worked_insert();

-- core_staff_not_worked_update (0813)
CREATE FUNCTION core_staff_not_worked_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND ((p.ends > NEW.starts AND p.starts <= NEW.starts) OR (p.ends > OLD.starts
      AND p.starts <= OLD.starts) OR EXISTS (SELECT 1 FROM core_staff_not_worked m
      WHERE m.object_type = NEW.object_type AND m.record_id = NEW.record_id AND p.ends > m.starts
      AND p.starts <= m.starts))) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_staff_not_worked_update BEFORE UPDATE ON core_staff_not_worked
  FOR EACH ROW
  EXECUTE FUNCTION core_staff_not_worked_update();

-- core_staff_not_worked_delete (0813)
CREATE FUNCTION core_staff_not_worked_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND p.ends > OLD.starts AND p.starts <= OLD.starts) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_staff_not_worked_delete BEFORE DELETE ON core_staff_not_worked
  FOR EACH ROW
  EXECUTE FUNCTION core_staff_not_worked_delete();

-- core_time_entry ---------------------------------------------------------------------------------

-- core_time_entry_overlap_insert (1270)
CREATE FUNCTION core_time_entry_overlap_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- A second open entry (of twenty starts at once, all but one): said as such, before the overlap
  -- it also is.
  IF NEW.ends IS NULL AND EXISTS (SELECT 1 FROM core_time_entry e
      WHERE e.account_id = NEW.account_id AND e.id IS DISTINCT FROM NEW.id AND e.ends IS NULL) THEN
    RAISE EXCEPTION 'core_time_open';
  END IF;
  IF EXISTS (SELECT 1 FROM core_time_entry e WHERE e.account_id = NEW.account_id
      AND e.id IS DISTINCT FROM NEW.id AND coalesce(e.ends, 9223372036854775807) > NEW.starts
      AND e.starts < coalesce(NEW.ends, 9223372036854775807)) THEN
    RAISE EXCEPTION 'core_time_overlap';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_time_entry_11_overlap_insert BEFORE INSERT ON core_time_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_time_entry_overlap_insert();

-- core_time_entry_overlap_update (1270)
CREATE FUNCTION core_time_entry_overlap_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- A second open entry (of twenty starts at once, all but one): said as such, before the overlap
  -- it also is.
  IF NEW.ends IS NULL AND EXISTS (SELECT 1 FROM core_time_entry e
      WHERE e.account_id = NEW.account_id AND e.id IS DISTINCT FROM OLD.id
      AND e.id IS DISTINCT FROM NEW.id AND e.ends IS NULL) THEN
    RAISE EXCEPTION 'core_time_open';
  END IF;
  IF EXISTS (SELECT 1 FROM core_time_entry e WHERE e.account_id = NEW.account_id
      AND e.id IS DISTINCT FROM OLD.id AND e.id IS DISTINCT FROM NEW.id
      AND coalesce(e.ends, 9223372036854775807) > NEW.starts
      AND e.starts < coalesce(NEW.ends, 9223372036854775807)) THEN
    RAISE EXCEPTION 'core_time_overlap';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_time_entry_11_overlap_update BEFORE UPDATE ON core_time_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_time_entry_overlap_update();

-- core_time_entry_paylock_insert (1272)
CREATE FUNCTION core_time_entry_paylock_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND p.ends > NEW.starts AND p.starts <= NEW.starts)
      OR EXISTS (SELECT 1 FROM core_time_entry e
      JOIN core_pay_period p ON p.state IN ('locking', 'locked') AND p.ends > e.starts
      AND p.starts <= e.starts WHERE e.id = NEW.id) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_time_entry_10_paylock_insert BEFORE INSERT ON core_time_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_time_entry_paylock_insert();

-- core_time_entry_paylock_update (1272)
CREATE FUNCTION core_time_entry_paylock_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND ((p.ends > NEW.starts AND p.starts <= NEW.starts) OR (p.ends > OLD.starts
      AND p.starts <= OLD.starts))) OR EXISTS (SELECT 1 FROM core_time_entry e
      JOIN core_pay_period p ON p.state IN ('locking', 'locked') AND p.ends > e.starts
      AND p.starts <= e.starts WHERE e.id = NEW.id AND e.id IS DISTINCT FROM OLD.id) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_time_entry_10_paylock_update BEFORE UPDATE ON core_time_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_time_entry_paylock_update();

-- core_time_entry_paylock_delete (1272)
CREATE FUNCTION core_time_entry_paylock_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND p.ends > OLD.starts AND p.starts <= OLD.starts) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_time_entry_paylock_delete BEFORE DELETE ON core_time_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_time_entry_paylock_delete();

-- core_leave_request ------------------------------------------------------------------------------

-- core_leave_request_insert (1271)
CREATE FUNCTION core_leave_request_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_leave_request WHERE id = NEW.id) THEN
    RAISE EXCEPTION 'core_leave_request_fixed';
  END IF;
  IF NEW.state != 'requested' THEN
    RAISE EXCEPTION 'core_leave_request_closed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_leave_request_11_insert BEFORE INSERT ON core_leave_request
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_request_insert();

-- core_leave_request_update (1271)
CREATE FUNCTION core_leave_request_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.state = 'approved' AND NEW.state = 'cancelled'
      AND (EXISTS (SELECT 1 FROM core_staff_away WHERE leave_request = OLD.id)
      OR (EXISTS (SELECT 1 FROM core_leave_balance_entry WHERE request_id = OLD.id
      AND why = 'approved') AND NOT EXISTS (SELECT 1 FROM core_leave_balance_entry
      WHERE request_id = OLD.id AND why = 'cancelled'))) THEN
    RAISE EXCEPTION 'core_leave_request_held';
  END IF;
  IF NOT ((OLD.state = 'requested' AND NEW.state IN ('approved', 'declined', 'cancelled'))
      OR (OLD.state = 'approved' AND NEW.state = 'cancelled') OR (NEW.state = OLD.state
      AND NEW.note IS NULL AND OLD.note IS NOT NULL)) THEN
    RAISE EXCEPTION 'core_leave_request_closed';
  END IF;
  IF NEW.id != OLD.id OR NEW.account_id != OLD.account_id OR NEW.type_id != OLD.type_id
      OR NEW.start_date != OLD.start_date OR NEW.end_date != OLD.end_date
      OR NEW.start_time IS DISTINCT FROM OLD.start_time
      OR NEW.end_time IS DISTINCT FROM OLD.end_time OR NEW.zone != OLD.zone
      OR NEW.starts_at != OLD.starts_at OR NEW.ends_at != OLD.ends_at
      OR NEW.asked_by != OLD.asked_by OR NEW.asked_at != OLD.asked_at
      OR (NEW.note IS DISTINCT FROM OLD.note AND NEW.note IS NOT NULL) THEN
    RAISE EXCEPTION 'core_leave_request_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_leave_request_11_update BEFORE UPDATE ON core_leave_request
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_request_update();

-- core_leave_request_delete (1271)
CREATE FUNCTION core_leave_request_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.state = 'approved' THEN
    RAISE EXCEPTION 'core_leave_request_fixed';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_leave_request_11_delete BEFORE DELETE ON core_leave_request
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_request_delete();

-- core_leave_request_paylock_insert (1272)
CREATE FUNCTION core_leave_request_paylock_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND p.start_date <= NEW.end_date AND p.end_date >= NEW.start_date)
      OR EXISTS (SELECT 1 FROM core_leave_request r
      JOIN core_pay_period p ON p.state IN ('locking', 'locked') AND p.start_date <= r.end_date
      AND p.end_date >= r.start_date WHERE r.id = NEW.id) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_leave_request_10_paylock_insert BEFORE INSERT ON core_leave_request
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_request_paylock_insert();

-- core_leave_request_paylock_update (1272)
CREATE FUNCTION core_leave_request_paylock_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND ((p.start_date <= NEW.end_date AND p.end_date >= NEW.start_date)
      OR (p.start_date <= OLD.end_date AND p.end_date >= OLD.start_date)))
      OR EXISTS (SELECT 1 FROM core_leave_request r
      JOIN core_pay_period p ON p.state IN ('locking', 'locked') AND p.start_date <= r.end_date
      AND p.end_date >= r.start_date WHERE r.id = NEW.id AND r.id IS DISTINCT FROM OLD.id) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_leave_request_10_paylock_update BEFORE UPDATE ON core_leave_request
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_request_paylock_update();

-- core_leave_request_paylock_delete (1272)
CREATE FUNCTION core_leave_request_paylock_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND p.start_date <= OLD.end_date AND p.end_date >= OLD.start_date) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_leave_request_10_paylock_delete BEFORE DELETE ON core_leave_request
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_request_paylock_delete();

-- core_leave_day ----------------------------------------------------------------------------------

-- core_leave_day_insert (1271)
CREATE FUNCTION core_leave_day_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_leave_request r WHERE r.id = NEW.request_id
      AND r.state = 'requested') THEN
    RAISE EXCEPTION 'core_leave_request_closed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_leave_day_11_insert BEFORE INSERT ON core_leave_day
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_day_insert();

-- core_leave_day_update (1271)
CREATE FUNCTION core_leave_day_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_leave_request r WHERE r.id = OLD.request_id
      AND r.state = 'requested') THEN
    RAISE EXCEPTION 'core_leave_request_closed';
  END IF;
  IF NEW.request_id != OLD.request_id OR NEW.date != OLD.date THEN
    RAISE EXCEPTION 'core_leave_request_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_leave_day_11_update BEFORE UPDATE ON core_leave_day
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_day_update();

-- core_leave_day_delete (1271)
CREATE FUNCTION core_leave_day_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_leave_request r WHERE r.id = OLD.request_id
      AND r.state = 'approved') THEN
    RAISE EXCEPTION 'core_leave_request_fixed';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_leave_day_11_delete BEFORE DELETE ON core_leave_day
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_day_delete();

-- core_leave_day_paylock_insert (1272)
CREATE FUNCTION core_leave_day_paylock_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND p.start_date <= NEW.date AND p.end_date >= NEW.date) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_leave_day_10_paylock_insert BEFORE INSERT ON core_leave_day
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_day_paylock_insert();

-- core_leave_day_paylock_update (1272)
CREATE FUNCTION core_leave_day_paylock_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND ((p.start_date <= NEW.date AND p.end_date >= NEW.date) OR (p.start_date <= OLD.date
      AND p.end_date >= OLD.date))) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_leave_day_10_paylock_update BEFORE UPDATE ON core_leave_day
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_day_paylock_update();

-- core_leave_day_paylock_delete (1272)
CREATE FUNCTION core_leave_day_paylock_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND p.start_date <= OLD.date AND p.end_date >= OLD.date) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_leave_day_10_paylock_delete BEFORE DELETE ON core_leave_day
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_day_paylock_delete();

-- core_leave_balance_entry ------------------------------------------------------------------------

-- core_leave_balance_entry_insert (1271)
CREATE FUNCTION core_leave_balance_entry_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_leave_balance_entry WHERE id = NEW.id) THEN
    RAISE EXCEPTION 'core_leave_balance_fixed';
  END IF;
  IF NEW.why = 'approved' AND EXISTS (SELECT 1 FROM core_leave_type t WHERE t.id = NEW.type_id
      AND t.below_zero = 'refuse') AND NEW.amount + coalesce((SELECT sum(e.amount) FROM core_leave_balance_entry e
      WHERE e.account_id = NEW.account_id AND e.type_id = NEW.type_id), 0) < 0 THEN
    RAISE EXCEPTION 'core_leave_below_zero';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_leave_balance_entry_11_insert BEFORE INSERT ON core_leave_balance_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_balance_entry_insert();

-- core_leave_balance_entry_update (1271)
CREATE FUNCTION core_leave_balance_entry_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_leave_balance_fixed';
END
$$;
CREATE TRIGGER core_leave_balance_entry_11_update BEFORE UPDATE ON core_leave_balance_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_balance_entry_update();

-- core_leave_balance_entry_delete (1271)
CREATE FUNCTION core_leave_balance_entry_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_leave_balance_fixed';
END
$$;
CREATE TRIGGER core_leave_balance_entry_11_delete BEFORE DELETE ON core_leave_balance_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_balance_entry_delete();

-- core_leave_balance_entry_paylock_insert (1272)
CREATE FUNCTION core_leave_balance_entry_paylock_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.request_id IS NOT NULL AND EXISTS (SELECT 1 FROM core_leave_request r
      JOIN core_pay_period p ON p.state IN ('locking', 'locked') AND p.start_date <= r.end_date
      AND p.end_date >= r.start_date WHERE r.id = NEW.request_id) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_leave_balance_entry_10_paylock_insert BEFORE INSERT ON core_leave_balance_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_balance_entry_paylock_insert();

-- core_leave_balance_entry_paylock_update (1272)
CREATE FUNCTION core_leave_balance_entry_paylock_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_leave_request r
      JOIN core_pay_period p ON p.state IN ('locking', 'locked') AND p.start_date <= r.end_date
      AND p.end_date >= r.start_date WHERE r.id = OLD.request_id OR r.id = NEW.request_id) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_leave_balance_entry_10_paylock_update BEFORE UPDATE ON core_leave_balance_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_balance_entry_paylock_update();

-- core_leave_balance_entry_paylock_delete (1272)
CREATE FUNCTION core_leave_balance_entry_paylock_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_leave_request r
      JOIN core_pay_period p ON p.state IN ('locking', 'locked') AND p.start_date <= r.end_date
      AND p.end_date >= r.start_date WHERE r.id = OLD.request_id) THEN
    RAISE EXCEPTION 'core_pay_period_locked';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_leave_balance_entry_10_paylock_delete BEFORE DELETE ON core_leave_balance_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_balance_entry_paylock_delete();

-- core_leave_type ---------------------------------------------------------------------------------

-- core_leave_type_update (1271)
CREATE FUNCTION core_leave_type_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.unit != OLD.unit OR NEW.id != OLD.id) AND (EXISTS (SELECT 1 FROM core_leave_request
      WHERE type_id = OLD.id) OR EXISTS (SELECT 1 FROM core_leave_balance_entry
      WHERE type_id = OLD.id)) THEN
    RAISE EXCEPTION 'core_leave_type_used';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_leave_type_update BEFORE UPDATE ON core_leave_type
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_type_update();

-- core_leave_type_delete (1271)
CREATE FUNCTION core_leave_type_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_leave_request WHERE type_id = OLD.id)
      OR EXISTS (SELECT 1 FROM core_leave_balance_entry WHERE type_id = OLD.id) THEN
    RAISE EXCEPTION 'core_leave_type_used';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_leave_type_delete BEFORE DELETE ON core_leave_type
  FOR EACH ROW
  EXECUTE FUNCTION core_leave_type_delete();

-- core_pay_leave_line -----------------------------------------------------------------------------

-- core_pay_leave_line_insert (1272)
CREATE FUNCTION core_pay_leave_line_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_pay_period p WHERE p.id = NEW.period_id
      AND p.state = 'locking') OR EXISTS (SELECT 1 FROM core_pay_leave_line l
      WHERE l.period_id = NEW.period_id AND l.n = NEW.n) THEN
    RAISE EXCEPTION 'core_pay_period_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_pay_leave_line_insert BEFORE INSERT ON core_pay_leave_line
  FOR EACH ROW
  EXECUTE FUNCTION core_pay_leave_line_insert();

-- core_pay_leave_line_update (1272)
CREATE FUNCTION core_pay_leave_line_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_pay_period_fixed';
END
$$;
CREATE TRIGGER core_pay_leave_line_update BEFORE UPDATE ON core_pay_leave_line
  FOR EACH ROW
  EXECUTE FUNCTION core_pay_leave_line_update();

-- core_pay_leave_line_delete (1272)
CREATE FUNCTION core_pay_leave_line_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_pay_period_fixed';
END
$$;
CREATE TRIGGER core_pay_leave_line_delete BEFORE DELETE ON core_pay_leave_line
  FOR EACH ROW
  EXECUTE FUNCTION core_pay_leave_line_delete();
