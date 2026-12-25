-- Stage 145 (ADR 2050): when a location is open, when someone is on, and the days that differ.
-- Adds only. A location with no row in core_location_hours has said nothing, and nothing is
-- refused for being outside hours.
--
-- `open` and `staffed`: null, not set; else a list of {days, from, to}, the times `HH:MM` on the
-- location's own clock. A stretch that ends at or before it starts runs into the next day; one
-- that ends when it starts is the whole 24 hours. `region` is the set of public holidays listed
-- (`AU-NSW`, `NZ`).
CREATE TABLE core_location_hours (
  location_id text COLLATE "C" PRIMARY KEY REFERENCES core_location (id) ON DELETE CASCADE,
  open jsonb CHECK (open IS NULL OR jsonb_typeof(open) = 'array'),
  staffed jsonb CHECK (staffed IS NULL OR jsonb_typeof(staffed) = 'array'),
  region text COLLATE "C" CHECK (region IS NULL OR length(region) BETWEEN 2 AND 16),
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C"
);

-- One date that differs. `open_as` and `staffed_as`: the usual hours, other hours
-- (`open_hours`, `staffed_hours`: a list of {from, to}) or closed. `things`: a record with hours of
-- its own that is shut, or not, that day (a list of {object, id, as}). `closures`: the closures of
-- recurring schedules it made or took on (a list of {object, id}); a row whose closure is gone no
-- longer counts.
CREATE TABLE core_special_day (
  id text COLLATE "C" PRIMARY KEY,
  location_id text COLLATE "C" NOT NULL REFERENCES core_location (id) ON DELETE CASCADE,
  day date NOT NULL,
  name text COLLATE "C" NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  open_as text COLLATE "C" NOT NULL CHECK (open_as IN ('usual', 'hours', 'closed')),
  open_hours jsonb CHECK ((open_as = 'hours') = (open_hours IS NOT NULL)),
  staffed_as text COLLATE "C" NOT NULL CHECK (staffed_as IN ('usual', 'hours', 'closed')),
  staffed_hours jsonb CHECK ((staffed_as = 'hours') = (staffed_hours IS NOT NULL)),
  things jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(things) = 'array'),
  closures jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(closures) = 'array'),
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C",
  UNIQUE (location_id, day)
);

-- The weekly hours of one record that keeps its own (a room), read while its choice says so.
CREATE TABLE core_own_hours (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  hours jsonb NOT NULL CHECK (jsonb_typeof(hours) = 'array'),
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C",
  PRIMARY KEY (object_type, record_id)
);
