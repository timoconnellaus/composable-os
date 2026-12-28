-- Stage 183 (ADRs 2433 and 2434): who each place on an order is for, with the most one person, one
-- family and one group may take; and what giving a place up gave back.
--
-- 1. `core_order_person`: one row for each unit of a line whose object says `sellable.people`.
-- 2. `core_order_person_limits`: the most of each, held in the write that takes the places.
-- 3. `core_pull_out`: a place given up, once, and what it gave back.
-- 4. `core_sellable_refund_due`: several places given up on one order are each owed their own.
-- 5. `core_family_mail` also sends a guest their link.
--
-- A release before this one runs on this schema: what it changes only allows more. It is marked
-- breaking all the same (stage 70): that release knows nothing of member prices, limits or places
-- given up, and would charge a member the full price of a free place, so a rollback must not cross it.
-- cos: breaking
CREATE TABLE core_order_person (
  id text COLLATE "C" PRIMARY KEY,
  order_id text COLLATE "C" NOT NULL REFERENCES core_order (id) ON DELETE CASCADE,
  line_id text COLLATE "C" NOT NULL,
  -- Which of the line's units, from 0.
  unit bigint NOT NULL CHECK (unit >= 0),
  -- The buyer, a child of theirs, or somebody they bring.
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('self', 'child', 'guest')),
  -- Null for a visitor (they only typed an address), and for a guest until it is paid.
  person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE SET NULL,
  -- What the buyer typed for a guest. Null: they gave no name.
  name text COLLATE "C",
  email text COLLATE "C",
  -- Whose booking it is: the buyer's Person, else `email:` and the address.
  booked_by text COLLATE "C" NOT NULL,
  -- What the limits count over (a ticket type's event).
  of_object text COLLATE "C" NOT NULL,
  of_id text COLLATE "C" NOT NULL,
  -- The limits when it was booked. Null: none, or a person on the staff let them past.
  most_each bigint,
  most_family bigint,
  most_others bigint,
  state text COLLATE "C" NOT NULL CHECK (state IN ('held', 'going', 'gone')),
  -- What it gave (a ticket), once it was paid.
  object_type text COLLATE "C",
  record_id text COLLATE "C",
  -- A guest's own link, as a SHA-256 only.
  token_hash text COLLATE "C",
  token_until timestamptz,
  links_sent bigint NOT NULL DEFAULT 0,
  -- This guest was merged with somebody else, so whoever holds a link the buyer was given has none.
  link_ended boolean NOT NULL DEFAULT false,
  signed_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  UNIQUE (line_id, unit),
  CHECK ((token_hash IS NULL) = (token_until IS NULL)),
  CHECK ((object_type IS NULL) = (record_id IS NULL))
);
CREATE INDEX core_order_person_order ON core_order_person (order_id);
CREATE INDEX core_order_person_of ON core_order_person (of_object, of_id, booked_by) WHERE state <> 'gone';
CREATE INDEX core_order_person_person ON core_order_person (person_id) WHERE person_id IS NOT NULL;
CREATE INDEX core_order_person_record ON core_order_person (object_type, record_id) WHERE record_id IS NOT NULL;

-- Two orders at once for the last place a family may take: the lock makes them take turns, so the
-- second counts the first.
CREATE FUNCTION core_order_person_limits() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  who text := coalesce(NEW.person_id, NEW.booked_by);
BEGIN
  IF NEW.state = 'gone' OR (NEW.most_each IS NULL AND NEW.most_family IS NULL AND NEW.most_others IS NULL) THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('core_order_person:' || NEW.of_object || ':' || NEW.of_id, 0));
  IF NEW.most_each IS NOT NULL AND NEW.kind <> 'guest' AND (
    SELECT count(*) FROM core_order_person p
    WHERE p.of_object = NEW.of_object AND p.of_id = NEW.of_id AND p.state <> 'gone' AND p.id <> NEW.id
      AND p.kind <> 'guest' AND coalesce(p.person_id, p.booked_by) = who
  ) >= NEW.most_each THEN
    RAISE EXCEPTION 'core_order_person_each';
  END IF;
  IF NEW.most_others IS NOT NULL AND NEW.kind = 'guest' AND (
    SELECT count(*) FROM core_order_person p
    WHERE p.of_object = NEW.of_object AND p.of_id = NEW.of_id AND p.state <> 'gone' AND p.id <> NEW.id
      AND p.kind = 'guest' AND p.booked_by = NEW.booked_by
  ) >= NEW.most_others THEN
    RAISE EXCEPTION 'core_order_person_others';
  END IF;
  IF NEW.most_family IS NOT NULL AND (
    SELECT count(*) FROM core_order_person p
    WHERE p.of_object = NEW.of_object AND p.of_id = NEW.of_id AND p.state <> 'gone' AND p.id <> NEW.id
      AND p.booked_by = NEW.booked_by
  ) >= NEW.most_family THEN
    RAISE EXCEPTION 'core_order_person_family';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_order_person_limits BEFORE INSERT ON core_order_person
  FOR EACH ROW EXECUTE FUNCTION core_order_person_limits();
-- A late payment staff keep takes the places again.
CREATE TRIGGER core_order_person_limits_again BEFORE UPDATE OF state ON core_order_person
  FOR EACH ROW WHEN (OLD.state = 'gone' AND NEW.state <> 'gone')
  EXECUTE FUNCTION core_order_person_limits();

CREATE TABLE core_pull_out (
  -- What was given up (a ticket): once.
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  order_id text COLLATE "C" NOT NULL REFERENCES core_order (id) ON DELETE CASCADE,
  line_id text COLLATE "C" NOT NULL,
  gives text COLLATE "C" NOT NULL CHECK (gives IN ('money', 'credit', 'nothing')),
  amount bigint NOT NULL CHECK (amount >= 0),
  paid bigint NOT NULL CHECK (paid >= 0),
  currency text COLLATE "C" NOT NULL,
  -- The buyer, a person on the staff, or the business calling it off.
  why text COLLATE "C" NOT NULL CHECK (why IN ('buyer', 'staff', 'called_off')),
  by_user text COLLATE "C",
  reason text COLLATE "C",
  created_at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id)
);
CREATE INDEX core_pull_out_order ON core_pull_out (order_id);

DROP INDEX core_sellable_refund_due_uq;
CREATE UNIQUE INDEX core_sellable_refund_due_uq ON core_sellable_refund_due
  (order_id, (coalesce(payment_ref, '')), (CASE WHEN entered = 'pulled_out' THEN record_id ELSE '' END));

ALTER TABLE core_family_mail DROP CONSTRAINT core_family_mail_what_check;
ALTER TABLE core_family_mail ADD CONSTRAINT core_family_mail_what_check
  CHECK (what IN ('sign', 'signed', 'added', 'too_old', 'turning_18', 'turned_18', 'guest'));
