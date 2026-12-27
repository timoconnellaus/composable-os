-- Stage 161 (ADRs 2210 to 2215): what someone agreed to about leaving when they joined, a start
-- later than joining, and one record of each time somebody leaves.
--
-- Only adds: two tables, and columns that are null on every row there. Null terms are no notice and
-- nothing to pay for leaving, which is how every subscription ended before this. A release before
-- this one reads none of it: rolled back, an end already asked of the payment provider still comes,
-- and a leaving fee not given to the provider yet is not charged.

-- What leaving takes, as the plan said it when they joined, whatever the plan says later:
-- {"notice": {"unit", "count"}, "early": {"how", "amount" | "percent"} | null, "reasons": [..],
--  "tellDays", "payments"}. Null: none of it.
ALTER TABLE core_subscription_checkout
  ADD COLUMN leave_terms jsonb,
  -- A start later than the day they joined: the first payment is then, and nothing is given before.
  ADD COLUMN starts_at timestamptz,
  -- The price stops with its contract: the subscription ends by itself then.
  ADD COLUMN stops_at timestamptz;

ALTER TABLE core_subscription
  ADD COLUMN leave_terms jsonb,
  ADD COLUMN starts_at timestamptz,
  ADD COLUMN stops_at timestamptz,
  -- The contract's end they were told about (the date, so a later contract is told again).
  ADD COLUMN contract_told timestamptz;

ALTER TABLE core_subscription_change
  ADD COLUMN to_leave_terms jsonb,
  ADD COLUMN to_stops_at timestamptz;

-- 1. `core_subscription_leaving`: somebody leaving, from the day they said so. One open at a time.
--      asked      waits for staff: a reason to leave free, or a contract only staff end
--      leaving    it ends on `ends_at`: the provider is asked for that day until a read shows it
--      left       over
--      kept       they stayed, before the last day
--      declined   staff said no: the subscription carries on as it was
--      withdrawn  they took the request back
CREATE TABLE core_subscription_leaving (
  id text COLLATE "C" PRIMARY KEY,
  subscription_id text COLLATE "C" NOT NULL,
  person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE CASCADE,
  state text COLLATE "C" NOT NULL CHECK (state IN ('asked', 'leaving', 'left', 'kept', 'declined', 'withdrawn')),
  -- notice: after the notice. contract: when the contract ends. date: the day staff chose.
  -- stops: the price stops with its contract, asked by nobody.
  how text COLLATE "C" NOT NULL CHECK (how IN ('notice', 'contract', 'date', 'stops')),
  -- The day the notice counts from.
  asked_at timestamptz NOT NULL,
  -- customer:<account>, staff:<user>, host.
  asked_by text COLLATE "C" NOT NULL,
  why text COLLATE "C",
  -- One of the reasons they agreed make it free, and the private file they added as proof.
  free_reason text COLLATE "C",
  proof_file text COLLATE "C",
  -- The last moment, and the fee for leaving inside the contract, minor units. Set once it is
  -- decided.
  ends_at timestamptz,
  fee bigint NOT NULL DEFAULT 0 CHECK (fee >= 0),
  -- The charge that takes the fee, added with the last payment (core_pending_charge).
  fee_charge_id text COLLATE "C",
  decided_by text COLLATE "C",
  decided_at timestamptz,
  -- What staff wrote with their answer, read by the person.
  answer text COLLATE "C",
  -- What came of asking the provider for the day, and when it was last asked.
  call_outcome text COLLATE "C" CHECK (call_outcome IN ('sent', 'pending', 'unknown', 'refused')),
  call_error text COLLATE "C",
  called_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  CHECK (state NOT IN ('leaving', 'left') OR ends_at IS NOT NULL),
  CHECK ((state IN ('asked', 'leaving')) = (closed_at IS NULL))
);
CREATE UNIQUE INDEX core_subscription_leaving_open
  ON core_subscription_leaving (subscription_id) WHERE state IN ('asked', 'leaving');
CREATE INDEX core_subscription_leaving_subscription ON core_subscription_leaving (subscription_id, created_at);
CREATE INDEX core_subscription_leaving_asked ON core_subscription_leaving (asked_at) WHERE state = 'asked';
CREATE INDEX core_subscription_leaving_person ON core_subscription_leaving (person_id);

-- 2. `core_subscription_mail`: the host's own emails about a subscription's terms (as
--    core_owing_mail): a copy of what they joined on, the contract about to end, the last day, and
--    staff's answer.
CREATE TABLE core_subscription_mail (
  id text COLLATE "C" PRIMARY KEY,
  subscription_id text COLLATE "C" NOT NULL,
  person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE CASCADE,
  what text COLLATE "C" NOT NULL CHECK (what IN ('joined', 'contract_ends', 'leaving', 'declined')),
  -- Once for each thing it is about: the subscription, the contract's end, the leaving.
  about text COLLATE "C" NOT NULL,
  to_address text COLLATE "C" NOT NULL,
  state text COLLATE "C" NOT NULL CHECK (state IN ('queued', 'sending', 'sent', 'waiting', 'failed', 'cancelled')),
  send_key text COLLATE "C" NOT NULL UNIQUE,
  attempts bigint NOT NULL DEFAULT 0,
  next_at timestamptz,
  claimed_at timestamptz,
  sent_at timestamptz,
  pending_action_id text COLLATE "C",
  error text COLLATE "C",
  created_at timestamptz NOT NULL,
  UNIQUE (what, about)
);
CREATE INDEX core_subscription_mail_due ON core_subscription_mail (state, next_at);
CREATE INDEX core_subscription_mail_person ON core_subscription_mail (person_id);

-- The sweep's reads (subscriptions/leaving.ts): contracts about to end, and prices that stop.
CREATE INDEX core_subscription_committed ON core_subscription (committed_until) WHERE leave_terms IS NOT NULL;
CREATE INDEX core_subscription_stops ON core_subscription (stops_at) WHERE stops_at IS NOT NULL;
