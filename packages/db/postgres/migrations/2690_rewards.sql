-- Stage 189 (ADRs 2490 to 2493): bring a friend, milestones and perks. Adds only, so a release before
-- this one runs on this schema, and with the setting `rewards` never set nothing is written here. It
-- can be rolled back.
--
-- 1. `core_friend_link`: a member's own link.
-- 2. `core_referral`: one friend who used one, and how far it has got.
-- 3. `core_milestone`: a number of visits or years somebody reached, once.
-- 4. `core_reward`: what somebody is given for either, once, and what came of it.
-- 5. `core_payment_off`: the part of a reward that comes off one payment (as core_pending_charge).
-- 6. `core_free_visit`: a visit a member gives away.
-- 7. `core_reward_mail`: the host's own emails about them (as core_guest_mail).
CREATE TABLE core_friend_link (
  code text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL
);
CREATE INDEX core_friend_link_person ON core_friend_link (person_id, created_at);

CREATE TABLE core_referral (
  id text COLLATE "C" PRIMARY KEY,
  -- Whose link it was. Null once that Person is erased.
  member_id text COLLATE "C" REFERENCES core_person (id) ON DELETE SET NULL,
  -- Who the friend turned out to be, once they join.
  person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE SET NULL,
  -- What the friend typed. An address is compared folded, a mobile by its last nine digits.
  first_name text COLLATE "C" NOT NULL,
  email text COLLATE "C",
  email_key text COLLATE "C",
  mobile_key text COLLATE "C",
  -- invited: used the link. joined: has a plan that counts. given: both were given. left: stopped, or
  -- was paid back, first. late: did not join in time. second: used another member's link first.
  -- not_new: was a member before.
  state text COLLATE "C" NOT NULL
    CHECK (state IN ('invited', 'joined', 'given', 'left', 'late', 'second', 'not_new')),
  -- The settings as they were when the link was used: what was promised.
  terms jsonb NOT NULL CHECK (jsonb_typeof(terms) = 'object'),
  used_at timestamptz NOT NULL,
  join_by timestamptz NOT NULL,
  -- What they joined on: the record they hold, and its plan.
  held_type text COLLATE "C",
  held_id text COLLATE "C",
  plan text COLLATE "C",
  joined_at timestamptz,
  -- When the days are up; null while it waits for payments.
  ready_at timestamptz,
  -- The member had the most rewards already.
  capped boolean NOT NULL DEFAULT false,
  settled_at timestamptz,
  -- When the host looks again; null once nothing can change.
  check_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  CHECK ((held_type IS NULL) = (held_id IS NULL)),
  CHECK (state NOT IN ('joined', 'given') OR joined_at IS NOT NULL)
);
CREATE INDEX core_referral_member ON core_referral (member_id, used_at);
CREATE INDEX core_referral_email ON core_referral (email_key);
CREATE INDEX core_referral_mobile ON core_referral (mobile_key);
CREATE INDEX core_referral_due ON core_referral (check_at) WHERE check_at IS NOT NULL;
-- Joining again brings nobody a second reward.
CREATE UNIQUE INDEX core_referral_once ON core_referral (person_id) WHERE state IN ('joined', 'given');

CREATE TABLE core_milestone (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  unit text COLLATE "C" NOT NULL CHECK (unit IN ('visits', 'years')),
  reached bigint NOT NULL CHECK (reached > 0),
  at timestamptz NOT NULL,
  -- none: not one for a shout-out. waiting: to be posted, if they may be shown. said: it was. let_go:
  -- they may not be shown, or nobody posted it in time.
  shout text COLLATE "C" NOT NULL CHECK (shout IN ('none', 'waiting', 'said', 'let_go')),
  -- They closed the card on Home.
  seen_at timestamptz,
  created_at timestamptz NOT NULL,
  UNIQUE (person_id, unit, reached)
);
CREATE INDEX core_milestone_shout ON core_milestone (created_at) WHERE shout = 'waiting';

CREATE TABLE core_reward (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  -- friend: brought one who stayed. joined: is that friend. milestone: reached one.
  why text COLLATE "C" NOT NULL CHECK (why IN ('friend', 'joined', 'milestone')),
  referral_id text COLLATE "C" REFERENCES core_referral (id) ON DELETE SET NULL,
  milestone_id text COLLATE "C" REFERENCES core_milestone (id) ON DELETE SET NULL,
  -- credit; off: the next payments; free: time added to the plan; words: something the desk hands
  -- over; visit: one to give away.
  what text COLLATE "C" NOT NULL CHECK (what IN ('credit', 'off', 'free', 'words', 'visit')),
  amount bigint CHECK (amount IS NULL OR amount > 0),
  currency text COLLATE "C",
  -- credit: the months it can be used for. free: how many, and of what.
  count bigint CHECK (count IS NULL OR count > 0),
  unit text COLLATE "C" CHECK (unit IN ('week', 'month', 'payment')),
  words text COLLATE "C",
  -- waiting: not all given yet. done. taken_back: by staff. let_go: there was nothing to add it to.
  state text COLLATE "C" NOT NULL CHECK (state IN ('waiting', 'done', 'taken_back', 'let_go')),
  -- off: what is still to come off.
  left_amount bigint CHECK (left_amount IS NULL OR left_amount >= 0),
  -- The credit it became.
  entry_id text COLLATE "C",
  -- free: the plan, and the payment's day before and after. Written before the provider is asked.
  subscription_id text COLLATE "C",
  moved_from timestamptz,
  moved_to timestamptz,
  -- The approval the provider's call waits for, when the business asks for one.
  approval_id text COLLATE "C",
  asked_at timestamptz,
  asks bigint NOT NULL DEFAULT 0,
  -- The price it was asked with, and what came of the last ask. Null after an ask: not known yet.
  asked_amount bigint,
  answer text COLLATE "C" CHECK (answer IN ('sent', 'pending', 'unknown', 'refused')),
  done_at timestamptz,
  taken_by text COLLATE "C",
  taken_why text COLLATE "C",
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  CHECK (what NOT IN ('credit', 'off') OR (amount IS NOT NULL AND currency IS NOT NULL)),
  CHECK (what <> 'free' OR (count IS NOT NULL AND unit IS NOT NULL)),
  CHECK (what <> 'words' OR words IS NOT NULL),
  CHECK ((moved_from IS NULL) = (moved_to IS NULL)),
  CHECK (state <> 'taken_back' OR taken_by IS NOT NULL)
);
CREATE INDEX core_reward_person ON core_reward (person_id, created_at);
CREATE INDEX core_reward_waiting ON core_reward (created_at) WHERE state = 'waiting';
CREATE UNIQUE INDEX core_reward_referral ON core_reward (referral_id, why) WHERE referral_id IS NOT NULL;
CREATE UNIQUE INDEX core_reward_milestone ON core_reward (milestone_id) WHERE milestone_id IS NOT NULL;
-- One plan's next payment is moved for one reward at a time.
CREATE UNIQUE INDEX core_reward_moving ON core_reward (subscription_id)
  WHERE state = 'waiting' AND moved_to IS NOT NULL;

