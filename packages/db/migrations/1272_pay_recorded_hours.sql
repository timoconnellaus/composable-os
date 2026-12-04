-- Migration 1272: pay counts approved recorded hours (stage 58 step 3, ADR 0852; amends ADR 0627).
--
-- From the date a business starts paying from recorded hours (Rostering's `recordedFrom`, empty
-- by default), a person counted by time is paid from their approved time entries: a shift with
-- approved entries counts their minutes less breaks, a shift with none counts its rostered time and
-- is flagged not recorded, and an approved entry with no shift (a job, other work) is a line of its
-- own. Every approved leave day in a locked period is a leave line, in its own table (a leave line
-- is anyone's, counted or not, so it is not a core_pay_line, whose basis is by time or by class).
--
-- 1. core_pay_line gains where each line's minutes came from and what was recorded. The defaults
--    read every line locked before this migration exactly as it was: a roster line, nothing
--    recorded, nothing flagged; `rostered_minutes` null reads as the shift plus its set-up and
--    pack-down minutes (the code fills it in), which is what such a line counted.
-- 2. core_pay_leave_line: a locked version's leave lines, written only into a version being
--    locked, never changed or removed (as core_pay_line's).
-- 3. The lock over time and leave: no entry dated in a locked period (by its start, as a shift is),
--    and no leave request, leave day or the host's balance entry for a request with a date in one,
--    is made, changed or removed, by any writer or statement shape. D1 runs with recursive
--    triggers off, so the rows an INSERT OR REPLACE or an UPDATE OR REPLACE deletes fire no delete
--    trigger: each BEFORE INSERT also refuses replacing a row it protects, and each BEFORE UPDATE
--    reads the row before and after. These are created after the tables' own triggers, so SQLite
--    fires them first: a change inside a locked period is refused as such.

ALTER TABLE core_pay_line ADD COLUMN source TEXT NOT NULL DEFAULT 'roster'
  CHECK (source IN ('roster', 'entry'));
-- The shift's minutes plus its set-up and pack-down minutes; null on a line locked before this
-- migration (read as exactly that). 0 on an entry line with no shift.
ALTER TABLE core_pay_line ADD COLUMN rostered_minutes INTEGER
  CHECK (rostered_minutes IS NULL OR rostered_minutes >= 0);
-- The approved entries' minutes, start to finish, before their breaks are taken off.
ALTER TABLE core_pay_line ADD COLUMN recorded_minutes INTEGER NOT NULL DEFAULT 0
  CHECK (recorded_minutes >= 0);
ALTER TABLE core_pay_line ADD COLUMN break_minutes INTEGER NOT NULL DEFAULT 0
  CHECK (break_minutes >= 0);
-- How many approved entries the line counts.
ALTER TABLE core_pay_line ADD COLUMN entries INTEGER NOT NULL DEFAULT 0 CHECK (entries >= 0);
-- A shift of a person counted by time, on or after the switch date, with no approved entry: it
-- counts its rostered time and is for review.
ALTER TABLE core_pay_line ADD COLUMN not_recorded INTEGER NOT NULL DEFAULT 0
  CHECK (not_recorded IN (0, 1));
-- Who approved its entries (names, '; ' separated; "Matched the roster" for the host's own).
ALTER TABLE core_pay_line ADD COLUMN approved_by TEXT;

-- One approved leave day of a locked period (ADR 0852): who, the date, the type as it was named,
-- whether it is paid (a label for payroll, never a rate), its unit and the amount approved
-- (integers: minutes for an hours type, hundredths of a day for a days type), and who approved it.
-- The person's name and email are kept as they were, as core_pay_line's are.
CREATE TABLE core_pay_leave_line (
  period_id TEXT NOT NULL,
  n INTEGER NOT NULL,
  account_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  request_id TEXT NOT NULL,
  local_date TEXT NOT NULL CHECK (local_date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  type_id TEXT NOT NULL,
  type_name TEXT NOT NULL,
  paid INTEGER NOT NULL CHECK (paid IN (0, 1)),
  unit TEXT NOT NULL CHECK (unit IN ('hours', 'days')),
  amount INTEGER NOT NULL CHECK (amount >= 0),
  approved_by TEXT,
  PRIMARY KEY (period_id, n)
) WITHOUT ROWID;

CREATE INDEX core_pay_leave_line_account ON core_pay_leave_line (period_id, account_id);

CREATE TRIGGER core_pay_leave_line_insert
BEFORE INSERT ON core_pay_leave_line
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_fixed')
  WHERE NOT EXISTS (SELECT 1 FROM core_pay_period p WHERE p.id = NEW.period_id
      AND p.state = 'locking')
    OR EXISTS (SELECT 1 FROM core_pay_leave_line l WHERE l.period_id = NEW.period_id
      AND l.n = NEW.n);
END;

CREATE TRIGGER core_pay_leave_line_update
BEFORE UPDATE ON core_pay_leave_line
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_fixed');
END;

CREATE TRIGGER core_pay_leave_line_delete
BEFORE DELETE ON core_pay_leave_line
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_fixed');
END;

-- A time entry belongs to the period its start is in (as a shift does). Read through the index on
-- the periods by state and end, never every past period.
CREATE TRIGGER core_time_entry_paylock_insert
BEFORE INSERT ON core_time_entry
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_locked')
  WHERE EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND p.ends > NEW.starts AND p.starts <= NEW.starts)
    OR EXISTS (SELECT 1 FROM core_time_entry e JOIN core_pay_period p
      ON p.state IN ('locking', 'locked') AND p.ends > e.starts AND p.starts <= e.starts
      WHERE e.id = NEW.id);
END;

CREATE TRIGGER core_time_entry_paylock_update
BEFORE UPDATE ON core_time_entry
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_locked')
  WHERE EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND ((p.ends > NEW.starts AND p.starts <= NEW.starts)
        OR (p.ends > OLD.starts AND p.starts <= OLD.starts)))
    OR EXISTS (SELECT 1 FROM core_time_entry e JOIN core_pay_period p
      ON p.state IN ('locking', 'locked') AND p.ends > e.starts AND p.starts <= e.starts
      WHERE e.id = NEW.id AND e.id IS NOT OLD.id);
END;

CREATE TRIGGER core_time_entry_paylock_delete
BEFORE DELETE ON core_time_entry
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_locked')
  WHERE EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
    AND p.ends > OLD.starts AND p.starts <= OLD.starts);
END;

-- A leave request with any date in a locked period (local dates, as leave is asked).
CREATE TRIGGER core_leave_request_paylock_insert
BEFORE INSERT ON core_leave_request
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_locked')
  WHERE EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND p.start_date <= NEW.end_date AND p.end_date >= NEW.start_date)
    OR EXISTS (SELECT 1 FROM core_leave_request r JOIN core_pay_period p
      ON p.state IN ('locking', 'locked') AND p.start_date <= r.end_date
        AND p.end_date >= r.start_date
      WHERE r.id = NEW.id);
