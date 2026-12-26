-- Members' photos (stage 150, ADR 2100): the pictures and private files members add, and the
-- pictures staff add to what members read. A table of its own beside core_record_file, which is
-- staff's: a release that does not know these rows can serve none of them, so a rollback opens
-- nothing.
--
-- - `use` is chosen once, by the caller, and never changes: `shared` (whoever may read its record),
--   `private` (the person it belongs to and the staff a rule names) or `profile` (the person's
--   square picture, on no record).
-- - `person_id` is whose it is: always set but on a picture staff shared. `customer_id` or `user_id`
--   is the account that sent it, exactly one.
-- - A picture is kept as two JPEGs made again from its pixels (`key`, `small_key`); a PDF as one.
-- - It waits (`attached_at` null) until a record's file field takes it, and then stays with that
--   record; one file per record and field.
-- - `hidden_at`: someone in it asked for it to be taken down, so nobody is shown it. `asked_at` and
--   `asked_by` say when and which account last asked; `reviewed_at` when staff looked and put it
--   back (a later ask is listed again and hides nothing).
CREATE TABLE core_member_file (
  id text COLLATE "C" NOT NULL PRIMARY KEY,
  use text COLLATE "C" NOT NULL CHECK (use IN ('shared', 'private', 'profile')),
  person_id text COLLATE "C",
  customer_id text COLLATE "C",
  user_id text COLLATE "C",
  type text COLLATE "C" NOT NULL CHECK (type IN ('image/jpeg', 'application/pdf')),
  key text COLLATE "C" NOT NULL UNIQUE,
  bytes bigint NOT NULL CHECK (bytes > 0),
  width bigint,
  height bigint,
  small_key text COLLATE "C" UNIQUE,
  small_bytes bigint NOT NULL DEFAULT 0 CHECK (small_bytes >= 0),
  object_type text COLLATE "C",
  record_id text COLLATE "C",
  field text COLLATE "C",
  attached_at timestamptz,
  hidden_at timestamptz,
  asked_at timestamptz,
  asked_by text COLLATE "C",
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL,
  CONSTRAINT core_member_file_sender CHECK ((customer_id IS NULL) <> (user_id IS NULL)),
  CONSTRAINT core_member_file_person CHECK (person_id IS NOT NULL OR (use = 'shared' AND user_id IS NOT NULL)),
  CONSTRAINT core_member_file_sizes CHECK (
    CASE WHEN type = 'image/jpeg'
      THEN small_key IS NOT NULL AND width IS NOT NULL AND height IS NOT NULL
      ELSE use = 'private' AND small_key IS NULL END
  ),
  CONSTRAINT core_member_file_owner CHECK (
    (object_type IS NULL) = (record_id IS NULL)
    AND (record_id IS NULL) = (field IS NULL)
    AND CASE WHEN use = 'profile'
      THEN record_id IS NULL AND attached_at IS NOT NULL
      ELSE (record_id IS NULL) = (attached_at IS NULL) END
  ),
  CONSTRAINT core_member_file_hidden CHECK (hidden_at IS NULL OR use = 'shared')
);

CREATE UNIQUE INDEX core_member_file_record_uq ON core_member_file (object_type, record_id, field) WHERE record_id IS NOT NULL;
CREATE UNIQUE INDEX core_member_file_profile_uq ON core_member_file (person_id) WHERE use = 'profile';
CREATE INDEX core_member_file_person_idx ON core_member_file (person_id);
CREATE INDEX core_member_file_customer_idx ON core_member_file (customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX core_member_file_waiting_idx ON core_member_file (created_at) WHERE attached_at IS NULL;
CREATE INDEX core_member_file_asked_idx ON core_member_file (asked_at) WHERE asked_at IS NOT NULL;

-- How many files an account sent on its latest day (the business's own day): what the daily limit is
-- held against, so deleting a picture gives no more. A number only.
CREATE TABLE core_member_file_day (
  customer_id text COLLATE "C" NOT NULL PRIMARY KEY REFERENCES core_customer (id) ON DELETE CASCADE,
  day text COLLATE "C" NOT NULL,
  files bigint NOT NULL CHECK (files >= 0)
);

-- An account's turn at having a picture made, a customer's or a member of staff's: one at a time
-- (`making_at` set), and how many it asked for on its latest day, refused ones too. The account's id
-- and numbers only; the daily purge drops a row a day after its last try.
CREATE TABLE core_member_file_turn (
  account text COLLATE "C" NOT NULL PRIMARY KEY,
  day text COLLATE "C" NOT NULL,
  tries bigint NOT NULL CHECK (tries >= 0),
  tried_at timestamptz NOT NULL,
  making_at timestamptz
);
CREATE INDEX core_member_file_turn_tried_idx ON core_member_file_turn (tried_at);

-- A batch's guards, as core_record_file_guard: a row whose `ok` holds is dropped, one that does not
-- fails the batch and names its rule. It stores nothing.
CREATE TABLE core_member_file_guard (
  rule text COLLATE "C" NOT NULL,
  ok boolean NOT NULL
);

CREATE FUNCTION core_member_file_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.ok THEN
    RETURN NULL;
  ELSIF NEW.rule = 'cap' THEN
    RAISE EXCEPTION 'core_file_cap';
  ELSIF NEW.rule = 'day' THEN
    RAISE EXCEPTION 'core_member_file_day_full';
  ELSIF NEW.rule = 'person' THEN
    RAISE EXCEPTION 'core_member_file_person_full';
  ELSIF NEW.rule = 'attach' THEN
    RAISE EXCEPTION 'core_file_changed';
  ELSE
    RAISE EXCEPTION 'core_file_staged_full';
  END IF;
END
$$;
CREATE TRIGGER core_member_file_guard_check BEFORE INSERT ON core_member_file_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_member_file_guard_check();

-- Every deleted row queues both its stored sizes, whichever path deleted it.
CREATE FUNCTION core_member_file_ad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO core_blob_deletion (key, queued_at)
  SELECT k, now() FROM unnest(ARRAY[OLD.key, OLD.small_key]) AS k WHERE k IS NOT NULL
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_member_file_ad AFTER DELETE ON core_member_file
  FOR EACH ROW
  EXECUTE FUNCTION core_member_file_ad();

-- What a file is never changes, and one on a record stays on it: only a renamed object or field
-- (the reconciler's), a merged person and a take-down change a row.
CREATE FUNCTION core_member_file_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.id, NEW.use, NEW.customer_id, NEW.user_id, NEW.type, NEW.key, NEW.bytes, NEW.width,
      NEW.height, NEW.small_key, NEW.small_bytes, NEW.created_at)
    IS DISTINCT FROM (OLD.id, OLD.use, OLD.customer_id, OLD.user_id, OLD.type, OLD.key, OLD.bytes,
      OLD.width, OLD.height, OLD.small_key, OLD.small_bytes, OLD.created_at)
    OR (OLD.attached_at IS NOT NULL
      AND (NEW.record_id, NEW.attached_at) IS DISTINCT FROM (OLD.record_id, OLD.attached_at)) THEN
    RAISE EXCEPTION 'core_member_file_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_member_file_fixed BEFORE UPDATE ON core_member_file
  FOR EACH ROW
  EXECUTE FUNCTION core_member_file_fixed();