CREATE TABLE core_payment_off (
  id text COLLATE "C" PRIMARY KEY,
  reward_id text COLLATE "C" NOT NULL REFERENCES core_reward (id) ON DELETE CASCADE,
  subscription_id text COLLATE "C" NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  currency text COLLATE "C" NOT NULL,
  title text COLLATE "C" NOT NULL,
  tax_code text COLLATE "C",
  state text COLLATE "C" NOT NULL CHECK (state IN ('waiting', 'taken', 'removed')),
  claimed_at timestamptz,
  provider_ref text COLLATE "C",
  -- The invoice it is on, paid or not yet.
  invoice_ref text COLLATE "C",
  order_id text COLLATE "C",
  -- On a plan that is over: when the host last tried to put it back on its reward.
  looked_at timestamptz,
  created_at timestamptz NOT NULL,
  settled_at timestamptz,
  CHECK ((state = 'waiting') = (settled_at IS NULL))
);
CREATE INDEX core_payment_off_reward ON core_payment_off (reward_id);
-- One waits for each plan's next payment. One on an invoice that isn't paid holds nothing else up.
CREATE UNIQUE INDEX core_payment_off_open ON core_payment_off (subscription_id)
  WHERE state = 'waiting' AND invoice_ref IS NULL;

-- A reward is taken back only once nothing of it is with the payment provider: the operation takes
-- that off in the same batch, and does not where the minute's step took it up since it was read.
CREATE FUNCTION core_reward_take_back() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.state = 'waiting' AND (OLD.moved_to IS NOT NULL OR EXISTS (
      SELECT 1 FROM core_payment_off WHERE reward_id = OLD.id AND state = 'waiting')) THEN
    RAISE EXCEPTION 'core_reward_in_use';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_reward_take_back BEFORE UPDATE OF state ON core_reward
  FOR EACH ROW WHEN (NEW.state = 'taken_back')
  EXECUTE FUNCTION core_reward_take_back();

-- A plan doesn't change price or pause while free time is being added to it: the late answer would
-- put the old price back.
CREATE FUNCTION core_subscription_change_free_time() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_reward WHERE subscription_id = NEW.subscription_id
      AND state = 'waiting' AND moved_to IS NOT NULL) THEN
    RAISE EXCEPTION 'core_reward_in_use';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_subscription_change_free_time BEFORE INSERT ON core_subscription_change
  FOR EACH ROW EXECUTE FUNCTION core_subscription_change_free_time();

CREATE TABLE core_free_visit (
  id text COLLATE "C" PRIMARY KEY,
  code text COLLATE "C" NOT NULL UNIQUE,
  -- Who gives it. Null once that Person is erased.
  member_id text COLLATE "C" REFERENCES core_person (id) ON DELETE SET NULL,
  -- Which one it is: a month (2027-01), `once`, or the reward it came from.
  turn text COLLATE "C" NOT NULL,
  -- The pass it gives, as the setting said (`object:id`), and its name.
  pass text COLLATE "C" NOT NULL,
  until timestamptz NOT NULL,
  -- The friend, once it is used.
  first_name text COLLATE "C",
  person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE SET NULL,
  codes jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(codes) = 'array'),
  held_type text COLLATE "C",
  held_id text COLLATE "C",
  used_at timestamptz,
  created_at timestamptz NOT NULL,
  UNIQUE (member_id, turn)
);
CREATE INDEX core_free_visit_person ON core_free_visit (person_id);
CREATE INDEX core_free_visit_codes ON core_free_visit USING gin (codes);

CREATE TABLE core_reward_mail (
  id text COLLATE "C" PRIMARY KEY,
  -- link: to the friend, whose link counts. given: to either of them. milestone. visit: to the
  -- friend, the visit they were given. second: to the member, it was not their link.
  what text COLLATE "C" NOT NULL CHECK (what IN ('link', 'given', 'milestone', 'visit', 'second')),
  -- The referral, reward, milestone or free visit it is about.
  about_id text COLLATE "C" NOT NULL,
  -- Null for a friend who is nobody on file yet.
  person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE CASCADE,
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
  UNIQUE (what, about_id, to_address)
);
CREATE INDEX core_reward_mail_due ON core_reward_mail (state, next_at);
CREATE INDEX core_reward_mail_person ON core_reward_mail (person_id);
