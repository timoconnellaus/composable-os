-- Stage 190 (ADRs 2500 to 2504): doors that open by themselves for whoever may come in. Adds only: a
-- business with no door turned on goes on as it did, and an older release reads `core_door` as before.
--
-- 1. `core_door` gains the third way in and what people may open a door with. `way` keeps what it was,
--    so an older release falls back to it.
-- 2. `core_linked_door`: one door of the lock company's, where it is and who opens it.
-- 3. `core_linked_door_who`: the plans, or the people staff added, a door opens for.
-- 4. `core_door_key`: a card, a fob or a code of a person's own. The number is with the connection to
--    the lock company; here is only its keyed hash, so one number is never two people's.
-- 5. `core_door_entry`: for each person, what the doors were last told and when to look again. It names
--    the person with no foreign key: someone erased is taken off the doors after they are gone here.
-- 6. `core_linked_door_event`: what the doors said happened, kept for 90 days.
-- 7. `core_door_link`: one connection to a lock company, and how far it has been read.
ALTER TABLE core_door
  ADD COLUMN linked boolean NOT NULL DEFAULT false,
  ADD COLUMN by_app boolean NOT NULL DEFAULT true,
  ADD COLUMN by_card boolean NOT NULL DEFAULT false,
  ADD COLUMN by_code boolean NOT NULL DEFAULT false,
  -- Minor units of the business's currency. 0: free.
  ADD COLUMN first_key_price bigint NOT NULL DEFAULT 0 CHECK (first_key_price >= 0),
  ADD COLUMN next_key_price bigint NOT NULL DEFAULT 2500 CHECK (next_key_price >= 0);

CREATE TABLE core_linked_door (
  id text COLLATE "C" PRIMARY KEY,
  connection_id text COLLATE "C" NOT NULL,
  -- The lock company's own id for it.
  provider_door text COLLATE "C" NOT NULL,
  name text COLLATE "C" NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  location_id text COLLATE "C" NOT NULL REFERENCES core_location (id) ON DELETE CASCADE,
  -- The room it leads to; null: the way in, or a locker area.
  room_object text COLLATE "C",
  room_id text COLLATE "C",
  who text COLLATE "C" NOT NULL DEFAULT 'anyone' CHECK (who IN ('anyone', 'plans', 'booked', 'people')),
  live boolean NOT NULL DEFAULT false,
  -- Who said that people can always get out of it, and when. A door is never live without it.
  exit_by text COLLATE "C",
  exit_at timestamptz,
  -- Where it is, to open it from a phone only when near. Never where a person is.
  lat double precision CHECK (lat BETWEEN -90 AND 90),
  lng double precision CHECK (lng BETWEEN -180 AND 180),
  near_metres bigint NOT NULL DEFAULT 100 CHECK (near_metres BETWEEN 20 AND 1000),
  -- Holding up their own code at the check-in tablet opens it.
  tablet boolean NOT NULL DEFAULT false,
  unreached_since timestamptz,
  -- Admins were told it can't be reached.
  told_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C",
  UNIQUE (connection_id, provider_door),
  CHECK ((room_object IS NULL) = (room_id IS NULL)),
  CHECK (who <> 'booked' OR room_id IS NOT NULL),
  CHECK ((lat IS NULL) = (lng IS NULL)),
  CHECK ((exit_by IS NULL) = (exit_at IS NULL)),
  CHECK (NOT live OR exit_at IS NOT NULL)
);

CREATE TABLE core_linked_door_who (
  door_id text COLLATE "C" NOT NULL REFERENCES core_linked_door (id) ON DELETE CASCADE,
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  PRIMARY KEY (door_id, object_type, record_id)
);
CREATE INDEX core_linked_door_who_record ON core_linked_door_who (object_type, record_id);

