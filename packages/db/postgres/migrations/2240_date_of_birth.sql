-- Stage 144 (ADR 2040): a person's date of birth, and who is a child.
--
-- The date is in a table of its own, never a column of core_person: no rec_* view, export, search or
-- query reads it. The day and month stay on core_person (ADR 0803) and are set with it.
--
-- Who is a child was: marked by staff, or with a live guardian link. It is now: marked by staff;
-- or, where a date of birth is held, under the age the business says a parent signs until
-- (18 unless it chose 16), on the business's own day; or, with no date held, a live guardian link,
-- as before. A linked child stops being one on that birthday with no write.
--
-- The rule is in two of the agreements' triggers, so this changes a rule. Every row there passes:
-- the triggers read a new row only, and with no date of birth held (none is, until someone gives
-- one) they answer as they did. A release before this one would read a child by the link only,
-- and be refused by the triggers here once a date is held, so a rollback must not cross it.
-- cos: breaking
CREATE TABLE core_person_birth_date (
  person_id text COLLATE "C" PRIMARY KEY REFERENCES core_person (id) ON DELETE CASCADE,
  birth_date date NOT NULL CHECK (birth_date >= DATE '1900-01-01'),
  given_by text COLLATE "C" NOT NULL CHECK (given_by IN ('person', 'guardian', 'staff')),
  set_by text COLLATE "C",
  set_at timestamptz NOT NULL
);

-- Whole years old on a day. Someone born on 29 February has their birthday on 1 March in a year
-- with no 29th, since 28 February is not yet their day.
CREATE FUNCTION core_age_on(birth date, day date) RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT (extract(year FROM day) - extract(year FROM birth))::integer
    - CASE WHEN (extract(month FROM day), extract(day FROM day))
        < (extract(month FROM birth), extract(day FROM birth)) THEN 1 ELSE 0 END
$$;

-- The business's own day at a moment: its time zone (org_timezone), UTC when none is set or the
-- one kept is not a zone.
CREATE FUNCTION core_business_day(at timestamptz) RETURNS date LANGUAGE plpgsql STABLE AS $$
BEGIN
  RETURN (at AT TIME ZONE coalesce((SELECT s.value #>> '{}' FROM core_settings s
    WHERE s.key = 'org_timezone' AND jsonb_typeof(s.value) = 'string'), 'UTC'))::date;
EXCEPTION WHEN invalid_parameter_value THEN
  RETURN (at AT TIME ZONE 'UTC')::date;
END
$$;

-- The age a parent or guardian signs until: 16 or 18, 18 unless the business chose 16.
CREATE FUNCTION core_signing_age() RETURNS integer LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN EXISTS (SELECT 1 FROM core_settings s
    WHERE s.key = 'age_signing' AND s.value = '16'::jsonb) THEN 16 ELSE 18 END
$$;

-- Whether a person is a child by their date of birth at a moment; null with no date held.
CREATE FUNCTION core_person_child_by_age(person text, at timestamptz) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT core_age_on(b.birth_date, core_business_day(at)) < core_signing_age()
  FROM core_person_birth_date b WHERE b.person_id = person
$$;

-- Whether a person is a child at a moment, the one rule reads and triggers share: by their date of
-- birth, else a live guardian link (not ended, both people out of the Trash). A person staff
-- marked is a minor whatever this says; the callers ask that themselves.
CREATE FUNCTION core_person_child(person text, at timestamptz) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT coalesce(core_person_child_by_age(person, at), EXISTS (
    SELECT 1 FROM core_person_link l
    JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
    JOIN core_person p ON p.id = l.dependant_id AND p.deleted_at IS NULL
    WHERE l.dependant_id = person AND l.kind = 'guardian' AND l.ended_at IS NULL))
$$;

