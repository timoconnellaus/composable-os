-- Migration 1032: sending a quote and accepting it by its link (stage 35 step 6, ADR 0736).
--
-- Sending a quote (quote.send) gives it its number, fixes its bill-to as printed and makes the
-- token its emailed link carries. Only the token's SHA-256 is kept (`token_hash`): it is set once,
-- in the batch that moves the draft to `sent`, and never changed afterwards. The token itself is
-- never stored.
--
-- Accepting a quote is an agreement acceptance (stage 44): the business's quote terms are a
-- document attached at the platform's `quote` point, and the quote itself (its number, lines,
-- totals by rate, total and valid-until) is the acceptance's `context`, covered by `shown_hash`
-- (the SHA-256 of the version's hash and the context, worked out by the host in the accepting
-- batch). Whoever holds the link accepts as the quote's customer: `by` `self`, for the quote's
-- Person, with no account, on the new channel `link` (stage 39 step 4's value; whichever of the
-- two steps builds first adds it, here).
--
-- SQLite cannot change a CHECK, so core_agreement_acceptance is made again with its rows. Nothing
-- references it by a foreign key; its own triggers go with it and are made again below as
-- migrations 0851, 0854, 0855 and 0858 left them, the insert trigger amended for `context` and
-- `link`. Triggers on other tables that read it by name (the signature's, the answers', the
-- copy's, a guest's settlement) are dropped first and made again unchanged after the rename. A
-- later remake carries `link` forward and sorts after 1032.

-- --- The quote's token --------------------------------------------------------------------------

ALTER TABLE core_quote ADD COLUMN token_hash TEXT
  CHECK (token_hash IS NULL OR (length(token_hash) = 64 AND token_hash NOT GLOB '*[^0-9a-f]*'));

-- A new quote is a draft with no token.
CREATE TRIGGER core_quote_token_new
BEFORE INSERT ON core_quote
WHEN NEW.token_hash IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'core_document_new');
END;

