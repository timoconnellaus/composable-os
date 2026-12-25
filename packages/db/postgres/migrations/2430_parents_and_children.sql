-- Stage 163 (ADRs 2230 to 2234): a parent adds a child, signs for them, joins them and pays, and what
-- happens when a child gets too old for a plan or turns 18.
--
-- 1. `core_person_link.kept_at`: someone who turned 18 said the link may stay. Without it a link gives
--    nothing from their 18th birthday (`core_person_link_open`), on the business's own day.
-- 2. `core_family_request`: what a parent did to their family that staff read or answer: a child
--    added, one who may be on file already, one to take off, a sign-in address someone else holds.
-- 3. `core_guardian_signing`: a parent or guardian signs for a child: in the app, from an emailed
--    link, or on paper. A link's token is kept as its SHA-256 only.
-- 4. `core_age_step`: a child too old for their plan on a birthday: what the family was told, their
--    answer and what was done.
-- 5. `core_family_mail`: the host's own emails about these (as core_person_stop_mail).
-- 6. `core_order.for_person_id`: a parent bought it for this child, who holds what it grants.
-- 7. `core_subscription.then_plan_id`: the plan it moves to with its price (ADR 2111).
--
-- Only adds, and one check allows more than before (an acceptance from a parent's emailed link).
-- Marked breaking all the same (stage 70): a release before this one would let a parent read an
-- adult child's records and give a child's purchase to the parent, so a rollback must not cross it.
-- cos: breaking
ALTER TABLE core_person_link
  ADD COLUMN kept_at timestamptz,
  -- When the family was told that it ends on the 18th birthday.
  ADD COLUMN told_at timestamptz;

CREATE FUNCTION core_person_link_open(dependant text, kept timestamptz, at timestamptz)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT kept IS NOT NULL OR NOT EXISTS (
    SELECT 1 FROM core_person_birth_date b WHERE b.person_id = dependant
      AND core_age_on(b.birth_date, core_business_day(at)) >= 18)
$$;

-- Staff linked these people as adults already, knowing it: the link stays as it was.
UPDATE core_person_link l SET kept_at = now()
WHERE l.ended_at IS NULL AND NOT core_person_link_open(l.dependant_id, NULL, now());

CREATE OR REPLACE FUNCTION core_person_link_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_person_link l JOIN core_person d ON d.id = l.dependant_id
      AND d.deleted_at IS NULL JOIN core_person g ON g.id = l.guardian_id
      AND g.deleted_at IS NULL WHERE l.guardian_id = NEW.guardian_id
      AND l.dependant_id = NEW.dependant_id AND l.kind = 'guardian' AND l.ended_at IS NULL
      AND core_person_link_open(l.dependant_id, l.kept_at, now())) THEN
    RAISE EXCEPTION 'core_person_link_not_live';
  END IF;
  RETURN NULL;
END
$$;

CREATE TABLE core_family_request (
  id text COLLATE "C" PRIMARY KEY,
  guardian_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('add', 'remove', 'sign_in')),
  -- The child: made or linked for `add` (null while staff look), named for the others.
  person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE CASCADE,
  given_name text COLLATE "C",
  family_name text COLLATE "C",
  birth_date date,
  email text COLLATE "C",
  -- "Anything we should know": staff read it, a class list never does.
  note text COLLATE "C",
  state text COLLATE "C" NOT NULL CHECK (state IN ('waiting', 'done', 'refused')),
  created_at timestamptz NOT NULL,
  decided_at timestamptz,
  decided_by text COLLATE "C",
  CHECK (kind <> 'add' OR person_id IS NOT NULL OR state <> 'done')
);
CREATE INDEX core_family_request_guardian ON core_family_request (guardian_id, created_at);
CREATE INDEX core_family_request_person ON core_family_request (person_id);
CREATE INDEX core_family_request_waiting ON core_family_request (created_at) WHERE state = 'waiting';

CREATE TABLE core_guardian_signing (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  "by" text COLLATE "C" NOT NULL CHECK ("by" IN ('guardian', 'link', 'paper')),
  state text COLLATE "C" NOT NULL CHECK (state IN ('waiting', 'signed', 'cancelled')),
  guardian_id text COLLATE "C" REFERENCES core_person (id) ON DELETE SET NULL,
  signer_name text COLLATE "C" NOT NULL CHECK (length(signer_name) BETWEEN 1 AND 200),
  signer_email text COLLATE "C",
  -- What they are to the child, in their own words: mother, father, legal guardian.
  relationship text COLLATE "C",
  -- The sentence they signed, as it was shown.
  statement text COLLATE "C",
  token_hash text COLLATE "C" UNIQUE,
  expires_at timestamptz,
  signed_on date,
  signed_at timestamptz,
  recorded_by text COLLATE "C",
  created_at timestamptz NOT NULL,
  CHECK ((state = 'signed') = (signed_at IS NOT NULL)),
  CHECK (state <> 'signed' OR (relationship IS NOT NULL AND statement IS NOT NULL)),
  CHECK (state <> 'waiting' OR ("by" = 'link' AND token_hash IS NOT NULL AND expires_at IS NOT NULL))
);
-- One waiting and one signed at a time for a child.
CREATE UNIQUE INDEX core_guardian_signing_waiting ON core_guardian_signing (person_id) WHERE state = 'waiting';
CREATE UNIQUE INDEX core_guardian_signing_signed ON core_guardian_signing (person_id) WHERE state = 'signed';

