-- Stage 180 (ADRs 2400 to 2402): what staff did about someone who broke a house rule, what they and
-- the person said about it, and the bookings a suspension took.
--
-- Only adds: four tables. A release before this one reads none of them, so a rollback is safe: a
-- suspension already given stays a hold, which that release can end.

-- 1. `core_warning`: one thing staff did about one person. The hold, the pauses and the charge it made
--    are kept where they always are; this row says why and undoes them.
CREATE TABLE core_warning (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  does text COLLATE "C" NOT NULL CHECK (does IN ('note', 'warn', 'suspend', 'end', 'fee')),
  -- The house rule, and its words as they were then.
  rule_object text COLLATE "C",
  rule_id text COLLATE "C",
  about text COLLATE "C",
  -- Private: only a person on the staff with people:hold reads it.
  note text COLLATE "C",
  -- What they were told; null: nobody was.
  told text COLLATE "C",
  given_by text COLLATE "C",
  given_at timestamptz NOT NULL,
  -- When a suspension or an ending starts, and when a suspension ends (null: until staff say).
  starts_at timestamptz,
  ends_at timestamptz,
  stop_id text COLLATE "C",
  -- The pauses asked for: ids of core_subscription_change.
  pauses jsonb NOT NULL DEFAULT '[]',
  -- An ending's subscriptions: to end on its day, or asked for.
  ending text COLLATE "C" CHECK (ending IN ('due', 'done')),
  -- They can't join again, until staff let them back.
  barred boolean NOT NULL DEFAULT false,
  let_back_at timestamptz,
  let_back_by text COLLATE "C",
  -- A set fee: the waiting charge or the order it became, and what it was.
  charge_id text COLLATE "C",
  amount bigint CHECK (amount > 0),
  currency text COLLATE "C",
  -- Staff ended a suspension early, or took the whole thing back.
  ended_at timestamptz,
  ended_by text COLLATE "C",
  taken_back_at timestamptz,
  taken_back_by text COLLATE "C",
  taken_back_why text COLLATE "C",
  CHECK (does <> 'suspend' OR (starts_at IS NOT NULL AND stop_id IS NOT NULL)),
  CHECK ((does = 'end') = (ending IS NOT NULL)),
  CHECK (NOT barred OR does = 'end')
);
CREATE INDEX core_warning_person ON core_warning (person_id, given_at);
CREATE INDEX core_warning_stop ON core_warning (stop_id) WHERE stop_id IS NOT NULL;
CREATE INDEX core_warning_ending ON core_warning (starts_at) WHERE ending = 'due';

-- 2. `core_warning_message`: the person's side, and what staff answered.
CREATE TABLE core_warning_message (
  id text COLLATE "C" PRIMARY KEY,
  warning_id text COLLATE "C" NOT NULL REFERENCES core_warning (id) ON DELETE CASCADE,
  -- Who wrote it: the person or their guardian, or staff.
  by_staff boolean NOT NULL,
  author_id text COLLATE "C",
  words text COLLATE "C" NOT NULL,
  at timestamptz NOT NULL
);
CREATE INDEX core_warning_message_warning ON core_warning_message (warning_id, at);

-- 3. `core_warning_booking`: a booking a suspension or an ending took, and what came of making it
--    again once it was taken back.
CREATE TABLE core_warning_booking (
  warning_id text COLLATE "C" NOT NULL REFERENCES core_warning (id) ON DELETE CASCADE,
  object text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  title text COLLATE "C" NOT NULL,
  starts_at timestamptz NOT NULL,
  zone text COLLATE "C" NOT NULL,
  how text COLLATE "C" NOT NULL CHECK (how IN ('given_back', 'lost')),
  again_id text COLLATE "C",
  PRIMARY KEY (warning_id, object, record_id)
);

-- 4. `core_warning_mail`: the emails about a warning (as core_person_stop_mail).
CREATE TABLE core_warning_mail (
  id text COLLATE "C" PRIMARY KEY,
  warning_id text COLLATE "C" NOT NULL REFERENCES core_warning (id) ON DELETE CASCADE,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  what text COLLATE "C" NOT NULL CHECK (what IN ('given', 'answer', 'taken_back')),
  to_address text COLLATE "C" NOT NULL,
  subject text COLLATE "C" NOT NULL,
  words text COLLATE "C" NOT NULL,
  state text COLLATE "C" NOT NULL CHECK (state IN ('queued', 'sending', 'sent', 'waiting', 'failed', 'cancelled')),
  send_key text COLLATE "C" NOT NULL UNIQUE,
  attempts bigint NOT NULL DEFAULT 0,
  next_at timestamptz,
  claimed_at timestamptz,
  sent_at timestamptz,
  pending_action_id text COLLATE "C",
  error text COLLATE "C",
  created_at timestamptz NOT NULL
);
CREATE INDEX core_warning_mail_due ON core_warning_mail (state, next_at);
CREATE INDEX core_warning_mail_person ON core_warning_mail (person_id);
