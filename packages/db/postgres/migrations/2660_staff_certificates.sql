-- Stage 186 (ADRs 2460 to 2462): the certificates staff hold, who is a manager, and where each member
-- of the staff works. Adds only: a business with no rows here goes on as it did.
--
-- 1. `core_certificate`: the business's own list (first aid, a working with children check). `needed`
--    false is nice to have: it is listed and never stops anyone. `lasts_months` fills in the end date.
-- 2. `core_certificate_need`: who needs it. `object_type` is a kind of work (a class type, a duty) with
--    its record, or `role` with a staff role.
-- 3. `core_staff_certificate`: one certificate a person holds, from a date until a date (NULL: it does
--    not run out). It counts once somebody else has checked it. Its number, dates and file are in no
--    `rec_*` view: the person and whoever rosters read them, through `staffing.certificates.*`.
-- 4. `core_staff_manager`: the accounts called managers. What one may do is its role and the
--    permissions granted to it, as for anybody.
-- 5. `core_user_location`: where an account works. None: everywhere. It limits what the account
--    changes at a location (ADR 2461).
-- 6. An invite may carry both.
CREATE TABLE core_certificate (
  id text COLLATE "C" PRIMARY KEY,
  name text COLLATE "C" NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  needed boolean NOT NULL DEFAULT false,
  lasts_months bigint CHECK (lasts_months IS NULL OR lasts_months BETWEEN 1 AND 240),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C",
  removed_at timestamptz
);
CREATE UNIQUE INDEX core_certificate_name_uq ON core_certificate (lower(name)) WHERE removed_at IS NULL;

CREATE TABLE core_certificate_need (
  certificate_id text COLLATE "C" NOT NULL REFERENCES core_certificate (id) ON DELETE CASCADE,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  PRIMARY KEY (certificate_id, object_type, record_id)
);
CREATE INDEX core_certificate_need_kind ON core_certificate_need (object_type, record_id);

CREATE TABLE core_staff_certificate (
  id text COLLATE "C" PRIMARY KEY,
  account_id text COLLATE "C" NOT NULL REFERENCES core_user (id) ON DELETE CASCADE,
  certificate_id text COLLATE "C" NOT NULL REFERENCES core_certificate (id) ON DELETE CASCADE,
  number text COLLATE "C" CHECK (number IS NULL OR length(number) BETWEEN 1 AND 80),
  from_date date,
  until_date date,
  file_id text COLLATE "C",
  -- The person chose to show its name on their own page. Never its dates, number or file.
  shown boolean NOT NULL DEFAULT false,
  added_by text COLLATE "C" NOT NULL,
  added_at timestamptz NOT NULL,
  checked_by text COLLATE "C",
  checked_at timestamptz,
  -- The days before its end somebody has been reminded at.
  reminded jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(reminded) = 'array'),
  updated_at timestamptz NOT NULL,
  CHECK (from_date IS NULL OR until_date IS NULL OR until_date >= from_date),
  CHECK ((checked_by IS NULL) = (checked_at IS NULL))
);
CREATE INDEX core_staff_certificate_account ON core_staff_certificate (account_id, certificate_id);
CREATE INDEX core_staff_certificate_until ON core_staff_certificate (until_date) WHERE until_date IS NOT NULL;

CREATE TABLE core_staff_manager (
  account_id text COLLATE "C" PRIMARY KEY REFERENCES core_user (id) ON DELETE CASCADE,
  set_by text COLLATE "C" NOT NULL,
  set_at timestamptz NOT NULL
);

CREATE TABLE core_user_location (
  account_id text COLLATE "C" NOT NULL REFERENCES core_user (id) ON DELETE CASCADE,
  location_id text COLLATE "C" NOT NULL REFERENCES core_location (id) ON DELETE CASCADE,
  set_by text COLLATE "C" NOT NULL,
  set_at timestamptz NOT NULL,
  PRIMARY KEY (account_id, location_id)
);

ALTER TABLE core_user_invite ADD COLUMN manager boolean NOT NULL DEFAULT false;
ALTER TABLE core_user_invite ADD COLUMN locations jsonb CHECK (locations IS NULL OR jsonb_typeof(locations) = 'array');