ALTER TABLE core_agreement_acceptance ADD COLUMN signing_id text COLLATE "C";
ALTER TABLE core_agreement_acceptance DROP CONSTRAINT core_agreement_acceptance_check6;
ALTER TABLE core_agreement_acceptance ADD CONSTRAINT core_agreement_acceptance_link_check CHECK (
  channel != 'link' OR (account_id IS NULL
    AND (by = 'self' OR (by = 'guardian' AND signing_id IS NOT NULL AND agent_person_id IS NULL))));
ALTER TABLE core_agreement_acceptance ADD CONSTRAINT core_agreement_acceptance_signing_check CHECK (
  signing_id IS NULL OR (by = 'guardian' AND channel = 'link'));

CREATE TABLE core_age_step (
  id text COLLATE "C" PRIMARY KEY,
  subscription_id text COLLATE "C" NOT NULL REFERENCES core_subscription (id) ON DELETE CASCADE,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  -- The plan they are too old for, the birthday and the age they turn on it.
  plan_id text COLLATE "C" NOT NULL,
  plan_title text COLLATE "C" NOT NULL,
  birthday date NOT NULL,
  age bigint NOT NULL,
  what text COLLATE "C" NOT NULL CHECK (what IN ('move', 'end', 'ask')),
  -- When it ends or moves: the birthday, or the end of what is paid.
  happens_at timestamptz NOT NULL,
  to_plan_id text COLLATE "C",
  to_plan_title text COLLATE "C",
  to_price_id text COLLATE "C",
  to_amount bigint CHECK (to_amount IS NULL OR to_amount >= 0),
  to_interval text COLLATE "C" CHECK (to_interval IS NULL OR to_interval IN ('week', 'month', 'year')),
  to_interval_count bigint,
  -- told: the family knows; done: moved or set to end; kept: nobody answered, or it could not be
  -- done, and staff were told; cancelled: the plan ended or the date of birth changed.
  state text COLLATE "C" NOT NULL CHECK (state IN ('told', 'done', 'kept', 'cancelled')),
  answered_by text COLLATE "C",
  answered_at timestamptz,
  -- Set to end already when they chose otherwise: the provider was asked to keep it going then, and
  -- until its event says so the plan still reads as ending.
  resume_asked_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  UNIQUE (subscription_id, plan_id, birthday),
  CHECK (what <> 'move' OR (to_plan_id IS NOT NULL AND to_amount IS NOT NULL AND to_interval IS NOT NULL
    AND to_interval_count IS NOT NULL))
);
CREATE INDEX core_age_step_told ON core_age_step (happens_at) WHERE state = 'told';
CREATE INDEX core_age_step_person ON core_age_step (person_id);

CREATE TABLE core_family_mail (
  id text COLLATE "C" PRIMARY KEY,
  what text COLLATE "C" NOT NULL CHECK (what IN ('sign', 'signed', 'added', 'too_old', 'turning_18', 'turned_18')),
  -- The child it is about, and the person it goes to (null: a parent known by their address only).
  child_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE CASCADE,
  subject_id text COLLATE "C" NOT NULL,
  to_address text COLLATE "C" NOT NULL,
  -- A signing link's token, only until the email has gone.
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
  UNIQUE (what, subject_id, to_address)
);
CREATE INDEX core_family_mail_due ON core_family_mail (state, next_at);
CREATE INDEX core_family_mail_child ON core_family_mail (child_id);
CREATE INDEX core_family_mail_person ON core_family_mail (person_id);

