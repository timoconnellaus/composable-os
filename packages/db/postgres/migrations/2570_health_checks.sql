-- Stage 177 (ADRs 2370 to 2373): a yes on a health question can hold bookings and the door until a
-- person on the staff has read it, or until a doctor's letter is read. Adds only, but for one rule
-- of core_member_file that is made looser. Nothing holds anybody until a business turns it on
-- (`health_holds` in core_settings). Marked breaking all the same (stage 70): a release before this
-- one would let a person book whom a health check holds, so a rollback must not cross it.
-- cos: breaking
--
-- 1. `core_health_question`: what a yes does, question by question. Beside the document, not in its
--    versions: what was agreed to never changes, and what the business does with it may.
-- 2. `core_health_check`: one thing to look at about one Person, and what came of it. It holds them
--    while it is open, and again once `good_until` has passed. No answer is in it.
-- 3. `core_health_sent`: what the Person sent for it: a letter (a private file) or their own words.
-- 4. `core_health_decision`: each thing staff said about it, kept.
-- 5. `core_health_mail`: the host's own emails about it. They say that a form was read, never what
--    is on it.
-- 6. `core_health_wait`: a membership that finished joining and is not charged until they can train.
CREATE TABLE core_health_question (
  document_id text COLLATE "C" NOT NULL REFERENCES core_agreement_document (id) ON DELETE CASCADE,
  question_key text COLLATE "C" NOT NULL,
  -- `tell`: staff who read answers are told, and nothing is held. No row says the same.
  does text COLLATE "C" NOT NULL CHECK (does IN ('tell', 'read', 'letter', 'days')),
  -- For `days`: how many days off.
  days bigint CHECK (days BETWEEN 1 AND 365),
  -- [{"object": "bookings.classtype", "id": "…"}]: what it holds; empty: everything, the door too.
  only_records jsonb NOT NULL DEFAULT '[]',
  updated_at timestamptz NOT NULL,
  updated_by text COLLATE "C",
  PRIMARY KEY (document_id, question_key),
  CHECK ((does = 'days') = (days IS NOT NULL))
);

CREATE TABLE core_health_check (
  id text COLLATE "C" NOT NULL PRIMARY KEY,
  -- Null once the Person was erased and the business still keeps it.
  person_id text COLLATE "C",
  -- `form`: a yes on a health form. `hurt`: staff started it for someone hurt here.
  source text COLLATE "C" NOT NULL CHECK (source IN ('form', 'hurt')),
  document_id text COLLATE "C",
  -- The form they last answered yes on: its answers are read from there.
  acceptance_id text COLLATE "C",
  -- What it takes: staff reading the answers, a doctor's letter, the person's own words that they
  -- are better, or only the days passing.
  need text COLLATE "C" NOT NULL CHECK (need IN ('read', 'letter', 'form', 'days')),
  only_records jsonb NOT NULL DEFAULT '[]',
  state text COLLATE "C" NOT NULL CHECK (state IN ('open', 'ok')),
  opened_at timestamptz NOT NULL,
  opened_by text COLLATE "C",
  -- Private: what staff wrote when they started it.
  note text COLLATE "C",
  -- Since when it has waited for staff; null while it waits for the person.
  waiting_since timestamptz,
  -- For `days`: when it is over by itself.
  ends_at timestamptz,
  -- What staff asked the person for, in their words. The person reads it.
  asked text COLLATE "C",
  -- What coaches read, and the person: "No jumping until 1 May".
  coach_line text COLLATE "C",
  -- OK until then, and held again after it; null with `ok`: no end.
  good_until timestamptz,
  decided_by text COLLATE "C",
  decided_at timestamptz,
  -- The owner was told it has waited more than a day; the person was reminded of `good_until`.
  told_at timestamptz,
  reminded_at timestamptz,
  -- After an erase: when it was, and until when it is kept.
  erased_at timestamptz,
  keep_until timestamptz,
  rev bigint NOT NULL DEFAULT 1,
  CHECK ((source = 'form') = (document_id IS NOT NULL)),
  CHECK ((person_id IS NULL) = (erased_at IS NOT NULL)),
  CHECK ((erased_at IS NULL) = (keep_until IS NULL)),
  CHECK (source = 'form' OR need <> 'read')
);
CREATE INDEX core_health_check_person ON core_health_check (person_id);
CREATE INDEX core_health_check_waiting ON core_health_check (waiting_since) WHERE waiting_since IS NOT NULL AND person_id IS NOT NULL;
CREATE INDEX core_health_check_until ON core_health_check (good_until) WHERE state = 'ok' AND good_until IS NOT NULL AND person_id IS NOT NULL;
CREATE INDEX core_health_check_acceptance ON core_health_check (acceptance_id);
CREATE INDEX core_health_check_keep ON core_health_check (keep_until) WHERE keep_until IS NOT NULL;