-- The token's hash is given once, by the send that moves the draft to `sent`, and then never
-- changes (step 11's erase, when built, amends this to clear it).
CREATE TRIGGER core_quote_token_fixed
BEFORE UPDATE OF token_hash ON core_quote
WHEN NEW.token_hash IS NOT OLD.token_hash
  AND NOT (OLD.token_hash IS NULL AND NEW.token_hash IS NOT NULL
    AND OLD.state = 'draft' AND NEW.state = 'sent')
BEGIN
  SELECT RAISE(ABORT, 'core_document_immutable');
END;

-- The expiry sweep (quote.expireDue) reads the sent quotes whose valid-until has passed.
CREATE INDEX core_quote_expiry_idx ON core_quote (valid_until) WHERE state = 'sent';

-- --- Acceptances: the `link` channel and a quote's context ----------------------------------------

DROP TRIGGER core_agreement_acceptance_new;
DROP TRIGGER core_agreement_acceptance_no_update;
DROP TRIGGER core_agreement_acceptance_no_delete;
DROP TRIGGER core_agreement_copy_on_accept;
DROP TRIGGER core_agreement_copy_on_settle;
DROP TRIGGER core_agreement_copy_on_erase;
DROP TRIGGER core_agreement_acceptance_desk;
-- Triggers on other tables that read core_agreement_acceptance by name: made again below,
-- unchanged, once the new table has its name (a rename refuses while one names a missing table).
DROP TRIGGER core_agreement_answer_new;
DROP TRIGGER core_agreement_answer_no_delete;
DROP TRIGGER core_agreement_answer_no_update;
DROP TRIGGER core_agreement_copy_link_delete;
DROP TRIGGER core_agreement_copy_link_end;
DROP TRIGGER core_agreement_copy_new;
DROP TRIGGER core_agreement_copy_no_delete;
DROP TRIGGER core_agreement_copy_no_update;
DROP TRIGGER core_agreement_copy_person_trash;
DROP TRIGGER core_agreement_copy_reopen;
DROP TRIGGER core_agreement_guest_settle_order;
DROP TRIGGER core_agreement_guest_settle_subscription;
DROP TRIGGER core_agreement_guest_unpaid;
DROP TRIGGER core_agreement_hold_new;
DROP TRIGGER core_agreement_signature_new;
DROP TRIGGER core_agreement_signature_no_delete;
DROP TRIGGER core_agreement_signature_no_update;

CREATE TABLE core_agreement_acceptance_new (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  version_id TEXT NOT NULL,
  shown_hash TEXT NOT NULL CHECK (length(shown_hash) = 64),
  context TEXT,
  person_id TEXT,
  by TEXT NOT NULL CHECK (by IN ('self', 'guardian', 'guest', 'paper')),
  agent_person_id TEXT,
  account_id TEXT,
  order_id TEXT,
  subscription_checkout TEXT,
  email TEXT,
  how TEXT NOT NULL CHECK (how IN ('typed', 'drawn', 'paper')),
  typed_name TEXT CHECK (typed_name IS NULL OR length(typed_name) BETWEEN 1 AND 200),
  channel TEXT NOT NULL CHECK (channel IN ('web', 'app', 'paper', 'desk', 'link')),
  desk_session_id TEXT,
  accepted_at TEXT NOT NULL,
  signed_on TEXT,
  recorded_by TEXT,
  signed_by TEXT,
  note TEXT,
  erased_at TEXT,
  CHECK ((by = 'paper') = (how = 'paper')),
  CHECK ((by = 'paper') = (channel = 'paper')),
  CHECK (by != 'paper' OR (signed_on IS NOT NULL AND recorded_by IS NOT NULL)),
  CHECK (by = 'paper' OR (signed_on IS NULL AND recorded_by IS NULL AND signed_by IS NULL)),
  CHECK (by = 'guardian' OR agent_person_id IS NULL),
  CHECK (by != 'guest' OR order_id IS NOT NULL OR subscription_checkout IS NOT NULL),
  -- By the link: the quote's customer themselves, with no account.
  CHECK (channel != 'link' OR (by = 'self' AND account_id IS NULL))
);
INSERT INTO core_agreement_acceptance_new (
  id, document_id, version_id, shown_hash, context, person_id, by, agent_person_id, account_id,
  order_id, subscription_checkout, email, how, typed_name, channel, desk_session_id, accepted_at,
  signed_on, recorded_by, signed_by, note, erased_at
)
SELECT
  id, document_id, version_id, shown_hash, context, person_id, by, agent_person_id, account_id,
  order_id, subscription_checkout, email, how, typed_name, channel, desk_session_id, accepted_at,
  signed_on, recorded_by, signed_by, note, erased_at
FROM core_agreement_acceptance;
DROP TABLE core_agreement_acceptance;
ALTER TABLE core_agreement_acceptance_new RENAME TO core_agreement_acceptance;

CREATE INDEX core_agreement_acceptance_person_idx
  ON core_agreement_acceptance (person_id, document_id, accepted_at);
CREATE INDEX core_agreement_acceptance_document_idx
  ON core_agreement_acceptance (document_id, accepted_at);
CREATE INDEX core_agreement_acceptance_agent_idx
  ON core_agreement_acceptance (agent_person_id) WHERE agent_person_id IS NOT NULL;
CREATE INDEX core_agreement_acceptance_erased_idx
  ON core_agreement_acceptance (erased_at) WHERE erased_at IS NOT NULL;

-- Migration 0851's insert rules, with `context`: none, except on an acceptance of a document
-- attached at the `quote` point, where it is the quote as shown (JSON), and `shown_hash` is the
-- host's hash of the version's hash and that context (the host works it out; SQL cannot).
CREATE TRIGGER core_agreement_acceptance_new
BEFORE INSERT ON core_agreement_acceptance
BEGIN
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM core_agreement_acceptance a WHERE a.id = NEW.id)
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
    WHEN NEW.erased_at IS NOT NULL OR NEW.typed_name IS NULL
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
    WHEN NEW.context IS NOT NULL AND (NOT json_valid(NEW.context) OR NOT EXISTS (
        SELECT 1 FROM core_agreement_point p
        WHERE p.document_id = NEW.document_id AND p.point = 'quote'))
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
    WHEN (NEW.person_id IS NULL) != (NEW.by = 'guest')
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
    WHEN NEW.by = 'guest' AND NOT EXISTS (SELECT 1 FROM core_order o WHERE o.id = NEW.order_id)
      AND NOT EXISTS (SELECT 1 FROM core_subscription_checkout c
        WHERE c.id = NEW.subscription_checkout)
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
    WHEN NOT EXISTS (
      SELECT 1 FROM core_agreement_version v
      JOIN core_agreement_document d ON d.id = v.document_id
      WHERE v.id = NEW.version_id AND v.document_id = NEW.document_id
        AND (NEW.context IS NOT NULL OR v.hash = NEW.shown_hash)
        AND d.state = 'live' AND d.current_version_id IS NOT NULL
        AND v.number >= (SELECT c.number FROM core_agreement_version c
          WHERE c.id = d.current_version_id)
    )
      THEN RAISE(ABORT, 'core_agreement_version_not_open')
    WHEN NEW.by IN ('self', 'guardian') AND (
      EXISTS (SELECT 1 FROM core_agreement_minor m
        WHERE m.person_id = CASE NEW.by WHEN 'self' THEN NEW.person_id ELSE NEW.agent_person_id END)
      OR EXISTS (
        SELECT 1 FROM core_person_link l
        JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
        JOIN core_person p ON p.id = l.dependant_id AND p.deleted_at IS NULL
        WHERE l.dependant_id = CASE NEW.by WHEN 'self' THEN NEW.person_id
            ELSE NEW.agent_person_id END
          AND l.kind = 'guardian' AND l.ended_at IS NULL
      )
    )
      THEN RAISE(ABORT, 'core_agreement_minor_self')
    WHEN NEW.by = 'guardian' AND NOT EXISTS (
      SELECT 1 FROM core_person_link l
      JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
      JOIN core_person p ON p.id = l.dependant_id AND p.deleted_at IS NULL
      WHERE l.guardian_id = NEW.agent_person_id AND l.dependant_id = NEW.person_id
        AND l.kind = 'guardian' AND l.ended_at IS NULL
    )
      THEN RAISE(ABORT, 'core_person_link_not_live')
  END;
END;

