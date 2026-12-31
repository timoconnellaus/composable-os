-- Stage 188 (ADRs 2480 to 2483): telling members about a change. Adds only.
--
-- 1. `core_notice`: one thing a business tells people: what is changing, the words, who hears and
--    how. Kept, so members can read it again under "What's changed".
CREATE TABLE core_notice (
  id text COLLATE "C" PRIMARY KEY,
  what text COLLATE "C" NOT NULL CHECK (what IN ('hours', 'rules', 'price', 'class', 'other')),
  title text COLLATE "C" NOT NULL CHECK (length(title) BETWEEN 1 AND 60),
  -- What staff wrote, its details unfilled. A price's own facts are the host's and are not here.
  words text COLLATE "C" NOT NULL CHECK (length(words) <= 2000),
  -- The day the change starts, in the business's calendar.
  starts_on date,
  channels jsonb NOT NULL CHECK (jsonb_typeof(channels) = 'array'),
  -- Who hears, as it was chosen, and in words ("Everyone", "On Unlimited").
  audience jsonb NOT NULL,
  audience_label text COLLATE "C" NOT NULL CHECK (length(audience_label) <= 200),
  -- When it goes; `scheduled` until then. `stopped`: called off before it went, or a price rise
  -- called off before its day.
  send_at timestamptz NOT NULL,
  state text COLLATE "C" NOT NULL CHECK (state IN ('scheduled', 'sent', 'stopped')),
  sent_at timestamptz,
  stopped_at timestamptz,
  -- When it was last sent again to those who had not opened it.
  again_at timestamptz,
  sent_by text COLLATE "C",
  created_at timestamptz NOT NULL
);
CREATE INDEX core_notice_due ON core_notice (send_at) WHERE state = 'scheduled';

-- 2. `core_notice_person`: one person told, or why not. For a new price, one row for each
--    membership: who pays is told, and `facts` is what their message said.
CREATE TABLE core_notice_person (
  id text COLLATE "C" PRIMARY KEY,
  notice_id text COLLATE "C" NOT NULL REFERENCES core_notice (id) ON DELETE CASCADE,
  -- Who is told: the person, a child's parent, or who pays.
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  -- The child it is about, when a parent is told.
  about_id text COLLATE "C" REFERENCES core_person (id) ON DELETE SET NULL,
  subscription_id text COLLATE "C",
  -- A guest (core_guest_visit), who is told by email alone.
  visit_id text COLLATE "C",
  -- `queued`: on its way. `waiting`: told later (a contract, another change under way), looked at
  -- again at `next_at`. `told`: at least one channel took it. `not_told`: none did.
  state text COLLATE "C" NOT NULL CHECK (state IN ('queued', 'waiting', 'told', 'not_told', 'left_out', 'stopped')),
  reason text COLLATE "C" CHECK (reason IS NULL OR length(reason) <= 40),
  facts jsonb,
  -- The app and texts; the email is a row of core_notice_mail. Null: not chosen, or no such way.
  app_state text COLLATE "C" CHECK (app_state IN ('queued', 'sent', 'skipped', 'failed')),
  text_state text COLLATE "C" CHECK (text_state IN ('queued', 'sending', 'sent', 'skipped', 'failed')),
  -- Counts its sends: a second one has keys of its own.
  sends bigint NOT NULL DEFAULT 1,
  next_at timestamptz,
  told_at timestamptz,
  opened_at timestamptz,
  created_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX core_notice_person_once
  ON core_notice_person (notice_id, person_id, coalesce(subscription_id, ''));
CREATE INDEX core_notice_person_mine ON core_notice_person (person_id, created_at);
CREATE INDEX core_notice_person_subscription ON core_notice_person (subscription_id) WHERE subscription_id IS NOT NULL;
CREATE INDEX core_notice_person_due ON core_notice_person (next_at) WHERE next_at IS NOT NULL;

-- 3. `core_notice_mail`: its emails (as core_owing_mail).
CREATE TABLE core_notice_mail (
  id text COLLATE "C" PRIMARY KEY,
  recipient_id text COLLATE "C" NOT NULL REFERENCES core_notice_person (id) ON DELETE CASCADE,
  to_address text COLLATE "C" NOT NULL,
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
CREATE INDEX core_notice_mail_due ON core_notice_mail (state, next_at);
CREATE INDEX core_notice_mail_recipient ON core_notice_mail (recipient_id);

-- 4. `core_price_rise`: the new price a notice tells people of. The amounts are in minor units.
CREATE TABLE core_price_rise (
  notice_id text COLLATE "C" PRIMARY KEY REFERENCES core_notice (id) ON DELETE CASCADE,
  plan_object text COLLATE "C" NOT NULL,
  plan_id text COLLATE "C" NOT NULL,
  plan_title text COLLATE "C" NOT NULL,
  price_id text COLLATE "C" NOT NULL,
  -- The location whose own price it is; null: the usual price.
  location_id text COLLATE "C",
  from_amount bigint NOT NULL CHECK (from_amount >= 0),
  to_amount bigint NOT NULL CHECK (to_amount > from_amount),
  currency text COLLATE "C" NOT NULL,
  -- The start of the day it is from, in the business's time zone.
  starts_at timestamptz NOT NULL,
  -- Those in a contract are told, and pay it, once it is over.
  skip_contracts boolean NOT NULL,
  -- People who joined less than this many months before it was sent keep their price.
  joined_months bigint NOT NULL DEFAULT 0 CHECK (joined_months BETWEEN 0 AND 24),
  -- What it promised, as the settings were: days of notice, and days to leave with no fee.
  notice_days bigint NOT NULL,
  leave_days bigint NOT NULL,
  -- When the plan's own price became it, for whoever joins from then.
  applied_at timestamptz
);
CREATE INDEX core_price_rise_due ON core_price_rise (starts_at) WHERE applied_at IS NULL;

-- 5. `core_rule_change`: a setting of a pack that changes on a day. A record made before that day is
--    still judged by the value it was made under (ADR 2482).
CREATE TABLE core_rule_change (
  id text COLLATE "C" PRIMARY KEY,
  notice_id text COLLATE "C" REFERENCES core_notice (id) ON DELETE SET NULL,
  extension_id text COLLATE "C" NOT NULL,
  setting text COLLATE "C" NOT NULL,
  -- `was` is written again as it applies: what was in force until then.
  was jsonb,
  value jsonb NOT NULL,
  starts_at timestamptz NOT NULL,
  applied_at timestamptz,
  stopped_at timestamptz,
  created_at timestamptz NOT NULL
);
CREATE INDEX core_rule_change_setting ON core_rule_change (extension_id, setting, starts_at);
CREATE INDEX core_rule_change_due ON core_rule_change (starts_at) WHERE applied_at IS NULL AND stopped_at IS NULL;
