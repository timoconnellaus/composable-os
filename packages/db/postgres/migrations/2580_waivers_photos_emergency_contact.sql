-- Stage 178 (ADRs 2380 to 2383): how long a waiver lasts and who signs it, a guest's signing link,
-- photo answers, an emergency contact and what a coach needs to know about a child. Adds only: with no
-- row in the new tables every document reads as it did.
--
-- 1. `core_agreement_rule`: what a business changes about a document without a new version.
-- 2. `core_agreement_place`: the locations a document is asked at. No row: all of them.
-- 3. `core_agreement_acceptance.ends_on`: the last day it counts, worked out when it was made.
-- 4. `core_agreement_witness`: the member of staff who witnessed it.
-- 5. `core_agreement_link`: a link a guest signs from. Its token is kept as a SHA-256 only.
-- 6. `core_waiver_mail`: the host's own emails about these (as core_family_mail).
-- 7. `core_photo_consent`: each answer about photos; the newest counts and none is changed.
-- 8. `core_emergency_contact`, `core_care_detail`: in no view, read one person at a time.
CREATE TABLE core_agreement_rule (
  document_id text COLLATE "C" PRIMARY KEY REFERENCES core_agreement_document (id),
  -- Null: for ever.
  lasts_months bigint CHECK (lasts_months BETWEEN 1 AND 120),
  -- Who is asked: any of members, visitors, guests, watchers.
  asks jsonb NOT NULL CHECK (jsonb_typeof(asks) = 'array'),
  -- Staff witness what is signed from this moment on. Null: nobody does.
  witness_from timestamptz,
  -- The document this one is signed with.
  part_of text COLLATE "C" REFERENCES core_agreement_document (id),
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C" NOT NULL,
  CHECK (part_of IS NULL OR part_of <> document_id)
);
CREATE INDEX core_agreement_rule_part ON core_agreement_rule (part_of) WHERE part_of IS NOT NULL;

CREATE TABLE core_agreement_place (
  document_id text COLLATE "C" NOT NULL REFERENCES core_agreement_document (id),
  location_id text COLLATE "C" NOT NULL REFERENCES core_location (id),
  PRIMARY KEY (document_id, location_id)
);
CREATE INDEX core_agreement_place_location ON core_agreement_place (location_id);

CREATE TABLE core_agreement_link (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  -- What they come as.
  "as" text COLLATE "C" NOT NULL CHECK ("as" IN ('guest', 'watching')),
  state text COLLATE "C" NOT NULL CHECK (state IN ('waiting', 'signed', 'cancelled')),
  email text COLLATE "C",
  token_hash text COLLATE "C" UNIQUE,
  expires_at timestamptz NOT NULL,
  signed_at timestamptz,
  sent_by text COLLATE "C" NOT NULL,
  created_at timestamptz NOT NULL,
  CHECK ((state = 'signed') = (signed_at IS NOT NULL)),
  CHECK (state <> 'waiting' OR token_hash IS NOT NULL)
);
CREATE UNIQUE INDEX core_agreement_link_waiting ON core_agreement_link (person_id) WHERE state = 'waiting';
CREATE INDEX core_agreement_link_person ON core_agreement_link (person_id, created_at);

ALTER TABLE core_agreement_acceptance
  ADD COLUMN ends_on date,
  -- Null in every row that exists and in every row an older release writes, so the check adds
  -- nothing for them.
  ADD COLUMN link_id text COLLATE "C" CONSTRAINT core_agreement_acceptance_guest_link_check CHECK (
    link_id IS NULL OR (by = 'self' AND channel = 'link' AND account_id IS NULL));
CREATE INDEX core_agreement_acceptance_ends ON core_agreement_acceptance (ends_on)
  WHERE ends_on IS NOT NULL AND erased_at IS NULL;

-- What was signed is never changed: the day it ends and the link it came from neither.
CREATE FUNCTION core_agreement_acceptance_end_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_acceptance_immutable';
END
$$;
CREATE TRIGGER core_agreement_acceptance_end_fixed BEFORE UPDATE ON core_agreement_acceptance
  FOR EACH ROW WHEN (NEW.ends_on IS DISTINCT FROM OLD.ends_on
    OR NEW.link_id IS DISTINCT FROM OLD.link_id)
  EXECUTE FUNCTION core_agreement_acceptance_end_fixed();