-- Its other triggers, as migrations 0854, 0855 and 0858 left them.
CREATE TRIGGER core_agreement_acceptance_no_update
BEFORE UPDATE ON core_agreement_acceptance
BEGIN
  SELECT CASE
    WHEN NEW.id IS NOT OLD.id OR NEW.document_id IS NOT OLD.document_id
      OR NEW.version_id IS NOT OLD.version_id OR NEW.shown_hash IS NOT OLD.shown_hash
      OR NEW.context IS NOT OLD.context OR NEW.by IS NOT OLD.by
      OR NEW.order_id IS NOT OLD.order_id
      OR NEW.subscription_checkout IS NOT OLD.subscription_checkout
      OR NEW.how IS NOT OLD.how OR NEW.email IS NOT OLD.email
      OR NEW.channel IS NOT OLD.channel OR NEW.desk_session_id IS NOT OLD.desk_session_id
      OR NEW.accepted_at IS NOT OLD.accepted_at OR NEW.signed_on IS NOT OLD.signed_on
      OR NEW.recorded_by IS NOT OLD.recorded_by
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
    -- erased_at: set once, and only as part of one of the three erasures.
    WHEN NOT (NEW.erased_at IS OLD.erased_at
        OR (OLD.erased_at IS NULL AND NEW.erased_at IS NOT NULL AND (
          (OLD.person_id IS NOT NULL AND NEW.person_id IS NULL
            AND NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = OLD.person_id))
          OR (OLD.by = 'guardian' AND OLD.agent_person_id IS NOT NULL
            AND NEW.agent_person_id IS NULL
            AND NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = OLD.agent_person_id))
          OR (OLD.by = 'guest' AND OLD.person_id IS NULL AND NEW.person_id IS NULL
            AND EXISTS (SELECT 1 FROM core_order o WHERE o.id = OLD.order_id
              AND o.person_id IS NULL AND o.email IS NULL AND o.paid > 0)))))
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
    WHEN NOT (NEW.person_id IS OLD.person_id
        OR (OLD.person_id IS NULL AND NEW.person_id IS NOT NULL AND OLD.by = 'guest'
          AND OLD.erased_at IS NULL AND NEW.erased_at IS NULL AND (
            NEW.person_id IS (SELECT o.person_id FROM core_order o WHERE o.id = OLD.order_id)
            OR EXISTS (SELECT 1 FROM core_subscription_checkout c
              WHERE c.id = OLD.subscription_checkout
                AND NEW.person_id IN (c.payer_person_id, c.holder_person_id))))
        OR (OLD.person_id IS NOT NULL AND NEW.person_id IS NULL AND NEW.erased_at IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = OLD.person_id))
        OR (OLD.person_id IS NOT NULL AND NEW.person_id IS NOT NULL AND NEW.person_id IS (
          SELECT p.merged_into_id FROM core_person p WHERE p.id = OLD.person_id)))
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
    WHEN NOT (NEW.agent_person_id IS OLD.agent_person_id
        OR (OLD.agent_person_id IS NOT NULL AND NEW.agent_person_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = OLD.agent_person_id))
        OR (OLD.agent_person_id IS NOT NULL AND NEW.agent_person_id IS NOT NULL
          AND NEW.agent_person_id IS (
            SELECT p.merged_into_id FROM core_person p WHERE p.id = OLD.agent_person_id)))
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
    WHEN NOT (NEW.account_id IS OLD.account_id
        OR (NEW.account_id IS NULL AND NEW.erased_at IS NOT NULL))
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
    WHEN NOT (NEW.typed_name IS OLD.typed_name
        OR (NEW.typed_name IS NULL AND OLD.by = 'guardian' AND NEW.agent_person_id IS NULL
          AND NEW.erased_at IS NOT NULL))
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
    -- A paper form's free text (who signed it, the note staff typed) may name a guardian: erase
    -- of a guardian clears both on their dependants' paper forms (coordinator decision of
    -- 2026-11-23, owner to confirm). Only ever to nothing, both together, and only on paper.
    WHEN (NEW.signed_by IS NOT OLD.signed_by OR NEW.note IS NOT OLD.note) AND NOT (
        OLD.by = 'paper' AND NEW.signed_by IS NULL AND NEW.note IS NULL)
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
  END;
END;

CREATE TRIGGER core_agreement_acceptance_no_delete
BEFORE DELETE ON core_agreement_acceptance
WHEN NOT (
  (OLD.by = 'guest' AND OLD.person_id IS NULL AND OLD.erased_at IS NULL)
  OR (OLD.erased_at IS NOT NULL
    AND coalesce(OLD.erased_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || coalesce((
      SELECT CASE WHEN json_type(s.value, '$.years') = 'integer'
          AND json_extract(s.value, '$.years') BETWEEN 1 AND 50
        THEN json_extract(s.value, '$.years') ELSE 1000 END
      FROM core_settings s WHERE s.key = 'agreement_retention'), 7) || ' years'), 0)
    AND NOT EXISTS (SELECT 1 FROM core_agreement_hold h WHERE h.acceptance_id = OLD.id)
    AND NOT EXISTS (SELECT 1 FROM core_agreement_signature s WHERE s.acceptance_id = OLD.id)
    AND NOT EXISTS (SELECT 1 FROM core_agreement_answer n WHERE n.acceptance_id = OLD.id)
    AND NOT EXISTS (SELECT 1 FROM core_agreement_copy c WHERE c.acceptance_id = OLD.id))
)
BEGIN
  SELECT RAISE(ABORT, 'core_agreement_acceptance_immutable');
END;

