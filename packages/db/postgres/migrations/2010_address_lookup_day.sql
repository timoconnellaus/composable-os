-- Address lookups a business made in a day (ADR 1690): the count the daily limit is held against,
-- for everyone (`all`) and for callers from outside the org (`outside`). Numbers only: nothing
-- typed, nobody named. `address.suggest` deletes days older than 40.
CREATE TABLE core_address_lookup_day (
  day text COLLATE "C" NOT NULL,
  who text COLLATE "C" NOT NULL CHECK (who IN ('all', 'outside')),
  lookups bigint NOT NULL DEFAULT 0 CHECK (lookups >= 0),
  PRIMARY KEY (day, who)
);