-- A change of a date of birth, or of the signing age, changes who is a minor: it moves the
-- agreements revision the write guard reads, as a mark or a link does.
CREATE FUNCTION core_agreement_rev_birth_date() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_agreement_rev SET rev = rev + 1 WHERE id = 1;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_rev_birth_date
  AFTER INSERT OR UPDATE OR DELETE ON core_person_birth_date
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_rev_birth_date();
CREATE FUNCTION core_agreement_rev_signing_age() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF 'age_signing' IN (NEW.key, OLD.key) AND NEW.value IS DISTINCT FROM OLD.value THEN
    UPDATE core_agreement_rev SET rev = rev + 1 WHERE id = 1;
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_rev_signing_age AFTER INSERT OR UPDATE OR DELETE ON core_settings
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_rev_signing_age();

-- The two triggers that read a minor (triggers/agreements.sql), the rest of each as it was.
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
  ELSIF NEW."by" = 'guardian' AND NOT EXISTS (
      SELECT 1 FROM core_person_link l
      JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
      JOIN core_person p ON p.id = l.dependant_id AND p.deleted_at IS NULL
      WHERE l.guardian_id = NEW.agent_person_id AND l.dependant_id = NEW.person_id
        AND l.kind = 'guardian' AND l.ended_at IS NULL) THEN
    RAISE EXCEPTION 'core_person_link_not_live';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION core_agreement_copy_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_agreement_copy c WHERE c.acceptance_id = NEW.acceptance_id) THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF NEW.state <> 'queued' OR NEW.attempts <> 0 OR NEW.sent_at IS NOT NULL
      OR NEW.next_at IS NULL OR NEW.to_address IS NULL
      OR NEW.send_key <> 'agreement-copy:' || NEW.acceptance_id
      OR NEW.guardian_erased_at IS NOT NULL OR NEW.guardian_ended_at IS NOT NULL THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  -- Migration 0854's rule: the acceptance's own address, or for paper the Person's, and for
  -- paper never a minor's (marked, or a child: as the host reads a minor).
  ELSIF NEW.guardian_id IS NULL AND NOT EXISTS (
      SELECT 1 FROM core_agreement_acceptance a
      WHERE a.id = NEW.acceptance_id AND a.erased_at IS NULL AND a.person_id IS NOT NULL
        AND (
          (a."by" <> 'paper' AND a.email IS NOT NULL AND lower(a.email) = lower(NEW.to_address))
          OR (a."by" = 'paper'
            AND NOT EXISTS (SELECT 1 FROM core_agreement_minor m WHERE m.person_id = a.person_id)
            AND NOT core_person_child(a.person_id, now())
            AND (
              EXISTS (SELECT 1 FROM core_customer c WHERE c.person_id = a.person_id
                AND c.status = 'active' AND c.link_state = 'linked'
                AND lower(c.email) = lower(NEW.to_address))
              OR EXISTS (SELECT 1 FROM core_person_emails e WHERE e.person_id = a.person_id
                AND lower(e.email) = lower(NEW.to_address))))
        )) THEN
    RAISE EXCEPTION 'core_agreement_copy_address';
  -- A child's paper form: to a live guardian of the Person it is for (the link not ended, both
  -- out of the Trash, as the seam reads it), at that guardian's own linked sign-in address or
  -- one of their addresses.
  ELSIF NEW.guardian_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM core_agreement_acceptance a
      JOIN core_person d ON d.id = a.person_id AND d.deleted_at IS NULL
      JOIN core_person_link l ON l.dependant_id = a.person_id AND l.guardian_id = NEW.guardian_id
        AND l.kind = 'guardian' AND l.ended_at IS NULL
      JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
      WHERE a.id = NEW.acceptance_id AND a.erased_at IS NULL AND a."by" = 'paper'
        AND (
          EXISTS (SELECT 1 FROM core_customer c WHERE c.person_id = g.id
            AND c.status = 'active' AND c.link_state = 'linked'
            AND lower(c.email) = lower(NEW.to_address))
          OR EXISTS (SELECT 1 FROM core_person_emails e WHERE e.person_id = g.id
            AND lower(e.email) = lower(NEW.to_address)))) THEN
    RAISE EXCEPTION 'core_agreement_copy_address';
  END IF;
  RETURN NEW;
END
$$;
