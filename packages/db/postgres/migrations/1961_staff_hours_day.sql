-- Hours for one day, and the unpaid break (stage 104 step 8, ADR 1389). A person's usual hours
-- are their weekly open hours (ADR 0762). Two things a crew's hours need that an appointment
-- book did not:
--
-- - kind `day`: hours on one local date (`from_date`) that stand in place of the weekly hours
--   that start on it: a late start, an early finish, a Saturday. `starts_at` and `ends_at` are
--   its instants. It is open for every kind of work. One a person a date.
-- - `break_minutes`: the unpaid break inside an entry's hours. Free times do not read it (a
--   break has no set time); it is taken off when the hours are added up.
--
-- Additive, so a rollback crosses it: the check on `kind` is dropped, not replaced by a wider
-- one, and a day's shape has no check of its own (a constraint added to a table that exists is a
-- breaking change, stage 70). `staffing.hours.set` is the only writer and holds both. The release
-- before reads a `day` row as a weekly one with no weekdays, which is open at no time.
ALTER TABLE core_staff_hours ADD COLUMN break_minutes bigint NOT NULL DEFAULT 0;
ALTER TABLE core_staff_hours DROP CONSTRAINT core_staff_hours_kind_check;
CREATE UNIQUE INDEX core_staff_hours_day ON core_staff_hours (account_id, from_date)
  WHERE kind = 'day';
