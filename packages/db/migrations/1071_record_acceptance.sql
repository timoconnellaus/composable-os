-- Migration 1071: acceptance of a record (stage 39 step 4, ADR 0753). Nothing here touches
-- core_write_guard or any x_* table: the hold on what an acceptance covers is triggers the schema
-- reconciler builds on the declaring object's own tables (agreements/hold-sql.ts).
--
-- An acceptance of a record is one record that the record's customer accepted (or declined)
-- exactly what they were shown of one record (a variation's lines and total, a job's finished
-- work): the record it names, a fingerprint of what was shown (SHA-256 of its canonical JSON), the
-- snapshot itself, the version of the business's wording attached at the point, who, how, the
-- channel and the host's time. Or the office's record of the customer's word, marked as the
-- office's (channel `office`, no wording, never the customer's own).
--
-- Nobody changes what one says, for every statement shape (as migration 0851's acceptances): the
-- only updates are a merge moving its Person to the survivor and an erase clearing who it names
-- once that Person is gone. None is ever deleted (the purge of record acceptances is not built).
--
-- A hand-over is the one-time page on the business's phone (the desk origin's /accept, ADR 0649's
-- model): a person on the staff starts it for one record, the host answers a URL holding a token
-- (256 bits, kept only as its SHA-256), opened once within 15 minutes, exchanged for a cookie (kept
-- only as its HMAC) that reaches that one hand-over's calls until it ends.
--
-- None of these tables is a record: no rec_* view reads them, so query.sql, dashboards, exports,
-- search and the assistant's bulk reads never see them.

CREATE TABLE core_record_handover (
  id TEXT PRIMARY KEY,
  object TEXT NOT NULL,
  record_id TEXT NOT NULL,
  point TEXT NOT NULL,
  -- Who started it, on whose phone; and, for approving extra cost, that they confirmed the person
  -- in front of them is the record's customer.
  started_by TEXT NOT NULL,
  customer_present INTEGER NOT NULL DEFAULT 0 CHECK (customer_present IN (0, 1)),
  -- The record's customer and where the copy goes, pinned at the start. Cleared on erase.
  person_id TEXT,
  email TEXT CHECK (email IS NULL OR length(email) BETWEEN 3 AND 320),
  started_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  token_hash TEXT CHECK (token_hash IS NULL OR length(token_hash) = 64),
  opened_at TEXT,
  session_hash TEXT CHECK (session_hash IS NULL OR length(session_hash) = 64),
  ended_at TEXT,
  end_reason TEXT CHECK (end_reason IN ('accepted', 'declined', 'replaced', 'expired', 'erased')),
  CHECK ((ended_at IS NULL) = (end_reason IS NULL)),
  CHECK (session_hash IS NULL OR opened_at IS NOT NULL)
);
CREATE INDEX core_record_handover_token_idx
  ON core_record_handover (token_hash) WHERE token_hash IS NOT NULL;
CREATE INDEX core_record_handover_session_idx
  ON core_record_handover (session_hash) WHERE session_hash IS NOT NULL;
CREATE INDEX core_record_handover_record_idx
  ON core_record_handover (object, record_id, ended_at);
CREATE INDEX core_record_handover_person_idx
  ON core_record_handover (person_id) WHERE person_id IS NOT NULL;

-- New: never over an existing id, never already opened or ended.
CREATE TRIGGER core_record_handover_new
BEFORE INSERT ON core_record_handover
BEGIN
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM core_record_handover h WHERE h.id = NEW.id)
      OR NEW.opened_at IS NOT NULL OR NEW.session_hash IS NOT NULL OR NEW.ended_at IS NOT NULL
      OR NEW.token_hash IS NULL OR NEW.ends_at <= NEW.started_at
      THEN RAISE(ABORT, 'core_record_handover_fixed')
  END;
END;

