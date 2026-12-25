-- Stage 158 (ADR 2182): a holder may count one kind of record apart, in periods of its own (a week of
-- room bookings beside the week of classes). Those periods have an '@' in their key. "Used" and
-- "left" are of what the holder's own terms count, so this view reads only the periods without one.
--
-- Changes a view's query only: its columns are the same, and a release before this one reads it.
CREATE OR REPLACE VIEW rec_allowance AS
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
        AND strpos(p.period, '@') = 0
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