CREATE TABLE core_agreement_witness (
  acceptance_id text COLLATE "C" PRIMARY KEY REFERENCES core_agreement_acceptance (id) ON DELETE CASCADE,
  user_id text COLLATE "C" NOT NULL,
  -- The name they typed to sign as the witness.
  typed_name text COLLATE "C" NOT NULL CHECK (length(typed_name) BETWEEN 1 AND 200),
  witnessed_at timestamptz NOT NULL
);

CREATE TABLE core_waiver_mail (
  id text COLLATE "C" PRIMARY KEY,
  what text COLLATE "C" NOT NULL CHECK (what IN ('link', 'ends')),
  -- Whom the document is for, and whom the email goes to (a parent, for a child).
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  to_person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE CASCADE,
  -- The link, or the acceptance that ends.
  subject_id text COLLATE "C" NOT NULL,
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
  UNIQUE (what, subject_id, to_address)
);
CREATE INDEX core_waiver_mail_due ON core_waiver_mail (state, next_at);
CREATE INDEX core_waiver_mail_person ON core_waiver_mail (person_id);
CREATE INDEX core_waiver_mail_to_person ON core_waiver_mail (to_person_id);

CREATE TABLE core_photo_consent (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  -- app: the business's own app. ads: ads and social media.
  use text COLLATE "C" NOT NULL CHECK (use IN ('app', 'ads')),
  answer boolean NOT NULL,
  "by" text COLLATE "C" NOT NULL CHECK ("by" IN ('self', 'guardian', 'staff')),
  -- The parent who answered for a child, or the member of staff who wrote it down.
  by_person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE SET NULL,
  by_user_id text COLLATE "C",
  answered_at timestamptz NOT NULL
);
CREATE INDEX core_photo_consent_person ON core_photo_consent (person_id, use, answered_at DESC, id DESC);
CREATE INDEX core_photo_consent_by ON core_photo_consent (by_person_id) WHERE by_person_id IS NOT NULL;

CREATE FUNCTION core_photo_consent_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_photo_consent_immutable';
END
$$;
CREATE TRIGGER core_photo_consent_fixed BEFORE UPDATE ON core_photo_consent
  FOR EACH ROW WHEN (NEW.use IS DISTINCT FROM OLD.use OR NEW.answer IS DISTINCT FROM OLD.answer
    OR NEW."by" IS DISTINCT FROM OLD."by" OR NEW.answered_at IS DISTINCT FROM OLD.answered_at)
  EXECUTE FUNCTION core_photo_consent_fixed();

CREATE TABLE core_emergency_contact (
  person_id text COLLATE "C" PRIMARY KEY REFERENCES core_person (id) ON DELETE CASCADE,
  first_name text COLLATE "C" NOT NULL CHECK (length(first_name) BETWEEN 1 AND 100),
  -- Empty when they gave none.
  last_name text COLLATE "C" NOT NULL CHECK (length(last_name) <= 100),
  -- What they are to the person, in their own words.
  relation text COLLATE "C" NOT NULL CHECK (length(relation) BETWEEN 1 AND 80),
  phone text COLLATE "C" NOT NULL CHECK (length(phone) BETWEEN 3 AND 40),
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C" NOT NULL CHECK (updated_by IN ('self', 'guardian', 'staff'))
);

CREATE TABLE core_care_detail (
  person_id text COLLATE "C" PRIMARY KEY REFERENCES core_person (id) ON DELETE CASCADE,
  allergies text COLLATE "C" CHECK (length(allergies) <= 1000),
  medicine text COLLATE "C" CHECK (length(medicine) <= 1000),
  -- Who can collect them.
  collect text COLLATE "C" CHECK (length(collect) <= 1000),
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C" NOT NULL CHECK (updated_by IN ('guardian', 'staff'))
);

-- An acceptance from a guest's link names the link signed with it. The rest of the trigger is
-- migration 2430's.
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
  -- Signed by a guest from their own link: the link of this batch, for this person.
  ELSIF NEW.link_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM core_agreement_link l
      WHERE l.id = NEW.link_id AND l.person_id = NEW.person_id AND l.state = 'signed'
        AND l.signed_at = NEW.accepted_at) THEN
    RAISE EXCEPTION 'core_agreement_link_not_open';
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
