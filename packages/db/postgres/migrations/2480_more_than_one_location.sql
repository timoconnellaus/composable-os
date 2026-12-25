-- Stage 168 (ADRs 2280 to 2286): what a gym with more than one location needs. Adds only; a gym
-- with one location reads as it did.
--
-- 1. `core_location`: what a member reads on a location's own page.
-- 2. `core_location_value`: a setting's or a record field's value at one location, where it is not
--    the usual one. No row: the usual value.
-- 3. `core_person_location`: the location a Person calls home. No row: the main one.
-- 4. `core_user_location`: the locations a staff account sees. No row: every location.
-- 5. `core_order.location`: where an order belongs. Null, an order made before: the main one.
-- 6. `core_staff_hours.location`: where someone can be booked then. Null: anywhere they work.
ALTER TABLE core_location
  ADD COLUMN phone text COLLATE "C" CHECK (phone IS NULL OR length(phone) <= 40),
  ADD COLUMN map_url text COLLATE "C" CHECK (map_url IS NULL OR length(map_url) <= 2000),
  -- A small picture as a data: address, as the logo is.
  ADD COLUMN photo text COLLATE "C" CHECK (photo IS NULL OR length(photo) <= 1000000),
  ADD COLUMN getting_there text COLLATE "C" CHECK (getting_there IS NULL OR length(getting_there) <= 2000),
  -- What it has, by the names in packages/core/src/fields/location.ts, e.g. ["step_free", "lift"].
  ADD COLUMN has jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(has) = 'array');

CREATE TABLE core_location_value (
  location_id text COLLATE "C" NOT NULL REFERENCES core_location (id) ON DELETE CASCADE,
  -- A setting: the extension's id, and no record. A field: its object and the record.
  owner text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL DEFAULT '',
  field text COLLATE "C" NOT NULL,
  value jsonb NOT NULL CHECK (jsonb_typeof(value) IN ('string', 'number', 'boolean')),
  set_at timestamptz NOT NULL,
  set_by text COLLATE "C",
  PRIMARY KEY (owner, record_id, field, location_id)
);

CREATE TABLE core_person_location (
  person_id text COLLATE "C" PRIMARY KEY REFERENCES core_person (id) ON DELETE CASCADE,
  location_id text COLLATE "C" NOT NULL REFERENCES core_location (id),
  -- When the person last moved it themselves; null when only staff or joining set it.
  moved_at timestamptz,
  set_at timestamptz NOT NULL,
  set_by text COLLATE "C"
);
CREATE INDEX core_person_location_location ON core_person_location (location_id);

CREATE TABLE core_user_location (
  user_id text COLLATE "C" NOT NULL REFERENCES core_user (id) ON DELETE CASCADE,
  location_id text COLLATE "C" NOT NULL REFERENCES core_location (id) ON DELETE CASCADE,
  set_at timestamptz NOT NULL,
  set_by text COLLATE "C",
  PRIMARY KEY (user_id, location_id)
);

ALTER TABLE core_order ADD COLUMN location text COLLATE "C";
CREATE INDEX core_order_location_idx ON core_order (location, created_at) WHERE location IS NOT NULL;

ALTER TABLE core_staff_hours ADD COLUMN location text COLLATE "C";

CREATE OR REPLACE VIEW rec_location AS
SELECT id, name, short_name, address, timezone, public, drop_in_price, state, notes, main,
    CASE WHEN public AND state = 'open' THEN 'yes' ELSE 'no' END AS listed,
    created_at, created_by, updated_at, updated_by,
    phone, map_url, photo, getting_there, has
  FROM core_location;

CREATE OR REPLACE VIEW rec_order AS
SELECT
  o.id, o.person_id, o.email, o.currency, o.total, o.paid,
  o.total - o.paid - o.credited AS balance, o.refunded, o.state, o.pay, o.deposit,
  o.balance_due_at, o.expires_at, o.placed_as, o.paid_at, o.cancelled_at, o.refunded_at,
  o.created_at, o.updated_at,
  CASE WHEN o.invoice_id IS NULL THEN o.tax_amount
    ELSE coalesce((SELECT i.tax_total FROM core_invoice i WHERE i.id = o.invoice_id), 0)
  END AS tax_amount,
  o.tax_refunded, o.tax_country,
  (o.paid - o.refunded) - (o.tax_amount - o.tax_refunded) AS net,
  o.subscription_id, o.period_start, o.period_end, o.period_flag,
  o.discount, o.invoice_id, o.credited,
  coalesce(o.location, (SELECT id FROM core_location WHERE main)) AS location
FROM core_order o;