CREATE TRIGGER core_agreement_copy_on_accept
AFTER INSERT ON core_agreement_acceptance
WHEN NEW.by IN ('self', 'guardian') AND NEW.email IS NOT NULL AND NEW.person_id IS NOT NULL
BEGIN
  INSERT INTO core_agreement_copy (acceptance_id, to_address, state, send_key, attempts, queued_at,
    next_at)
  VALUES (NEW.id, NEW.email, 'queued', 'agreement-copy:' || NEW.id, 0, NEW.accepted_at,
    NEW.accepted_at);
END;

CREATE TRIGGER core_agreement_copy_on_settle
AFTER UPDATE OF person_id ON core_agreement_acceptance
WHEN OLD.person_id IS NULL AND NEW.person_id IS NOT NULL AND NEW.by = 'guest'
  AND NEW.email IS NOT NULL AND NEW.erased_at IS NULL
BEGIN
  INSERT INTO core_agreement_copy (acceptance_id, to_address, state, send_key, attempts, queued_at,
    next_at)
  SELECT NEW.id, NEW.email, 'queued', 'agreement-copy:' || NEW.id, 0,
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE NOT EXISTS (SELECT 1 FROM core_agreement_copy c WHERE c.acceptance_id = NEW.id);
END;

CREATE TRIGGER core_agreement_copy_on_erase
AFTER UPDATE OF erased_at ON core_agreement_acceptance
WHEN OLD.erased_at IS NULL AND NEW.erased_at IS NOT NULL
BEGIN
  UPDATE core_agreement_copy
  SET to_address = NULL, next_at = NULL, error = NULL, pending_action_id = NULL,
    state = CASE WHEN state IN ('sent', 'failed') THEN state ELSE 'cancelled' END,
    scrub_due_at = CASE WHEN attempts > 0 THEN NEW.erased_at ELSE scrub_due_at END,
    scrub_owed_since = CASE WHEN attempts > 0 THEN coalesce(scrub_owed_since, NEW.erased_at)
      ELSE scrub_owed_since END
  WHERE acceptance_id = NEW.id;
END;

CREATE TRIGGER core_agreement_acceptance_desk
BEFORE INSERT ON core_agreement_acceptance
BEGIN
  SELECT CASE
    WHEN NEW.channel != 'desk' AND NEW.desk_session_id IS NOT NULL
      THEN RAISE(ABORT, 'core_agreement_acceptance_desk')
    WHEN NEW.channel = 'desk' AND NOT EXISTS (
      SELECT 1 FROM core_agreement_desk_session s
      WHERE s.id = NEW.desk_session_id AND s.claimed_at IS NOT NULL AND s.ended_at IS NULL
        AND s.person_id IS NOT NULL AND NEW.account_id IS NULL
        AND ((NEW.by = 'self' AND NEW.person_id = s.person_id)
          OR (NEW.by = 'guardian' AND NEW.agent_person_id = s.person_id
            AND EXISTS (SELECT 1 FROM json_each(s.dependant_ids) d WHERE d.value = NEW.person_id)))
    )
      THEN RAISE(ABORT, 'core_agreement_acceptance_desk')
  END;
END;

-- The other tables' triggers that read it, as they were.
CREATE TRIGGER core_agreement_answer_new
BEFORE INSERT ON core_agreement_answer
BEGIN
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM core_agreement_answer s WHERE s.acceptance_id = NEW.acceptance_id)
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
    WHEN NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a
        JOIN core_agreement_document d ON d.id = a.document_id
        WHERE a.id = NEW.acceptance_id AND d.kind = 'health' AND a.erased_at IS NULL)
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
  END;
END;

CREATE TRIGGER core_agreement_answer_no_delete
BEFORE DELETE ON core_agreement_answer
WHEN EXISTS (SELECT 1 FROM core_agreement_acceptance a WHERE a.id = OLD.acceptance_id
  AND NOT (a.erased_at IS NOT NULL AND a.person_id IS NULL)
  AND NOT (a.by = 'guest' AND a.person_id IS NULL AND a.erased_at IS NULL)
  AND NOT (a.erased_at IS NOT NULL
    AND coalesce(a.erased_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || coalesce((
      SELECT CASE WHEN json_type(s.value, '$.years') = 'integer'
          AND json_extract(s.value, '$.years') BETWEEN 1 AND 50
        THEN json_extract(s.value, '$.years') ELSE 1000 END
      FROM core_settings s WHERE s.key = 'agreement_retention'), 7) || ' years'), 0)
    AND NOT EXISTS (SELECT 1 FROM core_agreement_hold h WHERE h.acceptance_id = a.id)))
BEGIN
  SELECT RAISE(ABORT, 'core_agreement_acceptance_immutable');
END;

CREATE TRIGGER core_agreement_answer_no_update
BEFORE UPDATE ON core_agreement_answer
BEGIN
  SELECT RAISE(ABORT, 'core_agreement_acceptance_immutable');
END;

