-- Stage 44 (ADR 1890, 2026-12-24): a person under 18 asks their parent or guardian to agree.
--
-- 1. A document's words for a parent. A question ("Do you have an injury?") and the line ticked
--    ("I have read the waiver") speak to the person who does the activity. A guardian answering
--    for a child reads a second wording that names the child. A question's is in its own JSON
--    (`childText`), as its text is; the line's is a column beside it, in the draft and in each
--    published version, and the version's trigger compares it like every other part of the draft.
-- 2. What was asked, so the app can say whom and when, and does not ask a parent twice over.
-- 3. The emails that go with it, the host's own mail, sent once each (as core_agreement_copy).
-- 4. Which paper forms were for a minor, kept when the mark or the family link that said so goes.
ALTER TABLE core_agreement_document ADD COLUMN draft_child_tick_label text COLLATE "C";
ALTER TABLE core_agreement_version ADD COLUMN child_tick_label text COLLATE "C";

CREATE OR REPLACE FUNCTION core_agreement_version_from_draft() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_agreement_version v WHERE v.id = NEW.id) THEN
    RAISE EXCEPTION 'core_agreement_version_immutable';
  ELSIF NOT EXISTS (SELECT 1 FROM core_agreement_document d WHERE d.id = NEW.document_id
      AND d.draft_rev = NEW.draft_rev AND d.state != 'retired' AND d.draft_title = NEW.title
      AND d.draft_body IS NOT DISTINCT FROM NEW.body
      AND d.draft_tick_label IS NOT DISTINCT FROM NEW.tick_label
      AND d.draft_child_tick_label IS NOT DISTINCT FROM NEW.child_tick_label
      AND d.draft_questions IS NOT DISTINCT FROM NEW.questions AND d.draft_how = NEW.how
      AND d.draft_who = NEW.who AND d.draft_for = NEW.for_whom
      AND d.draft_ask_again_months IS NOT DISTINCT FROM NEW.ask_again_months) THEN
    RAISE EXCEPTION 'core_agreement_draft_changed';
  ELSIF NEW.number != 1 + COALESCE((SELECT MAX(v.number) FROM core_agreement_version v
      WHERE v.document_id = NEW.document_id), 0) THEN
    RAISE EXCEPTION 'core_agreement_draft_changed';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER core_agreement_document_14_draft_changes ON core_agreement_document;
CREATE TRIGGER core_agreement_document_14_draft_changes BEFORE UPDATE OF draft_title, draft_body, draft_tick_label, draft_child_tick_label, draft_questions, draft_how, draft_who, draft_for, draft_ask_again_months, draft_updated_at, draft_updated_by, draft_updated_via ON core_agreement_document
  FOR EACH ROW WHEN ((NEW.draft_title IS DISTINCT FROM OLD.draft_title
      OR NEW.draft_body IS DISTINCT FROM OLD.draft_body
      OR NEW.draft_tick_label IS DISTINCT FROM OLD.draft_tick_label
      OR NEW.draft_child_tick_label IS DISTINCT FROM OLD.draft_child_tick_label
      OR NEW.draft_questions IS DISTINCT FROM OLD.draft_questions
      OR NEW.draft_how IS DISTINCT FROM OLD.draft_how
      OR NEW.draft_who IS DISTINCT FROM OLD.draft_who
      OR NEW.draft_for IS DISTINCT FROM OLD.draft_for
      OR NEW.draft_ask_again_months IS DISTINCT FROM OLD.draft_ask_again_months
      OR NEW.draft_updated_at IS DISTINCT FROM OLD.draft_updated_at
      OR NEW.draft_updated_by IS DISTINCT FROM OLD.draft_updated_by
      OR NEW.draft_updated_via IS DISTINCT FROM OLD.draft_updated_via)
      AND NEW.draft_rev IS DISTINCT FROM OLD.draft_rev + 1)
  EXECUTE FUNCTION core_agreement_document_draft_changes();

-- One time a person under 18 asked. `guardian`: their linked parents or guardians were asked to
-- agree. `gym`: nobody is linked to them, and staff were asked to link someone.
-- `about_*` is the record they were on (a class), read through what they may see themselves; it
-- only words the message that tells them they can carry on.
CREATE TABLE core_agreement_ask (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('guardian', 'gym')),
  -- The ids of the documents that stopped them, a JSON list: done when none of these is due.
  documents jsonb NOT NULL DEFAULT '[]',
  about_object text COLLATE "C",
  about_id text COLLATE "C",
  asked_at timestamptz NOT NULL,
  -- The last time they asked again, if they did.
  again_at timestamptz,
  -- When the sweep last looked whether anything is still due, so it takes turns.
  checked_at timestamptz NOT NULL,
  -- When nothing was due for them any more.
  done_at timestamptz,
  CHECK ((about_object IS NULL) = (about_id IS NULL))
);
-- One open ask of each kind for a person: two presses at once are one ask.
CREATE UNIQUE INDEX core_agreement_ask_open ON core_agreement_ask (person_id, kind) WHERE done_at IS NULL;
CREATE INDEX core_agreement_ask_checked ON core_agreement_ask (checked_at) WHERE done_at IS NULL;
CREATE INDEX core_agreement_ask_person ON core_agreement_ask (person_id, asked_at);

-- One email of an ask. `ask`: to a parent or guardian, sent only while they are linked. `told`: to
-- the person who asked, once nothing is due. Its words are made when it is sent, never kept here.
CREATE TABLE core_agreement_ask_mail (
  id text COLLATE "C" PRIMARY KEY,
  ask_id text COLLATE "C" NOT NULL REFERENCES core_agreement_ask (id) ON DELETE CASCADE,
  what text COLLATE "C" NOT NULL CHECK (what IN ('ask', 'told')),
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  to_address text COLLATE "C" NOT NULL,
  state text COLLATE "C" NOT NULL CHECK (state IN ('queued', 'sending', 'sent', 'waiting', 'failed', 'cancelled')),
  -- The gatekeeper sends one email per key, however often it is asked.
  send_key text COLLATE "C" NOT NULL UNIQUE,
  attempts bigint NOT NULL DEFAULT 0,
  next_at timestamptz,
  claimed_at timestamptz,
  sent_at timestamptz,
  pending_action_id text COLLATE "C",
  error text COLLATE "C",
  created_at timestamptz NOT NULL
);
CREATE INDEX core_agreement_ask_mail_due ON core_agreement_ask_mail (state, next_at);
CREATE INDEX core_agreement_ask_mail_ask ON core_agreement_ask_mail (ask_id);
CREATE INDEX core_agreement_ask_mail_person ON core_agreement_ask_mail (person_id);

-- A paper form recorded for a minor (ADR 0643 as amended 2026-12-24). The acceptance never changes,
-- so this is beside it. Written when the form is recorded, when the mark is cleared and when a
-- linked guardian is erased; its answers are then never shown to the person it was for.
CREATE TABLE core_agreement_minor_form (
  acceptance_id text COLLATE "C" PRIMARY KEY REFERENCES core_agreement_acceptance (id) ON DELETE CASCADE
);