END;

CREATE TRIGGER core_leave_request_paylock_update
BEFORE UPDATE ON core_leave_request
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_locked')
  WHERE EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
      AND ((p.start_date <= NEW.end_date AND p.end_date >= NEW.start_date)
        OR (p.start_date <= OLD.end_date AND p.end_date >= OLD.start_date)))
    OR EXISTS (SELECT 1 FROM core_leave_request r JOIN core_pay_period p
      ON p.state IN ('locking', 'locked') AND p.start_date <= r.end_date
        AND p.end_date >= r.start_date
      WHERE r.id = NEW.id AND r.id IS NOT OLD.id);
END;

CREATE TRIGGER core_leave_request_paylock_delete
BEFORE DELETE ON core_leave_request
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_locked')
  WHERE EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
    AND p.start_date <= OLD.end_date AND p.end_date >= OLD.start_date);
END;

-- A leave day dated in a locked period (a REPLACE of one has the same date, so NEW covers it).
CREATE TRIGGER core_leave_day_paylock_insert
BEFORE INSERT ON core_leave_day
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_locked')
  WHERE EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
    AND p.start_date <= NEW.date AND p.end_date >= NEW.date);
END;

CREATE TRIGGER core_leave_day_paylock_update
BEFORE UPDATE ON core_leave_day
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_locked')
  WHERE EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
    AND ((p.start_date <= NEW.date AND p.end_date >= NEW.date)
      OR (p.start_date <= OLD.date AND p.end_date >= OLD.date)));
END;

CREATE TRIGGER core_leave_day_paylock_delete
BEFORE DELETE ON core_leave_day
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_locked')
  WHERE EXISTS (SELECT 1 FROM core_pay_period p WHERE p.state IN ('locking', 'locked')
    AND p.start_date <= OLD.date AND p.end_date >= OLD.date);
END;

-- The ledger is insert only already (migration 1271); the host's entry for a request with a date in
-- a locked period (its approval or its cancel) is refused too.
CREATE TRIGGER core_leave_balance_entry_paylock_insert
BEFORE INSERT ON core_leave_balance_entry
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_locked')
  WHERE NEW.request_id IS NOT NULL AND EXISTS (SELECT 1 FROM core_leave_request r
    JOIN core_pay_period p ON p.state IN ('locking', 'locked')
      AND p.start_date <= r.end_date AND p.end_date >= r.start_date
    WHERE r.id = NEW.request_id);
END;

-- Said as the lock (before the ledger's own refusal of every change) when its request is in one.
CREATE TRIGGER core_leave_balance_entry_paylock_update
BEFORE UPDATE ON core_leave_balance_entry
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_locked')
  WHERE EXISTS (SELECT 1 FROM core_leave_request r
    JOIN core_pay_period p ON p.state IN ('locking', 'locked')
      AND p.start_date <= r.end_date AND p.end_date >= r.start_date
    WHERE r.id = OLD.request_id OR r.id = NEW.request_id);
END;

CREATE TRIGGER core_leave_balance_entry_paylock_delete
BEFORE DELETE ON core_leave_balance_entry
BEGIN
  SELECT RAISE(ABORT, 'core_pay_period_locked')
  WHERE EXISTS (SELECT 1 FROM core_leave_request r
    JOIN core_pay_period p ON p.state IN ('locking', 'locked')
      AND p.start_date <= r.end_date AND p.end_date >= r.start_date
    WHERE r.id = OLD.request_id);
END;

-- Guarded: migrations land out of order (docs/parallel-work.md).
UPDATE core_meta SET value = '1272'
  WHERE key = 'schema_version' AND CAST(value AS INTEGER) < 1272;