CREATE TRIGGER core_agreement_copy_link_delete
AFTER DELETE ON core_person_link
BEGIN
  UPDATE core_pending_action SET
    input = '"[erased]"', reason = '[erased]', preview = '[]',
    simulated = '{"output":null,"records":[]}',
    status_reason = CASE WHEN status = 'pending'
      THEN 'Rejected: the parent or guardian it was for is no longer linked to the child'
      ELSE status_reason END,
    decided_at = CASE WHEN status = 'pending' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      ELSE decided_at END,
    status = CASE WHEN status = 'pending' THEN 'rejected' ELSE status END
  WHERE id IN (SELECT c.pending_action_id FROM core_agreement_copy c
    JOIN core_agreement_acceptance a ON a.id = c.acceptance_id
    WHERE c.guardian_id IS NOT NULL AND c.pending_action_id IS NOT NULL
      AND c.state IN ('queued', 'sending', 'waiting')
      AND NOT EXISTS (SELECT 1 FROM core_person_link l
        JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
        JOIN core_person d ON d.id = l.dependant_id AND d.deleted_at IS NULL
        WHERE l.guardian_id = c.guardian_id AND l.dependant_id = a.person_id
          AND l.kind = 'guardian' AND l.ended_at IS NULL));
  UPDATE core_agreement_copy SET
    scrub_due_at = CASE WHEN attempts > 0 THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      ELSE scrub_due_at END,
    scrub_owed_since = CASE WHEN attempts > 0
      THEN coalesce(scrub_owed_since, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      ELSE scrub_owed_since END,
    to_address = NULL, next_at = NULL, error = NULL, pending_action_id = NULL,
    state = 'cancelled', guardian_ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE guardian_id IS NOT NULL AND state IN ('queued', 'sending', 'waiting')
    AND NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a
      JOIN core_person_link l ON l.dependant_id = a.person_id
        AND l.guardian_id = core_agreement_copy.guardian_id
        AND l.kind = 'guardian' AND l.ended_at IS NULL
      JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
      JOIN core_person d ON d.id = l.dependant_id AND d.deleted_at IS NULL
      WHERE a.id = core_agreement_copy.acceptance_id);
END;

CREATE TRIGGER core_agreement_copy_link_end
AFTER UPDATE OF ended_at ON core_person_link
WHEN OLD.ended_at IS NULL AND NEW.ended_at IS NOT NULL
BEGIN
  UPDATE core_pending_action SET
    input = '"[erased]"', reason = '[erased]', preview = '[]',
    simulated = '{"output":null,"records":[]}',
    status_reason = CASE WHEN status = 'pending'
      THEN 'Rejected: the parent or guardian it was for is no longer linked to the child'
      ELSE status_reason END,
    decided_at = CASE WHEN status = 'pending' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      ELSE decided_at END,
    status = CASE WHEN status = 'pending' THEN 'rejected' ELSE status END
  WHERE id IN (SELECT c.pending_action_id FROM core_agreement_copy c
    JOIN core_agreement_acceptance a ON a.id = c.acceptance_id
    WHERE c.guardian_id IS NOT NULL AND c.pending_action_id IS NOT NULL
      AND c.state IN ('queued', 'sending', 'waiting')
      AND NOT EXISTS (SELECT 1 FROM core_person_link l
        JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
        JOIN core_person d ON d.id = l.dependant_id AND d.deleted_at IS NULL
        WHERE l.guardian_id = c.guardian_id AND l.dependant_id = a.person_id
          AND l.kind = 'guardian' AND l.ended_at IS NULL));
  UPDATE core_agreement_copy SET
    scrub_due_at = CASE WHEN attempts > 0 THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      ELSE scrub_due_at END,
    scrub_owed_since = CASE WHEN attempts > 0
      THEN coalesce(scrub_owed_since, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      ELSE scrub_owed_since END,
    to_address = NULL, next_at = NULL, error = NULL, pending_action_id = NULL,
    state = 'cancelled', guardian_ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE guardian_id IS NOT NULL AND state IN ('queued', 'sending', 'waiting')
    AND NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a
      JOIN core_person_link l ON l.dependant_id = a.person_id
        AND l.guardian_id = core_agreement_copy.guardian_id
        AND l.kind = 'guardian' AND l.ended_at IS NULL
      JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
      JOIN core_person d ON d.id = l.dependant_id AND d.deleted_at IS NULL
      WHERE a.id = core_agreement_copy.acceptance_id);
END;