-- What it is for, who started it and when it ends never change; it is opened once, ended once
-- and never reopened; the token goes when it is opened or ended; erase clears who it names.
CREATE TRIGGER core_record_handover_no_update
BEFORE UPDATE ON core_record_handover
BEGIN
  SELECT CASE
    WHEN NEW.id IS NOT OLD.id OR NEW.object IS NOT OLD.object
      OR NEW.record_id IS NOT OLD.record_id OR NEW.point IS NOT OLD.point
      OR NEW.started_by IS NOT OLD.started_by OR NEW.customer_present IS NOT OLD.customer_present
      OR NEW.started_at IS NOT OLD.started_at OR NEW.ends_at IS NOT OLD.ends_at
      THEN RAISE(ABORT, 'core_record_handover_fixed')
    WHEN OLD.opened_at IS NOT NULL AND NEW.opened_at IS NOT OLD.opened_at
      THEN RAISE(ABORT, 'core_record_handover_fixed')
    WHEN OLD.session_hash IS NOT NULL AND NEW.session_hash IS NOT OLD.session_hash
      AND NEW.session_hash IS NOT NULL
      THEN RAISE(ABORT, 'core_record_handover_fixed')
    WHEN OLD.ended_at IS NOT NULL AND (NEW.ended_at IS NOT OLD.ended_at
        OR NEW.end_reason IS NOT OLD.end_reason)
      THEN RAISE(ABORT, 'core_record_handover_fixed')
    WHEN NEW.token_hash IS NOT OLD.token_hash AND NEW.token_hash IS NOT NULL
      THEN RAISE(ABORT, 'core_record_handover_fixed')
    WHEN (NEW.person_id IS NOT OLD.person_id OR NEW.email IS NOT OLD.email)
      AND NOT (NEW.person_id IS NULL AND NEW.email IS NULL)
      AND NOT (NEW.email IS OLD.email AND NEW.person_id IS (
        SELECT p.merged_into_id FROM core_person p WHERE p.id = OLD.person_id))
      THEN RAISE(ABORT, 'core_record_handover_fixed')
  END;
END;

CREATE TRIGGER core_record_handover_no_delete
BEFORE DELETE ON core_record_handover
BEGIN
  SELECT RAISE(ABORT, 'core_record_handover_fixed');
END;

CREATE TABLE core_record_acceptance (
  id TEXT PRIMARY KEY,
  -- The record (its registry object and id) and the point it was asked at.
  object TEXT NOT NULL,
  record_id TEXT NOT NULL,
  point TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('accepted', 'declined')),
  -- What was shown: SHA-256 of the canonical JSON of the snapshot, and the snapshot.
  fingerprint TEXT NOT NULL CHECK (length(fingerprint) = 64),
  snapshot TEXT NOT NULL CHECK (json_valid(snapshot)),
  -- The business's wording attached at the point, as it was then. None only for the office's.
  document_id TEXT,
  version_id TEXT,
  -- Whose acceptance: the record's customer. Null once erased.
  person_id TEXT,
  -- self: the customer by their link or account; customer: the customer on the business's phone,
  -- confirmed by the person who handed it over; present: someone present for the customer on
  -- site (a sign-off); office: the office's record of the customer's word.
  by TEXT NOT NULL CHECK (by IN ('self', 'customer', 'present', 'office')),
  how TEXT NOT NULL CHECK (how IN ('typed', 'drawn', 'office')),
  channel TEXT NOT NULL CHECK (channel IN ('handover', 'link', 'account', 'office')),
  -- The name typed, and a drawn signature (ADR 0642's strokes).
  typed_name TEXT CHECK (typed_name IS NULL OR length(typed_name) BETWEEN 1 AND 200),
  signature TEXT CHECK (signature IS NULL OR json_valid(signature)),
  -- The customer's reason for declining, or the office's note of how the customer said so.
  note TEXT CHECK (note IS NULL OR length(note) <= 2000),
  -- On the business's phone: the hand-over and the person on the staff who started it.
  handover_id TEXT,
  started_by TEXT,
  -- The office's record: the person on the staff who recorded it.
  recorded_by TEXT,
  -- By the customer's account (step 6).
  account_id TEXT,
  -- Where the copy goes: the customer's address when it was made.
  email TEXT CHECK (email IS NULL OR length(email) BETWEEN 3 AND 320),
  accepted_at TEXT NOT NULL,
  erased_at TEXT,
  CHECK ((channel = 'office') = (by = 'office')),
  CHECK ((channel = 'office') = (how = 'office')),
  CHECK ((channel = 'office') = (version_id IS NULL)),
  CHECK ((version_id IS NULL) = (document_id IS NULL)),
  CHECK (channel != 'office' OR (recorded_by IS NOT NULL AND typed_name IS NULL)),
  CHECK (channel = 'office' OR decision = 'declined' OR typed_name IS NOT NULL
    OR erased_at IS NOT NULL),
  CHECK ((channel = 'handover') = (handover_id IS NOT NULL)),
  CHECK ((channel = 'handover') = (started_by IS NOT NULL)),
  CHECK (by != 'customer' OR channel = 'handover'),
  CHECK (by != 'present' OR channel = 'handover'),
  CHECK ((how = 'drawn') = (signature IS NOT NULL))
);
CREATE INDEX core_record_acceptance_record_idx
  ON core_record_acceptance (object, record_id, accepted_at);
CREATE INDEX core_record_acceptance_person_idx
  ON core_record_acceptance (person_id) WHERE person_id IS NOT NULL;

