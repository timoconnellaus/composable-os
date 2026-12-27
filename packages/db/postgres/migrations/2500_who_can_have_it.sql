-- Stage 170 (ADRs 2300 to 2303): who can have an offer, a plan or a price; proof people send; and
-- an offer's money off a membership. Adds, and allows more than before: a discount's use may be a
-- subscription's (`order_id` empty), and may take nothing off the money (a free pass). Nothing
-- there changes what it says. It is marked breaking all the same (stage 70): a release before this
-- one joins every use to its order, and would sell a price for students to anybody, so a rollback
-- must not cross it.
-- cos: breaking

-- 1. The kinds of proof a business takes: Student, Senior, a company it has an arrangement with.
CREATE TABLE core_proof_kind (
  id text COLLATE "C" PRIMARY KEY,
  name text COLLATE "C" NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 60),
  -- What to show, as the person reads it: "Your student card, with this year on it".
  ask text COLLATE "C" CHECK (ask IS NULL OR length(ask) <= 200),
  -- How long a yes lasts: so many months, or until the next such day of the year.
  lasts text COLLATE "C" NOT NULL DEFAULT 'months' CHECK (lasts IN ('months', 'until')),
  months bigint CHECK (months IS NULL OR months BETWEEN 1 AND 120),
  until_month bigint CHECK (until_month IS NULL OR until_month BETWEEN 1 AND 12),
  until_day bigint CHECK (until_day IS NULL OR until_day BETWEEN 1 AND 31),
  state text COLLATE "C" NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'closed')),
  created_at timestamptz NOT NULL,
  created_by text COLLATE "C",
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C",
  CONSTRAINT core_proof_kind_length_check CHECK (
    CASE lasts WHEN 'months' THEN months IS NOT NULL
      ELSE until_month IS NOT NULL AND until_day IS NOT NULL END
  )
);
CREATE UNIQUE INDEX core_proof_kind_name_uq ON core_proof_kind (lower(name)) WHERE state = 'open';

CREATE VIEW rec_proof_kind AS
SELECT id, name, ask, lasts, months, until_month, until_day, state, created_at, created_by,
  updated_at, updated_by
FROM core_proof_kind;

-- 2. One person's proof. It counts while it is `approved` and its day has not passed.
CREATE TABLE core_person_proof (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  kind_id text COLLATE "C" NOT NULL REFERENCES core_proof_kind (id),
  state text COLLATE "C" NOT NULL CHECK (state IN ('waiting', 'approved', 'refused', 'ended')),
  sent_by text COLLATE "C" NOT NULL CHECK (sent_by IN ('person', 'guardian', 'staff')),
  sent_at timestamptz NOT NULL,
  -- The last day it counts, in the business's calendar.
  good_until date,
  decided_by text COLLATE "C",
  decided_at timestamptz,
  -- Why not, as the person reads it.
  words text COLLATE "C" CHECK (words IS NULL OR length(words) <= 300),
  -- When they were told it ends soon.
  told_at timestamptz,
  rev bigint NOT NULL DEFAULT 1,
  CONSTRAINT core_person_proof_dated_check CHECK (state <> 'approved' OR good_until IS NOT NULL)
);
CREATE UNIQUE INDEX core_person_proof_waiting_uq ON core_person_proof (person_id, kind_id) WHERE state = 'waiting';
CREATE UNIQUE INDEX core_person_proof_approved_uq ON core_person_proof (person_id, kind_id) WHERE state = 'approved';
CREATE INDEX core_person_proof_queue_idx ON core_person_proof (sent_at) WHERE state = 'waiting';
CREATE INDEX core_person_proof_until_idx ON core_person_proof (good_until) WHERE state = 'approved';

-- 3. A person's postcode, for what is for locals. Given once by them, changed by staff. Beside the
--    date of birth, never a column of core_person.
CREATE TABLE core_person_postcode (
  person_id text COLLATE "C" PRIMARY KEY REFERENCES core_person (id) ON DELETE CASCADE,
  postcode text COLLATE "C" NOT NULL CHECK (length(postcode) BETWEEN 2 AND 12),
  given_by text COLLATE "C" NOT NULL CHECK (given_by IN ('person', 'guardian', 'staff')),
  set_by text COLLATE "C",
  set_at timestamptz NOT NULL
);