CREATE TRIGGER core_agreement_copy_new
BEFORE INSERT ON core_agreement_copy
BEGIN
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM core_agreement_copy c WHERE c.acceptance_id = NEW.acceptance_id)
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN NEW.state != 'queued' OR NEW.attempts != 0 OR NEW.sent_at IS NOT NULL
      OR NEW.next_at IS NULL OR NEW.to_address IS NULL
      OR NEW.send_key != 'agreement-copy:' || NEW.acceptance_id
      OR NEW.guardian_erased_at IS NOT NULL OR NEW.guardian_ended_at IS NOT NULL
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    -- Migration 0854's rule: the acceptance's own address, or for paper the Person's, and for
    -- paper never a minor's (marked, or with a live guardian link: as the host reads a minor).
    WHEN NEW.guardian_id IS NULL AND NOT EXISTS (
      SELECT 1 FROM core_agreement_acceptance a
      WHERE a.id = NEW.acceptance_id AND a.erased_at IS NULL AND a.person_id IS NOT NULL
        AND (
          (a.by != 'paper' AND a.email IS NOT NULL AND lower(a.email) = lower(NEW.to_address))
          OR (a.by = 'paper'
            AND NOT EXISTS (SELECT 1 FROM core_agreement_minor m WHERE m.person_id = a.person_id)
            AND NOT EXISTS (SELECT 1 FROM core_person_link l
              JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
              JOIN core_person d ON d.id = l.dependant_id AND d.deleted_at IS NULL
              WHERE l.dependant_id = a.person_id AND l.kind = 'guardian' AND l.ended_at IS NULL)
            AND (
              EXISTS (SELECT 1 FROM core_customer c WHERE c.person_id = a.person_id
                AND c.status = 'active' AND c.link_state = 'linked'
                AND lower(c.email) = lower(NEW.to_address))
              OR EXISTS (SELECT 1 FROM core_person_emails e WHERE e.person_id = a.person_id
                AND lower(e.email) = lower(NEW.to_address))))
        )
    )
      THEN RAISE(ABORT, 'core_agreement_copy_address')
    -- A child's paper form: to a live guardian of the Person it is for (the link not ended, both
    -- out of the Trash, as the seam reads it), at that guardian's own linked sign-in address or
    -- one of their addresses.
    WHEN NEW.guardian_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM core_agreement_acceptance a
      JOIN core_person d ON d.id = a.person_id AND d.deleted_at IS NULL
      JOIN core_person_link l ON l.dependant_id = a.person_id AND l.guardian_id = NEW.guardian_id
        AND l.kind = 'guardian' AND l.ended_at IS NULL
      JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
      WHERE a.id = NEW.acceptance_id AND a.erased_at IS NULL AND a.by = 'paper'
        AND (
          EXISTS (SELECT 1 FROM core_customer c WHERE c.person_id = g.id
            AND c.status = 'active' AND c.link_state = 'linked'
            AND lower(c.email) = lower(NEW.to_address))
          OR EXISTS (SELECT 1 FROM core_person_emails e WHERE e.person_id = g.id
            AND lower(e.email) = lower(NEW.to_address)))
    )
      THEN RAISE(ABORT, 'core_agreement_copy_address')
  END;
END;

CREATE TRIGGER core_agreement_copy_no_delete
BEFORE DELETE ON core_agreement_copy
WHEN (OLD.scrub_due_at IS NOT NULL AND NOT (OLD.scrub_error IS 'unreachable' AND coalesce(
    OLD.scrub_gone_since < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days'), 0)))
  OR NOT EXISTS (
  SELECT 1 FROM core_agreement_acceptance a WHERE a.id = OLD.acceptance_id
    AND a.erased_at IS NOT NULL
    AND coalesce(a.erased_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || coalesce((
      SELECT CASE WHEN json_type(s.value, '$.years') = 'integer'
          AND json_extract(s.value, '$.years') BETWEEN 1 AND 50
        THEN json_extract(s.value, '$.years') ELSE 1000 END
      FROM core_settings s WHERE s.key = 'agreement_retention'), 7) || ' years'), 0)
    AND NOT EXISTS (SELECT 1 FROM core_agreement_hold h WHERE h.acceptance_id = a.id))
BEGIN
  SELECT RAISE(ABORT, 'core_agreement_copy_fixed');
END;

CREATE TRIGGER core_agreement_copy_no_update
BEFORE UPDATE ON core_agreement_copy
WHEN NOT (OLD.state = 'cancelled' AND NEW.state != 'cancelled')
BEGIN
  SELECT CASE
    WHEN NEW.acceptance_id IS NOT OLD.acceptance_id
      OR NEW.queued_at IS NOT OLD.queued_at OR NEW.requested_by IS NOT OLD.requested_by
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN NEW.guardian_id IS NOT OLD.guardian_id AND NOT (
        (OLD.guardian_id IS NOT NULL AND NEW.guardian_id IS NOT NULL
          AND NEW.guardian_id IS (
            SELECT p.merged_into_id FROM core_person p WHERE p.id = OLD.guardian_id))
        OR (OLD.guardian_id IS NOT NULL AND NEW.guardian_id IS NULL
          AND NEW.guardian_erased_at IS NOT NULL AND NEW.to_address IS NULL
          AND NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = OLD.guardian_id)))
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN NEW.guardian_erased_at IS NOT OLD.guardian_erased_at AND NOT (
        OLD.guardian_erased_at IS NULL AND OLD.guardian_id IS NOT NULL AND NEW.guardian_id IS NULL)
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    -- Set once, on a copy not yet gone, cancelled with its address cleared, only when the
    -- guardian's link to the child is no longer live.
    WHEN NEW.guardian_ended_at IS NOT OLD.guardian_ended_at AND NOT (
        OLD.guardian_ended_at IS NULL AND OLD.guardian_id IS NOT NULL
        AND OLD.state IN ('queued', 'sending', 'waiting') AND NEW.state = 'cancelled'
        AND NEW.to_address IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM core_agreement_acceptance a
          JOIN core_person d ON d.id = a.person_id AND d.deleted_at IS NULL
          JOIN core_person_link l ON l.dependant_id = a.person_id
            AND l.guardian_id = OLD.guardian_id AND l.kind = 'guardian' AND l.ended_at IS NULL
          JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
          WHERE a.id = OLD.acceptance_id))
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN NEW.to_address IS NOT OLD.to_address AND NOT (NEW.to_address IS NULL
        AND (NEW.guardian_erased_at IS NOT NULL OR NEW.guardian_ended_at IS NOT NULL
          OR EXISTS (SELECT 1 FROM core_agreement_acceptance a
            WHERE a.id = OLD.acceptance_id AND a.erased_at IS NOT NULL)))
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN OLD.state = 'sent' AND NEW.state != 'sent'
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN NEW.scrub_due_at IS NOT NULL AND NEW.guardian_erased_at IS NULL
      AND NEW.guardian_ended_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a
        WHERE a.id = OLD.acceptance_id AND a.erased_at IS NOT NULL)
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN OLD.scrub_due_at IS NOT NULL AND NEW.scrub_due_at IS NULL
      AND NEW.scrubbed_at IS OLD.scrubbed_at
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN OLD.scrub_owed_since IS NOT NULL AND NEW.scrub_owed_since IS NOT OLD.scrub_owed_since
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN NEW.scrub_due_at IS NOT NULL AND NEW.scrub_owed_since IS NULL
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN OLD.via IS NOT NULL AND (NEW.via IS NULL OR EXISTS (
        SELECT 1 FROM json_each(OLD.via) o
        WHERE NOT EXISTS (SELECT 1 FROM json_each(NEW.via) n WHERE n.value = o.value)))
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
  END;