CREATE TABLE core_health_sent (
  id text COLLATE "C" NOT NULL PRIMARY KEY,
  check_id text COLLATE "C" NOT NULL REFERENCES core_health_check (id) ON DELETE CASCADE,
  -- The letter (core_member_file); null when they wrote words only.
  file_id text COLLATE "C" UNIQUE,
  words text COLLATE "C",
  sent_at timestamptz NOT NULL,
  -- The customer account that sent it; null once erased.
  sent_by text COLLATE "C",
  CHECK (file_id IS NOT NULL OR words IS NOT NULL)
);
CREATE INDEX core_health_sent_check ON core_health_sent (check_id, sent_at);

CREATE TABLE core_health_decision (
  id text COLLATE "C" NOT NULL PRIMARY KEY,
  check_id text COLLATE "C" NOT NULL REFERENCES core_health_check (id) ON DELETE CASCADE,
  what text COLLATE "C" NOT NULL CHECK (what IN ('ok', 'limits', 'more')),
  good_until timestamptz,
  coach_line text COLLATE "C",
  asked text COLLATE "C",
  by_user text COLLATE "C" NOT NULL,
  at timestamptz NOT NULL
);
CREATE INDEX core_health_decision_check ON core_health_decision (check_id, at);

CREATE TABLE core_health_mail (
  id text COLLATE "C" NOT NULL PRIMARY KEY,
  check_id text COLLATE "C" NOT NULL REFERENCES core_health_check (id) ON DELETE CASCADE,
  person_id text COLLATE "C" NOT NULL,
  -- `read`: staff read it, or asked for more. `again`: its date is two weeks away. `started`: staff
  -- started one.
  what text COLLATE "C" NOT NULL CHECK (what IN ('read', 'again', 'started')),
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
CREATE INDEX core_health_mail_due ON core_health_mail (state, next_at);
CREATE INDEX core_health_mail_person ON core_health_mail (person_id);

CREATE TABLE core_health_wait (
  -- The subscription's id, which is its checkout's.
  subscription_id text COLLATE "C" NOT NULL PRIMARY KEY,
  -- What was agreed, worked out again from the day they can train: {"price", "trialDays",
  -- "freeUntil", "payDay"} (packages/core/src/subscriptions/health-wait.ts).
  terms jsonb NOT NULL,
  state text COLLATE "C" NOT NULL CHECK (state IN ('waiting', 'started', 'over')),
  created_at timestamptz NOT NULL,
  -- The last time the provider was asked to start charging, and what it said when it refused.
  asked_at timestamptz,
  error text COLLATE "C",
  starts_at timestamptz
);
CREATE INDEX core_health_wait_open ON core_health_wait (created_at) WHERE state = 'waiting';

-- A letter the business keeps after its Person was erased has no Person. Looser than migration
-- 2300's rule: every row that held before still holds.
ALTER TABLE core_member_file DROP CONSTRAINT core_member_file_person;
ALTER TABLE core_member_file ADD CONSTRAINT core_member_file_person CHECK (
  person_id IS NOT NULL
  OR (use = 'shared' AND user_id IS NOT NULL)
  OR (use = 'private' AND object_type IS NOT DISTINCT FROM 'health_letter')
);

-- Kept until its date and no less: erased, and past `keep_until`. The answers it was read from go
-- with it, in the purge's own batch.
CREATE FUNCTION core_health_check_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.keep_until IS NULL OR OLD.keep_until > now() THEN
    RAISE EXCEPTION 'core_health_check_kept';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_health_check_no_delete BEFORE DELETE ON core_health_check
  FOR EACH ROW
  EXECUTE FUNCTION core_health_check_no_delete();

-- What staff said is kept as it was said.
CREATE FUNCTION core_health_decision_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_health_decision_fixed';
END
$$;
CREATE TRIGGER core_health_decision_fixed BEFORE UPDATE ON core_health_decision
  FOR EACH ROW
  EXECUTE FUNCTION core_health_decision_fixed();

-- The one place a yes becomes something to look at, whoever recorded it: the person, a parent, the
-- desk, staff from paper, or a visitor whose payment has just said who they are. It reads what each
-- question does now and keeps it, so a setting changed later holds nobody for an old answer. Days
-- off stand beside what staff must read: one is over by itself and the other never is.
CREATE FUNCTION core_health_check_open(acceptance text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  who text;
  document text;
  given timestamptz;
  resting boolean;
  wants text;
  scope jsonb;
  over_at timestamptz;
  held core_health_check%ROWTYPE;
  still boolean;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_settings s
      WHERE s.key = 'health_holds' AND s.value -> 'on' = 'true'::jsonb) THEN
    RETURN;
  END IF;
  SELECT a.person_id, a.document_id, a.accepted_at INTO who, document, given
    FROM core_agreement_acceptance a WHERE a.id = acceptance AND a.erased_at IS NULL;
  IF who IS NULL THEN
    RETURN;
  END IF;
  FOREACH resting IN ARRAY ARRAY[false, true] LOOP
    WITH said AS (
      SELECT q.does, q.days, q.only_records
      FROM core_agreement_answer n
      CROSS JOIN LATERAL jsonb_array_elements(n.answers) AS one(answer)
      JOIN core_health_question q
        ON q.document_id = document AND q.question_key = one.answer ->> 'key'
      WHERE n.acceptance_id = acceptance AND one.answer -> 'yes' = 'true'::jsonb
        AND q.does <> 'tell' AND (q.does = 'days') = resting
    )
    SELECT
      CASE WHEN resting THEN max(does) WHEN bool_or(does = 'letter') THEN 'letter' ELSE max(does) END,
      CASE WHEN bool_or(only_records = '[]'::jsonb) THEN '[]'::jsonb ELSE (
        SELECT jsonb_agg(DISTINCT each.item) FROM said s2
        CROSS JOIN LATERAL jsonb_array_elements(s2.only_records) AS each(item)) END,
      given + make_interval(days => max(days)::int)
    INTO wants, scope, over_at FROM said;
    CONTINUE WHEN wants IS NULL;

    SELECT * INTO held FROM core_health_check c
      WHERE c.person_id = who AND c.document_id = document AND (c.need = 'days') = resting
      ORDER BY c.opened_at DESC, c.id DESC LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN
      INSERT INTO core_health_check (id, person_id, source, document_id, acceptance_id, need,
        only_records, state, opened_at, waiting_since, ends_at)
      VALUES ('hck_' || replace(gen_random_uuid()::text, '-', ''), who, 'form', document,
        acceptance, wants, scope, 'open', given, CASE WHEN wants = 'read' THEN given END, over_at);
      CONTINUE;
    END IF;
    still := held.state = 'open' AND (held.ends_at IS NULL OR held.ends_at > given);
    -- A letter that is still good is not asked for twice: the new answer is only read.
    IF held.state = 'ok' AND held.need = 'letter' AND wants = 'letter' AND held.good_until > given THEN
      wants := 'read';
    END IF;
    -- Still open: whichever asks for more, and everything either holds.
    IF still THEN
      IF held.need = 'letter' THEN
        wants := 'letter';
      END IF;
      IF held.only_records = '[]'::jsonb OR scope = '[]'::jsonb THEN
        scope := '[]'::jsonb;
      ELSE
        SELECT jsonb_agg(DISTINCT each.item) INTO scope
          FROM jsonb_array_elements(held.only_records || scope) AS each(item);
      END IF;
      over_at := greatest(over_at, held.ends_at);
    END IF;
    UPDATE core_health_check SET acceptance_id = acceptance, need = wants, only_records = scope,
      state = 'open',
      opened_at = CASE WHEN still THEN held.opened_at ELSE given END,
      waiting_since = CASE WHEN still AND held.waiting_since IS NOT NULL THEN held.waiting_since
        WHEN wants = 'read' THEN given END,
      ends_at = over_at,
      asked = CASE WHEN still THEN held.asked END,
      coach_line = CASE WHEN still THEN held.coach_line END,
      good_until = NULL,
      told_at = CASE WHEN still THEN held.told_at END,
      reminded_at = NULL, rev = held.rev + 1
    WHERE id = held.id;
  END LOOP;
END
$$;

CREATE FUNCTION core_health_check_on_answer() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM core_health_check_open(NEW.acceptance_id);
  RETURN NULL;
END
$$;
CREATE TRIGGER core_health_check_on_answer AFTER INSERT ON core_agreement_answer
  FOR EACH ROW WHEN (NEW.any_yes)
  EXECUTE FUNCTION core_health_check_on_answer();

CREATE FUNCTION core_health_check_on_settle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM core_health_check_open(NEW.id);
  RETURN NULL;
END
$$;
CREATE TRIGGER core_health_check_on_settle AFTER UPDATE OF person_id ON core_agreement_acceptance
  FOR EACH ROW WHEN (OLD.person_id IS NULL AND NEW.person_id IS NOT NULL)
  EXECUTE FUNCTION core_health_check_on_settle();