-- What may be inserted: never over an existing id, never erased; for any but the office's, of a
-- version of a live document attached at the point, the current one or a later one; on the
-- business's phone, through its open hand-over for this record, started by whom it names.
CREATE TRIGGER core_record_acceptance_new
BEFORE INSERT ON core_record_acceptance
BEGIN
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM core_record_acceptance a WHERE a.id = NEW.id)
      OR NEW.erased_at IS NOT NULL
      THEN RAISE(ABORT, 'core_record_acceptance_immutable')
    WHEN NEW.version_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM core_agreement_version v
      JOIN core_agreement_document d ON d.id = v.document_id
      JOIN core_agreement_point p ON p.document_id = d.id AND p.point = NEW.point
      WHERE v.id = NEW.version_id AND v.document_id = NEW.document_id
        AND d.state = 'live' AND d.current_version_id IS NOT NULL
        AND v.number >= (SELECT c.number FROM core_agreement_version c
          WHERE c.id = d.current_version_id)
    )
      THEN RAISE(ABORT, 'core_agreement_version_not_open')
    WHEN NEW.channel = 'handover' AND NOT EXISTS (
      SELECT 1 FROM core_record_handover h
      WHERE h.id = NEW.handover_id AND h.object = NEW.object AND h.record_id = NEW.record_id
        AND h.point = NEW.point AND h.started_by = NEW.started_by AND h.ended_at IS NULL
        AND h.opened_at IS NOT NULL
        AND (NEW.by != 'customer' OR h.customer_present = 1)
    )
      THEN RAISE(ABORT, 'core_record_handover_ended')
  END;
END;

-- Nothing one says ever changes. The only updates: a merge moving its Person to the survivor; an
-- erase, once that Person is gone, clearing the Person and the account and setting erased_at once.
CREATE TRIGGER core_record_acceptance_no_update
BEFORE UPDATE ON core_record_acceptance
BEGIN
  SELECT CASE
    WHEN NEW.id IS NOT OLD.id OR NEW.object IS NOT OLD.object
      OR NEW.record_id IS NOT OLD.record_id OR NEW.point IS NOT OLD.point
      OR NEW.decision IS NOT OLD.decision OR NEW.fingerprint IS NOT OLD.fingerprint
      OR NEW.snapshot IS NOT OLD.snapshot OR NEW.document_id IS NOT OLD.document_id
      OR NEW.version_id IS NOT OLD.version_id OR NEW.by IS NOT OLD.by
      OR NEW.how IS NOT OLD.how OR NEW.channel IS NOT OLD.channel
      OR NEW.typed_name IS NOT OLD.typed_name OR NEW.signature IS NOT OLD.signature
      OR NEW.note IS NOT OLD.note OR NEW.handover_id IS NOT OLD.handover_id
      OR NEW.started_by IS NOT OLD.started_by OR NEW.recorded_by IS NOT OLD.recorded_by
      OR NEW.email IS NOT OLD.email OR NEW.accepted_at IS NOT OLD.accepted_at
      THEN RAISE(ABORT, 'core_record_acceptance_immutable')
    WHEN NOT (NEW.erased_at IS OLD.erased_at
        OR (OLD.erased_at IS NULL AND NEW.erased_at IS NOT NULL AND OLD.person_id IS NOT NULL
          AND NEW.person_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = OLD.person_id)))
      THEN RAISE(ABORT, 'core_record_acceptance_immutable')
    WHEN NOT (NEW.person_id IS OLD.person_id
        OR (OLD.person_id IS NOT NULL AND NEW.person_id IS NULL AND NEW.erased_at IS NOT NULL)
        OR (OLD.person_id IS NOT NULL AND NEW.person_id IS NOT NULL AND NEW.person_id IS (
          SELECT p.merged_into_id FROM core_person p WHERE p.id = OLD.person_id)))
      THEN RAISE(ABORT, 'core_record_acceptance_immutable')
    WHEN NOT (NEW.account_id IS OLD.account_id
        OR (NEW.account_id IS NULL AND NEW.erased_at IS NOT NULL))
      THEN RAISE(ABORT, 'core_record_acceptance_immutable')
  END;
END;

CREATE TRIGGER core_record_acceptance_no_delete
BEFORE DELETE ON core_record_acceptance
BEGIN
  SELECT RAISE(ABORT, 'core_record_acceptance_immutable');
END;