END;

CREATE TRIGGER core_agreement_copy_person_trash
AFTER UPDATE OF deleted_at ON core_person
WHEN OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL
BEGIN
  UPDATE core_pending_action SET
    input = '"[erased]"', reason = '[erased]', preview = '[]',
    simulated = '{"output":null,"records":[]}',
    status_reason = CASE WHEN status = 'pending'
      THEN 'Rejected: the parent or guardian it was for is no longer linked to the child'
      ELSE status_reason END,
    decided_at = CASE WHEN status = 'pending' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      ELSE decided_at END,
    status = CASE WHEN status = 'pending' THEN 'rejected' ELSE status END
  WHERE id IN (SELECT c.pending_action_id FROM core_agreement_copy c
    JOIN core_agreement_acceptance a ON a.id = c.acceptance_id
    WHERE c.guardian_id IS NOT NULL AND c.pending_action_id IS NOT NULL
      AND c.state IN ('queued', 'sending', 'waiting')
      AND NOT EXISTS (SELECT 1 FROM core_person_link l
        JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
        JOIN core_person d ON d.id = l.dependant_id AND d.deleted_at IS NULL
        WHERE l.guardian_id = c.guardian_id AND l.dependant_id = a.person_id
          AND l.kind = 'guardian' AND l.ended_at IS NULL));
  UPDATE core_agreement_copy SET
    scrub_due_at = CASE WHEN attempts > 0 THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      ELSE scrub_due_at END,
    scrub_owed_since = CASE WHEN attempts > 0
      THEN coalesce(scrub_owed_since, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      ELSE scrub_owed_since END,
    to_address = NULL, next_at = NULL, error = NULL, pending_action_id = NULL,
    state = 'cancelled', guardian_ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE guardian_id IS NOT NULL AND state IN ('queued', 'sending', 'waiting')
    AND NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a
      JOIN core_person_link l ON l.dependant_id = a.person_id
        AND l.guardian_id = core_agreement_copy.guardian_id
        AND l.kind = 'guardian' AND l.ended_at IS NULL
      JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
      JOIN core_person d ON d.id = l.dependant_id AND d.deleted_at IS NULL
      WHERE a.id = core_agreement_copy.acceptance_id);
END;

CREATE TRIGGER core_agreement_copy_reopen
BEFORE UPDATE ON core_agreement_copy
WHEN OLD.state = 'cancelled' AND NEW.state != 'cancelled'
BEGIN
  SELECT CASE
    WHEN NOT (OLD.attempts = 0 AND OLD.sent_at IS NULL AND OLD.to_address IS NULL
        AND OLD.scrub_due_at IS NULL AND OLD.scrub_owed_since IS NULL AND OLD.scrubbed_at IS NULL
        AND OLD.pending_action_id IS NULL
        AND (OLD.guardian_ended_at IS NOT NULL OR OLD.guardian_erased_at IS NOT NULL))
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN NEW.acceptance_id IS NOT OLD.acceptance_id OR NEW.state != 'queued'
      OR NEW.attempts != 0 OR NEW.sent_at IS NOT NULL OR NEW.next_at IS NULL
      OR NEW.claimed_at IS NOT NULL OR NEW.to_address IS NULL OR NEW.requested_by IS NULL
      OR NEW.send_key != 'agreement-copy:' || OLD.acceptance_id
      OR NEW.guardian_id IS NULL OR NEW.guardian_ended_at IS NOT NULL
      OR NEW.guardian_erased_at IS NOT NULL OR NEW.pending_action_id IS NOT NULL
      OR NEW.scrub_due_at IS NOT NULL OR NEW.scrub_owed_since IS NOT NULL
      OR NEW.scrub_error IS NOT NULL OR NEW.scrub_done IS NOT NULL
      OR NEW.scrub_gone_since IS NOT NULL OR NEW.scrubbed_at IS NOT NULL
      OR NEW.via IS NOT OLD.via
      THEN RAISE(ABORT, 'core_agreement_copy_fixed')
    WHEN NOT EXISTS (
      SELECT 1 FROM core_agreement_acceptance a
      JOIN core_person d ON d.id = a.person_id AND d.deleted_at IS NULL
      JOIN core_person_link l ON l.dependant_id = a.person_id AND l.guardian_id = NEW.guardian_id
        AND l.kind = 'guardian' AND l.ended_at IS NULL
      JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
      WHERE a.id = OLD.acceptance_id AND a.erased_at IS NULL AND a.by = 'paper'
        AND (
          EXISTS (SELECT 1 FROM core_customer c WHERE c.person_id = g.id
            AND c.status = 'active' AND c.link_state = 'linked'
            AND lower(c.email) = lower(NEW.to_address))
          OR EXISTS (SELECT 1 FROM core_person_emails e WHERE e.person_id = g.id
            AND lower(e.email) = lower(NEW.to_address)))
    )
      THEN RAISE(ABORT, 'core_agreement_copy_address')
  END;