ALTER TABLE core_order ADD COLUMN for_person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE SET NULL;
CREATE INDEX core_order_for_person ON core_order (for_person_id) WHERE for_person_id IS NOT NULL;
CREATE OR REPLACE VIEW rec_order AS
SELECT
  o.id, o.person_id, o.email, o.currency, o.total, o.paid,
  o.total - o.paid - o.credited AS balance, o.refunded, o.state, o.pay, o.deposit,
  o.balance_due_at, o.expires_at, o.placed_as, o.paid_at, o.cancelled_at, o.refunded_at,
  o.created_at, o.updated_at,
  CASE WHEN o.invoice_id IS NULL THEN o.tax_amount
    ELSE coalesce((SELECT i.tax_total FROM core_invoice i WHERE i.id = o.invoice_id), 0)
  END AS tax_amount,
  o.tax_refunded, o.tax_country,
  (o.paid - o.refunded) - (o.tax_amount - o.tax_refunded) AS net,
  o.subscription_id, o.period_start, o.period_end, o.period_flag,
  o.discount, o.invoice_id, o.credited, o.for_person_id
FROM core_order o;

ALTER TABLE core_subscription
  ADD COLUMN then_plan_id text COLLATE "C",
  ADD COLUMN then_plan_title text COLLATE "C",
  ADD CONSTRAINT core_subscription_then_plan_check CHECK (
    (then_plan_id IS NULL) = (then_plan_title IS NULL) AND (then_plan_id IS NULL OR moves_at IS NOT NULL));

-- An acceptance by a guardian: over a live link, or from an emailed link they signed. The rest of the
-- trigger is migration 2240's.
CREATE OR REPLACE FUNCTION core_agreement_acceptance_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_agreement_acceptance a WHERE a.id = NEW.id) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  ELSIF NEW.erased_at IS NOT NULL OR NEW.typed_name IS NULL THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  ELSIF NEW.context IS NOT NULL AND (NOT (NEW.context IS JSON) OR NOT EXISTS (
      SELECT 1 FROM core_agreement_point p
      WHERE p.document_id = NEW.document_id AND p.point = 'quote')) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  ELSIF (NEW.person_id IS NULL) <> (NEW."by" = 'guest') THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  ELSIF NEW."by" = 'guest' AND NOT EXISTS (SELECT 1 FROM core_order o WHERE o.id = NEW.order_id)
      AND NOT EXISTS (SELECT 1 FROM core_subscription_checkout c
        WHERE c.id = NEW.subscription_checkout) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  ELSIF NOT EXISTS (
      SELECT 1 FROM core_agreement_version v
      JOIN core_agreement_document d ON d.id = v.document_id
      WHERE v.id = NEW.version_id AND v.document_id = NEW.document_id
        AND (NEW.context IS NOT NULL OR v.hash = NEW.shown_hash)
        AND d.state = 'live' AND d.current_version_id IS NOT NULL
        AND v.number >= (SELECT c.number FROM core_agreement_version c
          WHERE c.id = d.current_version_id)) THEN
    RAISE EXCEPTION 'core_agreement_version_not_open';
  ELSIF NEW."by" IN ('self', 'guardian') AND (
      EXISTS (SELECT 1 FROM core_agreement_minor m WHERE m.person_id = CASE NEW."by" WHEN 'self'
          THEN NEW.person_id ELSE NEW.agent_person_id END)
      OR core_person_child(CASE NEW."by" WHEN 'self' THEN NEW.person_id
          ELSE NEW.agent_person_id END, NEW.accepted_at)
    ) THEN
    RAISE EXCEPTION 'core_agreement_minor_self';
  -- Nobody agrees for an adult: a date of birth says when a dependant stops being a child.
  ELSIF NEW."by" = 'guardian'
      AND NOT EXISTS (SELECT 1 FROM core_agreement_minor m WHERE m.person_id = NEW.person_id)
      AND core_person_child_by_age(NEW.person_id, NEW.accepted_at) IS FALSE THEN
    RAISE EXCEPTION 'core_agreement_not_a_minor';
  -- Read and signed from an emailed link: the signing of this batch, for this person.
  ELSIF NEW.signing_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM core_guardian_signing s
      WHERE s.id = NEW.signing_id AND s.person_id = NEW.person_id AND s.state = 'signed'
        AND s."by" = 'link' AND s.signed_at = NEW.accepted_at) THEN
    RAISE EXCEPTION 'core_guardian_signing_not_open';
  ELSIF NEW."by" = 'guardian' AND NEW.signing_id IS NULL AND NOT EXISTS (
      SELECT 1 FROM core_person_link l
      JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
      JOIN core_person p ON p.id = l.dependant_id AND p.deleted_at IS NULL
      WHERE l.guardian_id = NEW.agent_person_id AND l.dependant_id = NEW.person_id
        AND l.kind = 'guardian' AND l.ended_at IS NULL
        AND core_person_link_open(l.dependant_id, l.kept_at, NEW.accepted_at)) THEN
    RAISE EXCEPTION 'core_person_link_not_live';
  END IF;
  RETURN NEW;
END
$$;
