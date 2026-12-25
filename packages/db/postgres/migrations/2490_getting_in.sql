-- Stage 169 (ADRs 2290 to 2293): how people get in, one answer to "may they come in now", and a
-- record of every visit. Adds only: a business with no `core_door` row goes on as it did, its staff
-- letting people in.
--
-- 1. `core_visit`: one row for each time a Person came in. `how` says what let them in; `object_type`
--    and `record_id` name the booking they came for, when there was one.
-- 2. `core_door`: how people get in at one location. The code is encrypted under the host's own
--    secret and is read by two operations only.
-- 3. `core_door_plan`: when one plan or pass gets in at one location. With no row, a plan paid
--    for again and again does any time it is open, and a pass bought once for what is booked.
-- 4. `core_door_event`: what happened at the door or on a member's phone, kept for 90 days. Never the
--    code.
CREATE TABLE core_visit (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  location_id text COLLATE "C" NOT NULL REFERENCES core_location (id) ON DELETE CASCADE,
  at timestamptz NOT NULL,
  how text COLLATE "C" NOT NULL CHECK (how IN ('tablet', 'code', 'staff', 'door', 'class')),
  -- Who let them in, for `staff` and `class`; the tablet, for `tablet`.
  by_user text COLLATE "C",
  device_id text COLLATE "C",
  object_type text COLLATE "C",
  record_id text COLLATE "C",
  -- The reason codes staff let them past, and why.
  passed jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(passed) = 'array'),
  reason text COLLATE "C",
  created_at timestamptz NOT NULL,
  CHECK ((object_type IS NULL) = (record_id IS NULL))
);
CREATE INDEX core_visit_person ON core_visit (person_id, at DESC);
CREATE INDEX core_visit_location ON core_visit (location_id, at DESC);
CREATE INDEX core_visit_record ON core_visit (object_type, record_id) WHERE record_id IS NOT NULL;

CREATE TABLE core_door (
  location_id text COLLATE "C" PRIMARY KEY REFERENCES core_location (id) ON DELETE CASCADE,
  way text COLLATE "C" NOT NULL DEFAULT 'staff' CHECK (way IN ('staff', 'code')),
  code_enc text COLLATE "C",
  code_set_at timestamptz,
  code_set_by text COLLATE "C",
  remind_weeks bigint CHECK (remind_weeks IS NULL OR remind_weeks BETWEEN 1 AND 104),
  opens_before bigint NOT NULL DEFAULT 15 CHECK (opens_before BETWEEN 0 AND 120),
  -- When nobody is on: from this age. NULL: any age.
  alone_age bigint DEFAULT 18 CHECK (alone_age IS NULL OR alone_age BETWEEN 1 AND 99),
  -- Money owed for longer than this keeps them out. NULL: never.
  owing_days bigint DEFAULT 7 CHECK (owing_days IS NULL OR owing_days BETWEEN 0 AND 365),
  help_phone text COLLATE "C" CHECK (help_phone IS NULL OR length(help_phone) <= 40),
  defibrillator text COLLATE "C" CHECK (defibrillator IS NULL OR length(defibrillator) <= 200),
  first_aid text COLLATE "C" CHECK (first_aid IS NULL OR length(first_aid) <= 200),
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C",
  CHECK ((code_enc IS NULL) = (code_set_at IS NULL))
);

CREATE TABLE core_door_plan (
  location_id text COLLATE "C" NOT NULL REFERENCES core_location (id) ON DELETE CASCADE,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  gets_in text COLLATE "C" NOT NULL CHECK (gets_in IN ('open', 'staffed', 'hours', 'bookings', 'never')),
  -- For `hours`: a week as core_location_hours keeps one.
  hours jsonb CHECK (hours IS NULL OR jsonb_typeof(hours) = 'array'),
  -- Whether it lets them be there when nobody is on.
  alone boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C",
  PRIMARY KEY (location_id, object_type, record_id)
);

CREATE TABLE core_door_event (
  id text COLLATE "C" PRIMARY KEY,
  location_id text COLLATE "C" NOT NULL REFERENCES core_location (id) ON DELETE CASCADE,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  device_id text COLLATE "C",
  -- shown: the code, on their phone. stopped: why not, there or at the tablet.
  what text COLLATE "C" NOT NULL CHECK (what IN ('shown', 'stopped')),
  reason text COLLATE "C",
  at timestamptz NOT NULL,
  -- A screen left open asks again and again: the row says until when.
  last_at timestamptz NOT NULL
);
CREATE INDEX core_door_event_location ON core_door_event (location_id, at DESC);
CREATE INDEX core_door_event_person ON core_door_event (person_id, at DESC);
CREATE INDEX core_door_event_at ON core_door_event (at);