END;

CREATE TRIGGER core_agreement_guest_settle_order
AFTER UPDATE OF paid, person_id ON core_order
WHEN NEW.person_id IS NOT NULL AND NEW.paid > 0
BEGIN
  UPDATE core_agreement_acceptance SET person_id = NEW.person_id
  WHERE order_id = NEW.id AND by = 'guest' AND person_id IS NULL AND erased_at IS NULL;
END;

CREATE TRIGGER core_agreement_guest_settle_subscription
AFTER UPDATE OF subscription_ref ON core_subscription_checkout
WHEN NEW.subscription_ref IS NOT NULL
BEGIN
  UPDATE core_agreement_acceptance SET person_id = CASE (
      SELECT v.who FROM core_agreement_version v
      WHERE v.id = core_agreement_acceptance.version_id)
    WHEN 'payer' THEN NEW.payer_person_id ELSE NEW.holder_person_id END
  WHERE subscription_checkout = NEW.id AND by = 'guest' AND person_id IS NULL
    AND erased_at IS NULL;
END;

CREATE TRIGGER core_agreement_guest_unpaid
AFTER UPDATE OF state ON core_order
WHEN NEW.state IN ('expired', 'cancelled') AND NEW.paid = 0
BEGIN
  DELETE FROM core_agreement_answer WHERE acceptance_id IN (
    SELECT id FROM core_agreement_acceptance
    WHERE order_id = NEW.id AND by = 'guest' AND person_id IS NULL AND erased_at IS NULL);
  DELETE FROM core_agreement_signature WHERE acceptance_id IN (
    SELECT id FROM core_agreement_acceptance
    WHERE order_id = NEW.id AND by = 'guest' AND person_id IS NULL AND erased_at IS NULL);
  DELETE FROM core_agreement_acceptance
  WHERE order_id = NEW.id AND by = 'guest' AND person_id IS NULL AND erased_at IS NULL;
END;

CREATE TRIGGER core_agreement_hold_new
BEFORE INSERT ON core_agreement_hold
BEGIN
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM core_agreement_hold h WHERE h.acceptance_id = NEW.acceptance_id)
      THEN RAISE(ABORT, 'core_agreement_hold_fixed')
    WHEN NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a
        WHERE a.id = NEW.acceptance_id AND a.erased_at IS NOT NULL)
      THEN RAISE(ABORT, 'core_agreement_hold_not_kept')
  END;
END;

CREATE TRIGGER core_agreement_signature_new
BEFORE INSERT ON core_agreement_signature
BEGIN
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM core_agreement_signature s WHERE s.acceptance_id = NEW.acceptance_id)
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
    WHEN NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a
        WHERE a.id = NEW.acceptance_id AND a.how = 'drawn' AND a.erased_at IS NULL)
      THEN RAISE(ABORT, 'core_agreement_acceptance_immutable')
  END;
END;

CREATE TRIGGER core_agreement_signature_no_delete
BEFORE DELETE ON core_agreement_signature
WHEN EXISTS (SELECT 1 FROM core_agreement_acceptance a WHERE a.id = OLD.acceptance_id
  AND NOT (a.by = 'guardian' AND a.erased_at IS NOT NULL AND a.agent_person_id IS NULL)
  AND NOT (a.by = 'guest' AND a.person_id IS NULL AND a.erased_at IS NULL)
  AND NOT (a.erased_at IS NOT NULL
    AND coalesce(a.erased_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || coalesce((
      SELECT CASE WHEN json_type(s.value, '$.years') = 'integer'
          AND json_extract(s.value, '$.years') BETWEEN 1 AND 50
        THEN json_extract(s.value, '$.years') ELSE 1000 END
      FROM core_settings s WHERE s.key = 'agreement_retention'), 7) || ' years'), 0)
    AND NOT EXISTS (SELECT 1 FROM core_agreement_hold h WHERE h.acceptance_id = a.id)))
BEGIN
  SELECT RAISE(ABORT, 'core_agreement_acceptance_immutable');
END;

CREATE TRIGGER core_agreement_signature_no_update
BEFORE UPDATE ON core_agreement_signature
BEGIN
  SELECT RAISE(ABORT, 'core_agreement_acceptance_immutable');
END;

-- (After the acceptances' table has its name again.)
-- A quote is accepted only with its acceptance, which the same batch wrote first.
CREATE TRIGGER core_quote_accepted
BEFORE UPDATE OF state ON core_quote
WHEN NEW.state = 'accepted' AND OLD.state IS NOT 'accepted' AND (OLD.state != 'sent'
  OR NEW.acceptance_id IS NULL
  OR NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a WHERE a.id = NEW.acceptance_id))
BEGIN
  SELECT RAISE(ABORT, 'core_document_immutable');
END;

-- Guarded: migrations land out of order (docs/parallel-work.md).
UPDATE core_meta SET value = '1032'
  WHERE key = 'schema_version' AND CAST(value AS INTEGER) < 1032;