-- 4. The emails about proof and about a price that is going to change, sent once each (as
--    core_person_stop_mail). `about_id`: the proof, or the subscription. `detail`: what a change of
--    price says, as it was when it was worked out.
CREATE TABLE core_offer_mail (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  what text COLLATE "C" NOT NULL CHECK (what IN ('proof_approved', 'proof_refused', 'proof_ending', 'price_changing')),
  about_id text COLLATE "C" NOT NULL,
  detail jsonb,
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
CREATE INDEX core_offer_mail_due ON core_offer_mail (state, next_at);
CREATE INDEX core_offer_mail_person ON core_offer_mail (person_id);

-- 5. What a membership is paid instead of its usual price, and why: an offer, or a price only some
--    people can have. One row for the subscription it was started with (its checkout's id).
CREATE TABLE core_subscription_deal (
  subscription_id text COLLATE "C" PRIMARY KEY REFERENCES core_subscription_checkout (id),
  source text COLLATE "C" NOT NULL CHECK (source IN ('offer', 'price')),
  kind text COLLATE "C" CHECK (kind IS NULL OR kind IN ('code', 'automatic')),
  discount_object text COLLATE "C",
  discount_id text COLLATE "C",
  title text COLLATE "C" NOT NULL,
  -- The deal as agreed: a percentage, money, or a set price, off `usual_amount`.
  off_kind text COLLATE "C" CHECK (off_kind IS NULL OR off_kind IN ('percent', 'amount', 'price')),
  off_value double precision,
  -- The plan it is for, and what is paid with it, now, and what is paid without it.
  plan_id text COLLATE "C" NOT NULL,
  price_id text COLLATE "C",
  amount bigint NOT NULL CHECK (amount >= 0),
  "interval" text COLLATE "C" NOT NULL CHECK ("interval" IN ('week', 'month', 'year')),
  interval_count bigint NOT NULL CHECK (interval_count BETWEEN 1 AND 52),
  usual_amount bigint NOT NULL CHECK (usual_amount >= 0),
  usual_price_id text COLLATE "C",
  usual_interval text COLLATE "C" NOT NULL CHECK (usual_interval IN ('week', 'month', 'year')),
  usual_interval_count bigint NOT NULL CHECK (usual_interval_count BETWEEN 1 AND 52),
  -- So many payments, then the usual price. Null: for as long as `holds` is true.
  payments bigint CHECK (payments IS NULL OR payments BETWEEN 1 AND 12),
  -- What must stay true, any one of them: {"proofs": ["prf_…"], "families": true, "plans": ["…"]}.
  -- Null: nothing, it never changes by itself.
  holds jsonb,
  -- For a second, third and later child, what comes off for each and the plans it counts:
  -- {"second": 30, "third": 40, "later": 50, "plans": ["…"]}, and which child this is.
  steps jsonb,
  child bigint,
  -- The plan they asked to change to, with this deal worked out on it: adopted when it applies.
  next jsonb,
  state text COLLATE "C" NOT NULL CHECK (state IN ('opened', 'running', 'over')),
  -- When it is looked at again.
  check_at timestamptz,
  -- The price they were last told of, so they are told of a change once.
  told_amount bigint,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  CONSTRAINT core_subscription_deal_whole_check CHECK (
    CASE source WHEN 'offer'
      THEN kind IS NOT NULL AND discount_id IS NOT NULL AND off_kind IS NOT NULL AND off_value IS NOT NULL
      ELSE discount_id IS NULL AND payments IS NULL END
  )
);
CREATE INDEX core_subscription_deal_check_idx ON core_subscription_deal (check_at) WHERE state = 'running' AND check_at IS NOT NULL;
CREATE INDEX core_subscription_deal_discount_idx ON core_subscription_deal (discount_id) WHERE discount_id IS NOT NULL;

-- 6. A use may be a subscription's, held while its page can be paid (`expires_at`); and a deal may
--    give something instead of money off (`gift`: a thing handed over, or the record it granted).
ALTER TABLE core_discount_use
  ALTER COLUMN order_id DROP NOT NULL,
  ADD COLUMN subscription_id text COLLATE "C",
  ADD COLUMN expires_at timestamptz,
  ADD COLUMN gift text COLLATE "C",
  ADD COLUMN gift_object text COLLATE "C",
  ADD COLUMN gift_id text COLLATE "C",
  ADD COLUMN gift_given_at timestamptz,
  ADD COLUMN gift_record_id text COLLATE "C",
  ADD CONSTRAINT core_discount_use_for_check CHECK ((order_id IS NULL) <> (subscription_id IS NULL));
ALTER TABLE core_discount_use DROP CONSTRAINT core_discount_use_amount_check;
ALTER TABLE core_discount_use ADD CONSTRAINT core_discount_use_amount_check CHECK (amount > 0 OR gift IS NOT NULL AND amount = 0);
CREATE INDEX core_discount_use_subscription_idx ON core_discount_use (subscription_id) WHERE subscription_id IS NOT NULL;

-- `rec_discount_use`: a membership's too, with the money of its first payment.
CREATE OR REPLACE VIEW rec_discount_use AS
SELECT
  u.id, u.discount_object, u.discount_id, u.code_object, u.code_id, u.kind, u.person_id,
  u.order_id, u.state, u.amount, u.created_at, u.updated_at,
  o.state AS order_state, coalesce(o.currency, c.currency) AS currency,
  o.total AS order_total,
  u.subscription_id, u.gift, u.gift_given_at
FROM core_discount_use u
LEFT JOIN core_order o ON o.id = u.order_id
LEFT JOIN core_subscription_checkout c ON c.id = u.subscription_id;

-- 7. Who counts as one person where something is once each (ADR 2303): the same address without its
--    +tag, as before; and now the same mobile, or the same name and date of birth. A shared mobile
--    is no proof on its own inside a family: a parent, their child and that child's brothers and
--    sisters are different people, and so are two people whose dates of birth differ.
CREATE FUNCTION core_folded_email(email text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN strpos(email, '+') > 1 AND strpos(email, '+') < strpos(email, '@')
    THEN substr(email, 1, strpos(email, '+') - 1) || substr(email, strpos(email, '@'))
    ELSE email END
$$;

-- A parent and child, or two children of one parent: people who may share a mobile and are not one
-- person. A child who turned 18 is asked about here too, link kept or not (core_person_link_open is
-- for what a link opens): a birthday does not make them their parent.
CREATE FUNCTION core_one_family(a text, b text) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM core_person_link l WHERE l.ended_at IS NULL
      AND ((l.guardian_id = a AND l.dependant_id = b) OR (l.guardian_id = b AND l.dependant_id = a)))
  OR EXISTS (
    SELECT 1 FROM core_person_link mine
    JOIN core_person_link theirs ON theirs.guardian_id = mine.guardian_id AND theirs.ended_at IS NULL
    WHERE mine.dependant_id = a AND theirs.dependant_id = b AND mine.ended_at IS NULL)
$$;

CREATE FUNCTION core_same_people(person text) RETURNS TABLE (person_id text) LANGUAGE sql STABLE AS $$
  SELECT person
  UNION
  -- The indexed expression of core_person_emails, spelled as its index is.
  SELECT theirs.person_id FROM core_person_emails mine
  JOIN core_person_emails theirs ON (
    CASE
      WHEN strpos(theirs.email, '+') > 1 AND strpos(theirs.email, '+') < strpos(theirs.email, '@')
      THEN substr(theirs.email, 1, strpos(theirs.email, '+') - 1) || substr(theirs.email, strpos(theirs.email, '@'))
      ELSE theirs.email
    END
  ) = core_folded_email(mine.email)
  WHERE mine.person_id = person
  UNION
  SELECT theirs.person_id FROM core_person_phones mine
  JOIN core_person_phones theirs ON theirs.number_normalised = mine.number_normalised
  LEFT JOIN core_person_birth_date mb ON mb.person_id = mine.person_id
  LEFT JOIN core_person_birth_date tb ON tb.person_id = theirs.person_id
  WHERE mine.person_id = person AND theirs.person_id <> person
    AND length(mine.number_normalised) >= 8
    AND (mb.birth_date IS NULL OR tb.birth_date IS NULL OR mb.birth_date = tb.birth_date)
    AND NOT core_one_family(person, theirs.person_id)
  UNION
  SELECT t.id FROM core_person m
  JOIN core_person t ON t.name_key = m.name_key AND t.id <> m.id
  LEFT JOIN core_person_birth_date mb ON mb.person_id = m.id
  LEFT JOIN core_person_birth_date tb ON tb.person_id = t.id
  WHERE m.id = person AND m.name_key IS NOT NULL AND m.name_key <> ''
    AND (mb.birth_date = tb.birth_date
      -- Where one has no year, the day and month people gave as their birthday.
      OR ((mb.birth_date IS NULL OR tb.birth_date IS NULL)
        AND m.birth_day = t.birth_day AND m.birth_month = t.birth_month))
$$;

-- The three rules that count people, asking it (triggers/commerce.sql and subscriptions.sql); a
-- held use past its page's life counts no more. The use is given as jsonb: a function whose header
-- names a table cannot be copied before its tables are (postgres-draft.ts).
CREATE FUNCTION core_discount_use_past(u jsonb) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT ((u->>'max_uses')::integer IS NOT NULL AND (
      SELECT count(*) FROM core_discount_use o
      WHERE o.discount_object = (u->>'discount_object') AND o.discount_id = (u->>'discount_id')
        AND (o.state = 'used' OR (o.state = 'held' AND (o.expires_at IS NULL OR o.expires_at > now())))
    ) >= (u->>'max_uses')::integer)
    OR ((u->>'code_max_uses')::integer IS NOT NULL AND (
      SELECT count(*) FROM core_discount_use o
      WHERE o.code_object = (u->>'code_object') AND o.code_id = (u->>'code_id')
        AND (o.state = 'used' OR (o.state = 'held' AND (o.expires_at IS NULL OR o.expires_at > now())))
    ) >= (u->>'code_max_uses')::integer)
    OR ((u->>'max_per_person')::integer IS NOT NULL AND (
      SELECT count(*) FROM core_discount_use o
      WHERE o.discount_object = (u->>'discount_object') AND o.discount_id = (u->>'discount_id')
        AND (o.state = 'used' OR (o.state = 'held' AND (o.expires_at IS NULL OR o.expires_at > now())))
        AND o.person_id IN (SELECT s.person_id FROM core_same_people(u->>'person_id') s)
    ) >= (u->>'max_per_person')::integer)
$$;

CREATE OR REPLACE FUNCTION core_discount_use_limit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state IN ('held', 'used') AND NEW.kind = 'code' AND core_discount_use_past(to_jsonb(NEW)) THEN
    RAISE EXCEPTION 'core_discount_use_limit';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION core_discount_use_auto_limit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state IN ('held', 'used') AND NEW.kind = 'automatic' AND core_discount_use_past(to_jsonb(NEW)) THEN
    RAISE EXCEPTION 'core_discount_use_auto_limit';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION core_subscription_trial_folded() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM core_subscription_trial t
    WHERE t.holder_person_id IN (SELECT s.person_id FROM core_same_people(NEW.holder_person_id) s)
      AND t.holder_person_id <> NEW.holder_person_id
      AND t.plan_object = NEW.plan_object
      AND (t.used_at IS NOT NULL OR t.released_at IS NULL)
  ) THEN
    RAISE EXCEPTION 'core_subscription_trial_taken';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION core_sellable_once_folded() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state IN ('held', 'used') AND NEW.source = 'order' AND EXISTS (
    SELECT 1 FROM core_sellable_once o
    WHERE o.person_id IN (SELECT s.person_id FROM core_same_people(NEW.person_id) s)
      AND o.person_id <> NEW.person_id
      AND o.object_type = NEW.object_type
      AND o.state IN ('held', 'used')
  ) THEN
    RAISE EXCEPTION 'core_sellable_once_folded';
  END IF;
  RETURN NEW;
END
$$;

-- What a use is for never changes either.
DROP TRIGGER core_discount_use_fixed ON core_discount_use;
CREATE TRIGGER core_discount_use_fixed BEFORE UPDATE ON core_discount_use
  FOR EACH ROW WHEN (NEW.id IS DISTINCT FROM OLD.id
      OR NEW.discount_object IS DISTINCT FROM OLD.discount_object
      OR NEW.discount_id IS DISTINCT FROM OLD.discount_id
      OR NEW.code_object IS DISTINCT FROM OLD.code_object
      OR NEW.code_id IS DISTINCT FROM OLD.code_id OR NEW.kind IS DISTINCT FROM OLD.kind
      OR NEW.order_id IS DISTINCT FROM OLD.order_id
      OR NEW.subscription_id IS DISTINCT FROM OLD.subscription_id
      OR NEW.amount IS DISTINCT FROM OLD.amount
      OR NEW.max_uses IS DISTINCT FROM OLD.max_uses
      OR NEW.max_per_person IS DISTINCT FROM OLD.max_per_person
      OR NEW.code_max_uses IS DISTINCT FROM OLD.code_max_uses
      OR NEW.created_at IS DISTINCT FROM OLD.created_at OR (NEW.state IS DISTINCT FROM OLD.state
      AND NOT (OLD.state = 'held' AND NEW.state IN ('used', 'released'))))
  EXECUTE FUNCTION core_discount_use_fixed();
