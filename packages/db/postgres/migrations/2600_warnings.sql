-- Stage 180 (ADRs 2400 to 2402): what staff did about someone who broke a house rule, what they and
-- the person said about it, and the bookings a suspension took.
--
-- Only adds: four tables, and five columns of core_subscription_change with defaults. A release before
-- this one reads none of them, so a rollback is safe: a suspension already given stays a hold, which
-- that release can end, and its pauses stay pauses.

-- 1. `core_warning`: one thing staff did about one person. The hold and the charge it made are kept
--    where they always are; this row says why and undoes them.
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
  -- A suspension that stops payments: while it stands, what they hold stays paused.
  stops_payments boolean NOT NULL DEFAULT false,
  -- An ending's subscriptions: to end on its day, or every one asked for and sent.
  ending text COLLATE "C" CHECK (ending IN ('due', 'done')),
  -- What came of asking for each: subscription id to "sent", "unknown" or the approval it waits for.
  asked jsonb NOT NULL DEFAULT '{}',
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
  CHECK (NOT barred OR does = 'end'),
  CHECK (NOT stops_payments OR does = 'suspend')
);
CREATE INDEX core_warning_person ON core_warning (person_id, given_at);
CREATE INDEX core_warning_stop ON core_warning (stop_id) WHERE stop_id IS NOT NULL;
CREATE INDEX core_warning_ending ON core_warning (starts_at) WHERE ending = 'due';
CREATE INDEX core_warning_paused ON core_warning (person_id)
  WHERE stops_payments AND ended_at IS NULL AND taken_back_at IS NULL;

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

-- 5. A pause a suspension asked for, or whose end it moved (ADR 2400).
--    suspended     a suspension keeps it running: it ends with the last one that stops payments
--    own_until     the end it had before, when it was a break of the member's own: put back after
--    end_moved_to  the last end asked for in place of `pause_until`, and what came of asking
--    approval_id   the approval its last call waits for (core_pending_action)
--    The last three may be there already: 2420 (pauses members ask for) adds the same columns.
ALTER TABLE core_subscription_change
  ADD COLUMN suspended boolean NOT NULL DEFAULT false,
  ADD COLUMN own_until timestamptz,
  ADD COLUMN IF NOT EXISTS end_moved_to timestamptz,
  ADD COLUMN IF NOT EXISTS move_outcome text COLLATE "C"
    CHECK (move_outcome IN ('sent', 'pending', 'unknown', 'refused')),
  ADD COLUMN IF NOT EXISTS approval_id text COLLATE "C";
CREATE INDEX core_subscription_change_suspended ON core_subscription_change (subscription_id)
  WHERE suspended;
