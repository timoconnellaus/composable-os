-- Stage 78 step 15 (ADR 1930): a thing sold from one place may be counted as a record kept at
-- places. Its counter then draws on that record's (the pool it already could have), has no places
-- of its own, and names the place its sales come off first.
--
-- `sold_from` marks the tie, so the two checks keep it whole:
-- - tied always has something to draw on: the pool's foreign key sets it to null when the counter
--   it names is deleted, which would leave a thing with no limit, sold for ever. Refused instead;
-- - tied never has a count of its own: a movement written on it would set `places`. Refused.
--
-- Every row there has a null `sold_from` and passes both, and a release before this one can run on
-- this schema while nothing is tied. It is marked breaking all the same (stage 70): that release
-- writes a sale on the record itself, which the second check refuses, so once a thing is tied an
-- order paid for it could not be completed. A rollback must not cross it.
-- cos: breaking
ALTER TABLE core_capacity ADD COLUMN sold_from text COLLATE "C";
ALTER TABLE core_capacity ADD CONSTRAINT core_capacity_sold_from_tied
  CHECK (sold_from IS NULL OR pool_object_type IS NOT NULL);
ALTER TABLE core_capacity ADD CONSTRAINT core_capacity_sold_from_uncounted
  CHECK (sold_from IS NULL OR places IS NULL);
