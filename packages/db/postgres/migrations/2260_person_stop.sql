-- Stage 146 (ADRs 2060 to 2063): one shared way to stop a person booking or coming in, with a
-- reason they can read and an end. Adds only.
--
-- 1. `core_person_stop`: a hold on one Person. Several may be live; each is live from `starts_at`
--    until `ends_at` (none: until staff end it) or `ended_at`, by the clock and never by a job.
--    `note` is private: only a person with `people:hold` reads it.
-- 2. `core_person_limit`: what one Person can book (only some things, or only some hours), until
--    a moment. One row per Person, kept when it is ended so its `rev` only ever grows.
-- 3. `core_person_stop_mail`: the host's own email when a hold starts and when it is over, sent
--    once each (as core_agreement_ask_mail).
--
-- A booking's batch checks the counts and `rev`s it was judged by, so every change raises `rev`.
CREATE TABLE core_person_stop (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('staff', 'health', 'suspended', 'missed', 'owing', 'other')),
  covers text COLLATE "C" NOT NULL CHECK (covers IN ('bookings', 'door', 'both')),
  -- What the person reads. Never the note.
  words text COLLATE "C",
  note text COLLATE "C",
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  set_by text COLLATE "C",
  set_at timestamptz NOT NULL,
  ended_at timestamptz,
  ended_by text COLLATE "C",
  rev bigint NOT NULL DEFAULT 1,
  CHECK (ends_at IS NULL OR ends_at > starts_at)
);
CREATE INDEX core_person_stop_person ON core_person_stop (person_id, ended_at);

CREATE TABLE core_person_limit (
  person_id text COLLATE "C" PRIMARY KEY REFERENCES core_person (id) ON DELETE CASCADE,
  -- [{"object": "bookings.classtype", "id": "…"}]: only these, when not empty.
  only_records jsonb NOT NULL DEFAULT '[]',
  -- [{"days": [1, 2], "from": "09:00", "to": "17:00"}] in the business's time: only then, when not empty.
  hours jsonb NOT NULL DEFAULT '[]',
  ends_at timestamptz,
  set_by text COLLATE "C",
  set_at timestamptz NOT NULL,
  ended_at timestamptz,
  ended_by text COLLATE "C",
  rev bigint NOT NULL DEFAULT 1
);

CREATE TABLE core_person_stop_mail (
  id text COLLATE "C" PRIMARY KEY,
  stop_id text COLLATE "C" NOT NULL REFERENCES core_person_stop (id) ON DELETE CASCADE,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  what text COLLATE "C" NOT NULL CHECK (what IN ('started', 'over')),
  to_address text COLLATE "C" NOT NULL,
  -- What staff wrote for `started`; the words of `over` are made when it is sent.
  words text COLLATE "C",
  state text COLLATE "C" NOT NULL CHECK (state IN ('queued', 'sending', 'sent', 'waiting', 'failed', 'cancelled')),
  send_key text COLLATE "C" NOT NULL UNIQUE,
  attempts bigint NOT NULL DEFAULT 0,
  next_at timestamptz,
  claimed_at timestamptz,
  sent_at timestamptz,
  pending_action_id text COLLATE "C",
  error text COLLATE "C",
  created_at timestamptz NOT NULL,
  UNIQUE (stop_id, what, to_address)
);
CREATE INDEX core_person_stop_mail_due ON core_person_stop_mail (state, next_at);
CREATE INDEX core_person_stop_mail_person ON core_person_stop_mail (person_id);