-- The accepting batch's check that what was shown is what is stored (ADR 0753): the acceptance
-- is inserted only where every covered value is still the one read (INSERT … SELECT … WHERE), and
-- the guard row after it fails the whole batch when it was not, so nothing is written. The guard
-- row is deleted again in the same batch.
CREATE TABLE core_record_accept_guard (acceptance_id TEXT NOT NULL);
CREATE TRIGGER core_record_accept_guard_check
BEFORE INSERT ON core_record_accept_guard
WHEN NOT EXISTS (SELECT 1 FROM core_record_acceptance a WHERE a.id = NEW.acceptance_id)
BEGIN
  SELECT RAISE(ABORT, 'core_record_changed');
END;

-- The copy (ADR 0645's, for a record): one row per acceptance with an address, made by trigger in
-- the batch that records it, sent by the host's agreements mail with a PDF of the snapshot and the
-- wording. Where it goes is the acceptance's own address; what changes is only how sending went,
-- and the address to nothing once the acceptance is erased.
CREATE TABLE core_record_copy (
  acceptance_id TEXT PRIMARY KEY,
  to_address TEXT CHECK (to_address IS NULL OR length(to_address) BETWEEN 3 AND 320),
  state TEXT NOT NULL CHECK (state IN ('queued', 'sending', 'sent', 'waiting', 'failed', 'cancelled')),
  send_key TEXT NOT NULL CHECK (send_key LIKE 'agreement-copy:%'),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  queued_at TEXT NOT NULL,
  next_at TEXT,
  claimed_at TEXT,
  sent_at TEXT,
  pending_action_id TEXT,
  error TEXT CHECK (error IS NULL OR length(error) <= 500),
  CHECK (state NOT IN ('queued', 'sending', 'waiting') OR next_at IS NOT NULL),
  CHECK (to_address IS NOT NULL OR state IN ('cancelled', 'sent', 'failed'))
);
CREATE INDEX core_record_copy_due_idx ON core_record_copy (state, next_at);

CREATE TRIGGER core_record_copy_new
BEFORE INSERT ON core_record_copy
BEGIN
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM core_record_copy c WHERE c.acceptance_id = NEW.acceptance_id)
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN NEW.state != 'queued' OR NEW.attempts != 0 OR NEW.sent_at IS NOT NULL
      OR NEW.next_at IS NULL OR NEW.to_address IS NULL
      OR NEW.send_key != 'agreement-copy:' || NEW.acceptance_id
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN NOT EXISTS (
      SELECT 1 FROM core_record_acceptance a
      WHERE a.id = NEW.acceptance_id AND a.erased_at IS NULL AND a.email IS NOT NULL
        AND lower(a.email) = lower(NEW.to_address)
    )
      THEN RAISE(ABORT, 'core_agreement_copy_address')
  END;
END;

CREATE TRIGGER core_record_copy_no_update
BEFORE UPDATE ON core_record_copy
BEGIN
  SELECT CASE
    WHEN NEW.acceptance_id IS NOT OLD.acceptance_id OR NEW.queued_at IS NOT OLD.queued_at
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN NEW.to_address IS NOT OLD.to_address AND NOT (NEW.to_address IS NULL
        AND EXISTS (SELECT 1 FROM core_record_acceptance a
          WHERE a.id = OLD.acceptance_id AND a.erased_at IS NOT NULL))
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN OLD.state = 'sent' AND NEW.state != 'sent'
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
  END;
END;

CREATE TRIGGER core_record_copy_no_delete
BEFORE DELETE ON core_record_copy
BEGIN
  SELECT RAISE(ABORT, 'core_agreement_copy_fixed');
END;

-- Every acceptance with an address queues its copy in the batch that records it, whichever path.
CREATE TRIGGER core_record_copy_on_accept
AFTER INSERT ON core_record_acceptance
WHEN NEW.email IS NOT NULL
BEGIN
  INSERT INTO core_record_copy (acceptance_id, to_address, state, send_key, attempts, queued_at,
    next_at)
  VALUES (NEW.id, NEW.email, 'queued', 'agreement-copy:' || NEW.id, 0, NEW.accepted_at,
    NEW.accepted_at);
END;

-- Erase: a copy not yet gone is never sent, and no copy keeps the address.
CREATE TRIGGER core_record_copy_on_erase
AFTER UPDATE OF erased_at ON core_record_acceptance
WHEN OLD.erased_at IS NULL AND NEW.erased_at IS NOT NULL
BEGIN
  UPDATE core_record_copy
  SET to_address = NULL, next_at = NULL, error = NULL, pending_action_id = NULL,
    state = CASE WHEN state IN ('sent', 'failed') THEN state ELSE 'cancelled' END
  WHERE acceptance_id = NEW.id;
END;

-- Guarded: migrations land out of order (docs/parallel-work.md).
UPDATE core_meta SET value = '1071'
  WHERE key = 'schema_version' AND CAST(value AS INTEGER) < 1071;
