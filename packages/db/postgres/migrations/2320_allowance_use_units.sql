-- Stage 152 (ADR 2120): one record may spend more than one use (a 60 minute session that uses two of
-- a 10 pack). A use row says how many it is, so giving it back gives back as many as were taken.
--
-- Every row there is one use, which is what the default says. Adds only: a release before this one
-- leaves the column out and writes ones, as it always did.
ALTER TABLE core_allowance_use ADD COLUMN units bigint NOT NULL DEFAULT 1 CHECK (units > 0);

CREATE OR REPLACE VIEW rec_allowance_use AS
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
  moved_from,
  units
FROM core_allowance_use;
