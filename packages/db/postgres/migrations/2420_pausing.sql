-- Stage 162 (ADRs 2220 to 2224): what someone agreed to about pausing when they joined, what each
-- pause was asked for with, and one record of each time somebody asks for a special reason.
--
-- Only adds: one table, and columns that are null, false or true on every row there. Null terms are
-- the plan's rules as they are now, and a pause with none of it is staff's own: free, inside the
-- plan's shortest and longest, and moving no contract, which is how every pause was before this. A
-- release before this one reads none of it: rolled back, a pause already asked of the payment
-- provider still ends on its date, and a fee not given to the provider yet is not charged.

-- What pausing takes, as the plan said it when they joined, whatever the plan says later
-- (subscriptions/pause-terms.ts).
ALTER TABLE core_subscription_checkout
  ADD COLUMN pause_terms jsonb;

ALTER TABLE core_subscription
  ADD COLUMN pause_terms jsonb;

ALTER TABLE core_subscription_change
  ADD COLUMN to_pause_terms jsonb,
  -- What it costs and all that works it out: {"fee", "price", "paidUntil"}, whose "fee" is null when
  -- it is free.
  ADD COLUMN pause_fee jsonb,
  -- Whether it counts towards the most in a year. A special reason does not.
  ADD COLUMN pause_counts boolean NOT NULL DEFAULT true,
  -- The special reason staff gave it for, as the business called it then.
  ADD COLUMN pause_special text COLLATE "C",
  -- The reason began while the pause was running: from then. Null: it was for it from its start.
  ADD COLUMN special_from timestamptz,
  -- Its days count towards the most in a year up to then only. Null: all of them, or none.
  ADD COLUMN counts_until timestamptz,
  -- It has no set end: the host moves pause_until on before it comes.
  ADD COLUMN pause_no_end boolean NOT NULL DEFAULT false,
  -- The rules staff went past for it: {"rules": [..], "reason"}.
  ADD COLUMN pause_let_past jsonb,
  -- The contract's end when it started, and with this pause added. Null: it moves none.
  ADD COLUMN contract_was timestamptz,
  ADD COLUMN contract_to timestamptz,
  -- The bookings inside it are still to be cancelled, once the provider has it: tried from then.
  ADD COLUMN release_at timestamptz,
  -- What is written with a new end once the provider has that: the columns and their values.
  ADD COLUMN move_keep jsonb,
  -- When the provider was seen running again after it.
  ADD COLUMN over_at timestamptz,
  -- A new end asked of the provider, what came of asking, and the approval it waits for. Stage 180
  -- (suspensions) adds the same three, so whichever is applied second finds them there.
  ADD COLUMN IF NOT EXISTS end_moved_to timestamptz,
  ADD COLUMN IF NOT EXISTS move_outcome text COLLATE "C"
    CHECK (move_outcome IN ('sent', 'pending', 'unknown', 'refused')),
  ADD COLUMN IF NOT EXISTS approval_id text COLLATE "C";

-- `core_subscription_pause_ask`: somebody asking to pause for a special reason, or on a plan where
-- staff say yes first. One open at a time.
--   asked      waits for staff; the subscription carries on
--   agreed     staff said yes, and the pause is `change_id`
--   declined   staff said no
--   withdrawn  they took it back, or the subscription ended
CREATE TABLE core_subscription_pause_ask (
  id text COLLATE "C" PRIMARY KEY,
  subscription_id text COLLATE "C" NOT NULL,
  person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE CASCADE,
  state text COLLATE "C" NOT NULL CHECK (state IN ('asked', 'agreed', 'declined', 'withdrawn')),
  asked_at timestamptz NOT NULL,
  -- customer:<account>, staff:<user>.
  asked_by text COLLATE "C" NOT NULL,
  -- The special reason's record and its name then; null for an ordinary pause staff agree to.
  special_id text COLLATE "C",
  special_title text COLLATE "C",
  why text COLLATE "C",
  -- The private file they added as proof.
  proof_file text COLLATE "C",
  -- The days they would like, in the business's calendar.
  from_day text COLLATE "C",
  until_day text COLLATE "C",
  change_id text COLLATE "C",
  decided_by text COLLATE "C",
  decided_at timestamptz,
  -- What staff wrote with their answer, read by the person.
  answer text COLLATE "C",
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX core_subscription_pause_ask_open
  ON core_subscription_pause_ask (subscription_id) WHERE state = 'asked';
CREATE INDEX core_subscription_pause_ask_subscription ON core_subscription_pause_ask (subscription_id, created_at);
CREATE INDEX core_subscription_pause_ask_asked ON core_subscription_pause_ask (asked_at) WHERE state = 'asked';
CREATE INDEX core_subscription_pause_ask_person ON core_subscription_pause_ask (person_id);

-- Staff's answer is emailed, as their answer about leaving is: two more kinds of email. The kinds
-- are held by the host's own type from here (SubscriptionMailKind), so that the next one needs no
-- migration. The version before this one finds nothing to say for a kind it does not know, and
-- sends nothing.
ALTER TABLE core_subscription_mail DROP CONSTRAINT core_subscription_mail_what_check;

-- The sweep's read (subscriptions/pausing.ts): pauses that are running.
CREATE INDEX core_subscription_change_paused
  ON core_subscription_change (pause_until) WHERE kind = 'pause' AND state = 'applied' AND over_at IS NULL;

-- Pauses whose bookings are still to be cancelled (subscriptions/pause-release.ts).
CREATE INDEX core_subscription_change_release
  ON core_subscription_change (release_at)
  WHERE release_at IS NOT NULL AND over_at IS NULL AND state IN ('requested', 'applied');
