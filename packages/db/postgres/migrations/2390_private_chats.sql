-- Stage 159 (ADRs 1070, 2193 and 2194): a person's chats from the app. Adds only.
--
-- 1. `core_conversation.kind`: `inbox` is every row until now. `app` is the one chat a person has
--    with the business, in the shared inbox beside their emails. `direct` is a private chat between
--    a person and one staff account (`with_user_id`), read by those two.
-- 2. What keeps a private chat out of every other read is `private_to` on its messages (migration
--    1430's views, search, embeddings and summaries leave those out). Two triggers hold it: a
--    message of a private chat is private to that account, and is linked to no record.
-- 3. `core_chat_opening`: an admin opened one private chat to read it, why, and until when.
-- 4. `core_chat_report`: what one of the two sent the business: the words they chose, copied.
--
-- Marked breaking all the same (stage 70): a release before this one does not know the kinds, so
-- its inbox would list who has a private chat with whom. A rollback must not cross it.
-- cos: breaking
ALTER TABLE core_conversation
  ADD COLUMN kind text COLLATE "C" NOT NULL DEFAULT 'inbox' CHECK (kind IN ('inbox', 'app', 'direct')),
  ADD COLUMN with_user_id text COLLATE "C",
  ADD COLUMN person_read_at timestamptz,
  ADD COLUMN staff_read_at timestamptz,
  ADD CONSTRAINT core_conversation_kind_shape CHECK (
    (kind = 'inbox' AND with_user_id IS NULL)
    OR (kind = 'app' AND with_user_id IS NULL AND person_id IS NOT NULL AND channel = 'chat')
    OR (kind = 'direct' AND with_user_id IS NOT NULL AND person_id IS NOT NULL AND channel = 'chat'
      AND assignee_id IS NULL AND category IS NULL AND about_id IS NULL AND private_at IS NULL
      AND reply_due_at IS NULL AND snoozed_until IS NULL AND sender_address IS NULL)
  );
-- One chat with the business, and one with each member of staff, for each person.
CREATE UNIQUE INDEX core_conversation_chat_uq ON core_conversation (person_id, coalesce(with_user_id, ''))
  WHERE kind <> 'inbox';
CREATE INDEX core_conversation_with_idx ON core_conversation (with_user_id) WHERE with_user_id IS NOT NULL;

CREATE FUNCTION core_activity_direct() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  account text;
BEGIN
  SELECT c.with_user_id INTO account FROM core_conversation c
    WHERE c.id = NEW.conversation_id AND c.kind = 'direct';
  IF FOUND AND (NEW.private_to IS DISTINCT FROM account OR NEW.type <> 'chat') THEN
    RAISE EXCEPTION 'core_activity_direct';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_activity_direct BEFORE INSERT OR UPDATE OF conversation_id, private_to, type ON core_activity
  FOR EACH ROW WHEN (NEW.conversation_id IS NOT NULL)
  EXECUTE FUNCTION core_activity_direct();

CREATE FUNCTION core_activity_links_direct() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_activity a JOIN core_conversation c ON c.id = a.conversation_id
    WHERE a.id = NEW.activity_id AND c.kind = 'direct') THEN
    RAISE EXCEPTION 'core_activity_direct';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_activity_links_direct BEFORE INSERT OR UPDATE ON core_activity_links
  FOR EACH ROW
  EXECUTE FUNCTION core_activity_links_direct();

-- A private chat stays one, with the same account: its messages are private to that account.
CREATE FUNCTION core_conversation_direct_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_activity_direct';
END
$$;
CREATE TRIGGER core_conversation_direct_fixed BEFORE UPDATE OF kind, with_user_id ON core_conversation
  FOR EACH ROW WHEN (NEW.kind <> OLD.kind OR NEW.with_user_id IS DISTINCT FROM OLD.with_user_id)
  EXECUTE FUNCTION core_conversation_direct_fixed();

-- Reading a chat is not a change to it: only its two read marks may move and leave the version,
-- which is what a reply, a Close or an Assign was read at.
DROP TRIGGER core_conversation_stale ON core_conversation;
CREATE TRIGGER core_conversation_stale BEFORE UPDATE ON core_conversation
  FOR EACH ROW WHEN (
    NEW.version <> OLD.version + 1
    AND to_jsonb(NEW) - ARRAY['person_read_at', 'staff_read_at']
      IS DISTINCT FROM to_jsonb(OLD) - ARRAY['person_read_at', 'staff_read_at']
  )
  EXECUTE FUNCTION core_conversation_stale();

CREATE TABLE core_chat_opening (
  id text COLLATE "C" PRIMARY KEY,
  conversation_id text COLLATE "C" NOT NULL REFERENCES core_conversation (id) ON DELETE CASCADE,
  admin_id text COLLATE "C" NOT NULL,
  -- As both people read it, whatever the account is called later.
  admin_name text COLLATE "C" NOT NULL,
  reason text COLLATE "C" NOT NULL CHECK (length(reason) BETWEEN 10 AND 500),
  opened_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  ended_at timestamptz
);
CREATE INDEX core_chat_opening_conversation ON core_chat_opening (conversation_id, opened_at);
CREATE INDEX core_chat_opening_admin ON core_chat_opening (admin_id, opened_at);

CREATE TABLE core_chat_report (
  id text COLLATE "C" PRIMARY KEY,
  conversation_id text COLLATE "C" NOT NULL REFERENCES core_conversation (id) ON DELETE CASCADE,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  user_id text COLLATE "C" NOT NULL,
  reported_by text COLLATE "C" NOT NULL CHECK (reported_by IN ('person', 'staff')),
  note text COLLATE "C" CHECK (note IS NULL OR length(note) <= 1000),
  -- The words the reporter chose to send: [{ from, words, at, reported }].
  messages jsonb NOT NULL CHECK (jsonb_typeof(messages) = 'array'),
  created_at timestamptz NOT NULL,
  answered_at timestamptz,
  answered_by text COLLATE "C"
);
CREATE INDEX core_chat_report_open ON core_chat_report (created_at) WHERE answered_at IS NULL;
CREATE INDEX core_chat_report_person ON core_chat_report (person_id);
CREATE INDEX core_chat_report_conversation ON core_chat_report (conversation_id);
