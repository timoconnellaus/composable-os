-- Stage 181 (ADRs 2410 to 2412): a member brings somebody. Adds only, so a release before this one
-- runs on this schema, and with the setting off (`guests` in core_settings, off until it is set)
-- nothing is written here. It can be rolled back.
--
-- 1. `core_guest_visit`: one row for each time a member brings one person: to a class, to a room of
--    theirs, or for a plain visit (`object_type` null). The guest's own class booking and the
--    member's are named by it, so when one goes the other does.
-- 2. `core_guest_mail`: the host's own emails about them (as core_waiver_mail).
CREATE TABLE core_guest_visit (
  id text COLLATE "C" PRIMARY KEY,
  -- Who brings them. Null once that Person is erased.
  member_id text COLLATE "C" REFERENCES core_person (id) ON DELETE SET NULL,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  -- What was typed for them, by who brings them and then by themselves.
  first_name text COLLATE "C" NOT NULL,
  last_name text COLLATE "C",
  email text COLLATE "C",
  mobile text COLLATE "C",
  location_id text COLLATE "C" NOT NULL REFERENCES core_location (id) ON DELETE CASCADE,
  -- The location's own day, which the limits count by.
  day date NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  -- What they come to (a class), and what it is of (its class type; a room), which has its own limits.
  object_type text COLLATE "C",
  record_id text COLLATE "C",
  thing_type text COLLATE "C",
  thing_id text COLLATE "C",
  -- The booking of who brings them, and the guest's own when they have one.
  host_type text COLLATE "C",
  host_id text COLLATE "C",
  booking_type text COLLATE "C",
  booking_id text COLLATE "C",
  state text COLLATE "C" NOT NULL CHECK (state IN ('coming', 'came', 'missed', 'cancelled')),
  -- free: one of a plan's. pass: a visit of a pass. price: an amount. none: costs nothing.
  -- room: the room's own price for one more person, on the member's booking.
  pay text COLLATE "C" NOT NULL CHECK (pay IN ('free', 'pass', 'price', 'none', 'room')),
  amount bigint CHECK (amount IS NULL OR amount > 0),
  currency text COLLATE "C",
  -- The plan whose free one it is; the pass whose visit it is.
  plan_id text COLLATE "C",
  pass_type text COLLATE "C",
  pass_id text COLLATE "C",
  -- What they gave, hashed, so the same details typed again are found again.
  codes jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(codes) = 'array'),
  -- Their own link, as a SHA-256 only.
  token_hash text COLLATE "C",
  token_until timestamptz,
  links_sent bigint NOT NULL DEFAULT 0,
  -- They were merged with somebody else, so whoever holds a link the member was given has none.
  link_ended boolean NOT NULL DEFAULT false,
  -- They said on their link that they are coming.
  ready_at timestamptz,
  -- A person on the staff who booked it, what they let past and why.
  by_user text COLLATE "C",
  passed jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(passed) = 'array'),
  reason text COLLATE "C",
  cancelled_at timestamptz,
  -- late: they had not checked in by the business's time, so the place went to somebody else.
  cancelled_why text COLLATE "C"
    CHECK (cancelled_why IN ('member', 'staff', 'booking', 'class', 'late')),
  -- What it cost was asked for, or it cost nothing.
  settled_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  CHECK ((object_type IS NULL) = (record_id IS NULL)),
  CHECK ((thing_type IS NULL) = (thing_id IS NULL)),
  CHECK ((host_type IS NULL) = (host_id IS NULL)),
  CHECK ((booking_type IS NULL) = (booking_id IS NULL)),
  CHECK ((pass_type IS NULL) = (pass_id IS NULL)),
  CHECK ((token_hash IS NULL) = (token_until IS NULL)),
  CHECK (pay <> 'price' OR (amount IS NOT NULL AND currency IS NOT NULL)),
  CHECK (state <> 'cancelled' OR cancelled_at IS NOT NULL)
);
CREATE INDEX core_guest_visit_person ON core_guest_visit (person_id, day);
CREATE INDEX core_guest_visit_member ON core_guest_visit (member_id, day);
CREATE INDEX core_guest_visit_location ON core_guest_visit (location_id, day);
CREATE INDEX core_guest_visit_host ON core_guest_visit (host_type, host_id) WHERE host_id IS NOT NULL;
CREATE INDEX core_guest_visit_booking ON core_guest_visit (booking_type, booking_id) WHERE booking_id IS NOT NULL;
CREATE INDEX core_guest_visit_codes ON core_guest_visit USING gin (codes);
CREATE INDEX core_guest_visit_due ON core_guest_visit (ends_at) WHERE settled_at IS NULL;

CREATE TABLE core_guest_mail (
  id text COLLATE "C" PRIMARY KEY,
  -- link: to the guest, their own page. off: to the guest, it is cancelled. off_member: to who
  -- brought them, the same.
  what text COLLATE "C" NOT NULL CHECK (what IN ('link', 'off', 'off_member')),
  visit_id text COLLATE "C" NOT NULL REFERENCES core_guest_visit (id) ON DELETE CASCADE,
  to_address text COLLATE "C" NOT NULL,
  -- A link's token, only until the email has gone.
  token text COLLATE "C",
  state text COLLATE "C" NOT NULL CHECK (state IN ('queued', 'sending', 'sent', 'waiting', 'failed', 'cancelled')),
  send_key text COLLATE "C" NOT NULL UNIQUE,
  attempts bigint NOT NULL DEFAULT 0,
  next_at timestamptz,
  claimed_at timestamptz,
  sent_at timestamptz,
  pending_action_id text COLLATE "C",
  error text COLLATE "C",
  created_at timestamptz NOT NULL,
  UNIQUE (what, visit_id, to_address)
);
CREATE INDEX core_guest_mail_due ON core_guest_mail (state, next_at);
CREATE INDEX core_guest_mail_visit ON core_guest_mail (visit_id);