CREATE TABLE core_door_key (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('card', 'code')),
  -- The end of a card's or fob's number, to tell one from another. Never a code's.
  label text COLLATE "C",
  value_hmac text COLLATE "C" NOT NULL,
  -- A code only, so that its person can be shown it: encrypted under the host's own secret.
  value_enc text COLLATE "C",
  given_by text COLLATE "C",
  given_at timestamptz NOT NULL,
  charge_id text COLLATE "C",
  -- The connection turned out not to have its number: it opens nothing, and is to be given out again.
  missing_at timestamptz,
  stopped_at timestamptz,
  stopped_by text COLLATE "C",
  stopped_why text COLLATE "C" CHECK (stopped_why IN ('lost', 'returned', 'replaced', 'stopped')),
  CHECK ((kind = 'card') = (label IS NOT NULL)),
  CHECK (kind = 'code' OR value_enc IS NULL),
  CHECK ((stopped_at IS NULL) = (stopped_why IS NULL))
);
CREATE UNIQUE INDEX core_door_key_value ON core_door_key (value_hmac) WHERE stopped_at IS NULL;
CREATE UNIQUE INDEX core_door_key_code ON core_door_key (person_id) WHERE kind = 'code' AND stopped_at IS NULL;
CREATE INDEX core_door_key_person ON core_door_key (person_id, given_at DESC);

CREATE TABLE core_door_entry (
  person_id text COLLATE "C" PRIMARY KEY,
  -- When to work it out again: now for something that changed, later for the clock.
  due_at timestamptz NOT NULL,
  -- Something of this person's changed: looked at before a change that touches everybody.
  first boolean NOT NULL DEFAULT false,
  -- Up by one each time it is made due, so an answer worked out before a change is not kept as its.
  rev bigint NOT NULL DEFAULT 1,
  -- What the doors were last told; null: nothing.
  told text COLLATE "C",
  told_at timestamptz,
  -- Since when telling the doors of them has failed, though the lock company answers.
  failed_at timestamptz
);
CREATE INDEX core_door_entry_due ON core_door_entry (due_at);

CREATE TABLE core_linked_door_event (
  id text COLLATE "C" PRIMARY KEY,
  door_id text COLLATE "C" NOT NULL REFERENCES core_linked_door (id) ON DELETE CASCADE,
  -- The lock company's id for it: taken once.
  provider_event text COLLATE "C",
  what text COLLATE "C" NOT NULL CHECK (what IN ('opened', 'refused')),
  -- Null: nobody we know (a card that is not one of ours).
  person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE CASCADE,
  key_id text COLLATE "C",
  how text COLLATE "C" NOT NULL CHECK (how IN ('app', 'card', 'code', 'tablet', 'staff', 'unknown')),
  by_user text COLLATE "C",
  -- Why a try was refused, as `may they come in` says it, or `key_stopped`.
  reason text COLLATE "C",
  -- How many the door counted for one entry, when it can tell.
  people bigint CHECK (people IS NULL OR people >= 0),
  at timestamptz NOT NULL,
  looked_at timestamptz,
  looked_by text COLLATE "C",
  UNIQUE (door_id, provider_event)
);
CREATE INDEX core_linked_door_event_door ON core_linked_door_event (door_id, at DESC);
CREATE INDEX core_linked_door_event_person ON core_linked_door_event (person_id, at DESC);
CREATE INDEX core_linked_door_event_at ON core_linked_door_event (at);
CREATE INDEX core_linked_door_event_several ON core_linked_door_event (at) WHERE people > 1 AND looked_at IS NULL;

CREATE TABLE core_door_link (
  connection_id text COLLATE "C" PRIMARY KEY,
  -- The lock company's list starts again under another mark: everybody is told to it anew.
  mark text COLLATE "C",
  -- How far its events have been read.
  events_after text COLLATE "C",
  -- What decides for everybody (hours, settings, documents), as last seen.
  setting text COLLATE "C",
  -- Changes up to here have been looked at.
  looked_at timestamptz,
  -- One step at a time: taken until then.
  busy_until timestamptz
);
