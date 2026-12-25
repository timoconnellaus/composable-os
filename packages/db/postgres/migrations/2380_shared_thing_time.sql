-- Stage 158 (ADR 2180): a thing (a room) taken by the place. A record that brings people takes a
-- share of it for its time, margins included, and at no moment do the shares come to more than the
-- places. A share never overlaps a claim that takes the thing whole (core_thing_time), whichever
-- was made first. Both are derived from the records' own rows by triggers the reconciler builds
-- (packages/core/src/occupies/sql.ts). A share that has ended is history: it is kept for the
-- calendar, and refuses and is refused by nothing.
--
-- `starts` and `ends` are unix seconds, half-open. Writes are one at a time in a client's schema
-- (packages/db/src/postgres.ts takes a lock for each batch), so what a trigger counts here is all
-- there is.
--
-- Adds a table, two functions and two triggers, and one more word to the limits' guard (a week,
-- ADR 2181). A release before this one runs on this schema and writes no share.
CREATE TABLE core_thing_share (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  thing_object text COLLATE "C" NOT NULL,
  thing_record text COLLATE "C" NOT NULL,
  starts bigint NOT NULL,
  ends bigint NOT NULL CHECK (ends > starts),
  people bigint NOT NULL CHECK (people > 0),
  places bigint NOT NULL CHECK (places > 0),
  PRIMARY KEY (object_type, record_id, thing_object, thing_record)
);

-- Read by what is still to end: a room's past is never walked to book its next hour.
CREATE INDEX core_thing_share_by_thing ON core_thing_share (thing_object, thing_record, ends, starts);

CREATE FUNCTION core_thing_share_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  present bigint := floor(extract(epoch FROM now()));
  most bigint;
BEGIN
  IF NEW.ends <= present THEN
    RETURN NEW;
  END IF;
  -- Claims on one thing never overlap, so the last to start before this ends is the only one that can.
  IF (SELECT c.ends FROM core_thing_time c WHERE c.thing_object = NEW.thing_object
      AND c.thing_record = NEW.thing_record AND c.starts < NEW.ends
      ORDER BY c.starts DESC LIMIT 1) > NEW.starts THEN
    RAISE EXCEPTION 'core_thing_double_booked';
  END IF;
  -- The most there at once: it is reached as this one starts, or as another starts during it.
  WITH others AS MATERIALIZED (
    SELECT s.starts, s.ends, s.people FROM core_thing_share s
    WHERE s.thing_object = NEW.thing_object AND s.thing_record = NEW.thing_record
      AND s.ends > NEW.starts AND s.starts < NEW.ends
      AND NOT (s.object_type = NEW.object_type AND s.record_id = NEW.record_id)
  ), moments AS (
    SELECT NEW.starts AS at UNION SELECT o.starts FROM others o WHERE o.starts > NEW.starts
  )
  SELECT max(there) INTO most FROM (
    SELECT (SELECT coalesce(sum(o.people), 0) FROM others o WHERE o.starts <= m.at AND o.ends > m.at)
      AS there FROM moments m
  ) counted;
  IF most + NEW.people > NEW.places THEN
    RAISE EXCEPTION 'core_thing_full';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_thing_share_check BEFORE INSERT OR UPDATE ON core_thing_share
  FOR EACH ROW
  EXECUTE FUNCTION core_thing_share_check();

-- The other way round: the whole thing is not taken while a share of it is still to come.
CREATE FUNCTION core_thing_time_shared() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.ends > extract(epoch FROM now()) AND EXISTS (
    SELECT 1 FROM core_thing_share s
    WHERE s.thing_object = NEW.thing_object AND s.thing_record = NEW.thing_record
      AND s.ends > NEW.starts AND s.starts < NEW.ends
      AND NOT (s.object_type = NEW.object_type AND s.record_id = NEW.record_id)
  ) THEN
    RAISE EXCEPTION 'core_thing_double_booked';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_thing_time_shared BEFORE INSERT OR UPDATE ON core_thing_time
  FOR EACH ROW
  EXECUTE FUNCTION core_thing_time_shared();

-- core_limit_guard_check (2330) with a week beside a day.
CREATE OR REPLACE FUNCTION core_limit_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.others >= NEW.most THEN
    IF NEW.rule = 'overlap' THEN
      RAISE EXCEPTION 'core_limit_overlap';
    ELSIF NEW.rule = 'in_row' THEN
      RAISE EXCEPTION 'core_limit_in_row';
    ELSIF NEW.rule = 'in_day' THEN
      RAISE EXCEPTION 'core_limit_in_day';
    ELSIF NEW.rule = 'in_week' THEN
      RAISE EXCEPTION 'core_limit_in_week';
    ELSE
      RAISE EXCEPTION 'core_limit_at_once';
    END IF;
  END IF;
  RETURN NULL;
END
$$;
