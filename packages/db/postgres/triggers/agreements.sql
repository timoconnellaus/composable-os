-- The triggers of agreements: documents, versions, acceptances, copies, the desk, and records handed over and accepted,
-- ported by hand from the SQLite migrations (stage 67 step 3). Applied after baseline.sql and
-- views.sql. The conventions are in ../README.md: each function has its SQLite trigger's name, and
-- so does its trigger, but for the order prefix (<table>_<nn>_…) where two triggers on one table
-- and event can refuse one write with different codes. The number after each name is the
-- migration that made the trigger's final form.

-- core_agreement_version --------------------------------------------------------------------------

-- core_agreement_version_no_update (0850)
CREATE FUNCTION core_agreement_version_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_version_immutable';
END
$$;
CREATE TRIGGER core_agreement_version_no_update BEFORE UPDATE ON core_agreement_version
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_version_no_update();

-- core_agreement_version_no_delete (0850)
CREATE FUNCTION core_agreement_version_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_version_immutable';
END
$$;
CREATE TRIGGER core_agreement_version_no_delete BEFORE DELETE ON core_agreement_version
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_version_no_delete();

-- core_agreement_version_from_draft (0850)
CREATE FUNCTION core_agreement_version_from_draft() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_agreement_version v WHERE v.id = NEW.id) THEN
    RAISE EXCEPTION 'core_agreement_version_immutable';
  ELSIF NOT EXISTS (SELECT 1 FROM core_agreement_document d WHERE d.id = NEW.document_id
      AND d.draft_rev = NEW.draft_rev AND d.state != 'retired' AND d.draft_title = NEW.title
      AND d.draft_body IS NOT DISTINCT FROM NEW.body
      AND d.draft_tick_label IS NOT DISTINCT FROM NEW.tick_label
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
CREATE TRIGGER core_agreement_version_from_draft BEFORE INSERT ON core_agreement_version
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_version_from_draft();

-- core_agreement_document -------------------------------------------------------------------------

-- core_agreement_document_new (0850)
CREATE FUNCTION core_agreement_document_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_agreement_document d WHERE d.id = NEW.id) THEN
    RAISE EXCEPTION 'core_agreement_version_immutable';
  ELSIF NEW.state != 'draft' OR NEW.current_version_id IS NOT NULL OR NEW.agree_from != 0
      OR NEW.draft_rev != 0 THEN
    RAISE EXCEPTION 'core_agreement_document_new';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_agreement_document_new BEFORE INSERT ON core_agreement_document
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_document_new();

-- core_agreement_document_draft_rev (0850): a draft's revision moves one step at a time
CREATE FUNCTION core_agreement_document_draft_rev() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_draft_changed';
END
$$;
CREATE TRIGGER core_agreement_document_15_draft_rev BEFORE UPDATE OF draft_rev ON core_agreement_document
  FOR EACH ROW WHEN (NEW.draft_rev != OLD.draft_rev + 1)
  EXECUTE FUNCTION core_agreement_document_draft_rev();

-- core_agreement_document_draft_changes (0850)
CREATE FUNCTION core_agreement_document_draft_changes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_draft_changed';
END
$$;
CREATE TRIGGER core_agreement_document_14_draft_changes BEFORE UPDATE OF draft_title, draft_body, draft_tick_label, draft_questions, draft_how, draft_who, draft_for, draft_ask_again_months, draft_updated_at, draft_updated_by, draft_updated_via ON core_agreement_document
  FOR EACH ROW WHEN ((NEW.draft_title IS DISTINCT FROM OLD.draft_title
      OR NEW.draft_body IS DISTINCT FROM OLD.draft_body
      OR NEW.draft_tick_label IS DISTINCT FROM OLD.draft_tick_label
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

-- core_agreement_document_id (0850)
CREATE FUNCTION core_agreement_document_id() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_document_fixed';
END
$$;
CREATE TRIGGER core_agreement_document_13_id BEFORE UPDATE OF id ON core_agreement_document
  FOR EACH ROW WHEN (NEW.id IS DISTINCT FROM OLD.id)
  EXECUTE FUNCTION core_agreement_document_id();

-- core_agreement_document_kind_state (0850)
CREATE FUNCTION core_agreement_document_kind_state() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_document_fixed';
END
$$;
CREATE TRIGGER core_agreement_document_12_kind_state BEFORE UPDATE OF kind, state ON core_agreement_document
  FOR EACH ROW WHEN (NEW.kind != OLD.kind OR (OLD.state = 'live' AND NEW.state = 'draft'))
  EXECUTE FUNCTION core_agreement_document_kind_state();

-- core_agreement_document_current (0850)
CREATE FUNCTION core_agreement_document_current() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.agree_from < OLD.agree_from THEN
    RAISE EXCEPTION 'core_agreement_agree_from_back';
  ELSIF NEW.current_version_id IS NOT DISTINCT FROM OLD.current_version_id THEN
    NULL;
  ELSIF NEW.current_version_id IS NULL THEN
    RAISE EXCEPTION 'core_agreement_agree_from_back';
  ELSIF NOT EXISTS (SELECT 1 FROM core_agreement_version v WHERE v.id = NEW.current_version_id
      AND v.document_id = NEW.id AND v.number > COALESCE((SELECT o.number FROM core_agreement_version o
      WHERE o.id = OLD.current_version_id), 0)) THEN
    RAISE EXCEPTION 'core_agreement_agree_from_back';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_agreement_document_11_current BEFORE UPDATE OF current_version_id, agree_from ON core_agreement_document
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_document_current();

-- core_agreement_document_retired (0850)
CREATE FUNCTION core_agreement_document_retired() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_retired';
END
$$;
CREATE TRIGGER core_agreement_document_10_retired BEFORE UPDATE ON core_agreement_document
  FOR EACH ROW WHEN (OLD.state = 'retired')
  EXECUTE FUNCTION core_agreement_document_retired();

-- core_agreement_document_no_delete (0850)
CREATE FUNCTION core_agreement_document_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_version_immutable';
END
$$;
CREATE TRIGGER core_agreement_document_no_delete BEFORE DELETE ON core_agreement_document
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_document_no_delete();

-- core_agreement_point ----------------------------------------------------------------------------

-- core_agreement_point_live (0850)
CREATE FUNCTION core_agreement_point_live() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_agreement_document d WHERE d.id = NEW.document_id
      AND d.state = 'live') THEN
    RAISE EXCEPTION 'core_agreement_not_live';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_agreement_point_live BEFORE INSERT ON core_agreement_point
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_point_live();

-- core_agreement_point_no_update (0850)
CREATE FUNCTION core_agreement_point_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_not_live';
END
$$;
CREATE TRIGGER core_agreement_point_no_update BEFORE UPDATE ON core_agreement_point
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_point_no_update();

-- core_agreement_rev ------------------------------------------------------------------------------

-- core_agreement_rev_forward (0850)
CREATE FUNCTION core_agreement_rev_forward() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_rev_back';
END
$$;
CREATE TRIGGER core_agreement_rev_forward BEFORE UPDATE ON core_agreement_rev
  FOR EACH ROW WHEN (NEW.rev <= OLD.rev OR NEW.id != OLD.id)
  EXECUTE FUNCTION core_agreement_rev_forward();

-- core_agreement_rev_no_insert (0850)
CREATE FUNCTION core_agreement_rev_no_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_rev_back';
END
$$;
CREATE TRIGGER core_agreement_rev_no_insert BEFORE INSERT ON core_agreement_rev
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_rev_no_insert();

-- core_agreement_rev_no_delete (0850)
CREATE FUNCTION core_agreement_rev_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_rev_back';
END
$$;
CREATE TRIGGER core_agreement_rev_no_delete BEFORE DELETE ON core_agreement_rev
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_rev_no_delete();

-- core_agreement_minor ----------------------------------------------------------------------------

-- core_agreement_rev_minor_insert (0851): a change of who is a minor moves the agreements revision the write guard reads
CREATE FUNCTION core_agreement_rev_minor_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_agreement_rev SET rev = rev + 1 WHERE id = 1;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_rev_minor_insert AFTER INSERT ON core_agreement_minor
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_rev_minor_insert();

-- core_agreement_rev_minor_delete (0851)
CREATE FUNCTION core_agreement_rev_minor_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_agreement_rev SET rev = rev + 1 WHERE id = 1;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_rev_minor_delete AFTER DELETE ON core_agreement_minor
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_rev_minor_delete();

-- core_agreement_minor_no_update (0851)
CREATE FUNCTION core_agreement_minor_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_minor_fixed';
END
$$;
CREATE TRIGGER core_agreement_minor_no_update BEFORE UPDATE ON core_agreement_minor
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_minor_no_update();

-- core_agreement_hold -----------------------------------------------------------------------------

-- core_agreement_hold_no_update (0855)
CREATE FUNCTION core_agreement_hold_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_hold_fixed';
END
$$;
CREATE TRIGGER core_agreement_hold_no_update BEFORE UPDATE ON core_agreement_hold
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_hold_no_update();

-- core_agreement_hold_new (1032)
CREATE FUNCTION core_agreement_hold_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_agreement_hold h WHERE h.acceptance_id = NEW.acceptance_id) THEN
    RAISE EXCEPTION 'core_agreement_hold_fixed';
  ELSIF NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a WHERE a.id = NEW.acceptance_id
      AND a.erased_at IS NOT NULL) THEN
    RAISE EXCEPTION 'core_agreement_hold_not_kept';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_agreement_hold_new BEFORE INSERT ON core_agreement_hold
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_hold_new();

-- core_agreement_desk_session ---------------------------------------------------------------------

-- core_agreement_desk_session_new (0858)
CREATE FUNCTION core_agreement_desk_session_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_agreement_desk_session s WHERE s.id = NEW.id) THEN
    RAISE EXCEPTION 'core_agreement_desk_session_fixed';
  ELSIF NEW.claimed_at IS NOT NULL OR NEW.ended_at IS NOT NULL OR NEW.token_hash IS NOT NULL
      OR NEW.code_hash IS NULL OR NEW.erased_at IS NOT NULL
      OR NEW.claimed_device_id IS NOT NULL THEN
    RAISE EXCEPTION 'core_agreement_desk_session_fixed';
  ELSIF NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = NEW.person_id
      AND p.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'core_agreement_desk_session_person';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_agreement_desk_session_new BEFORE INSERT ON core_agreement_desk_session
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_desk_session_new();

-- core_agreement_desk_session_no_update (0858)
CREATE FUNCTION core_agreement_desk_session_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.device_id IS DISTINCT FROM OLD.device_id
      OR NEW.started_by IS DISTINCT FROM OLD.started_by
      OR NEW.started_at IS DISTINCT FROM OLD.started_at
      OR NEW.code_expires_at IS DISTINCT FROM OLD.code_expires_at THEN
    RAISE EXCEPTION 'core_agreement_desk_session_fixed';
  ELSIF NOT (NEW.person_id IS NOT DISTINCT FROM OLD.person_id
      OR (NEW.person_id IS NULL AND NEW.erased_at IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = OLD.person_id))
      OR (NEW.person_id IS NOT NULL AND NEW.person_id IS NOT DISTINCT FROM (
        SELECT p.merged_into_id FROM core_person p WHERE p.id = OLD.person_id))) THEN
    RAISE EXCEPTION 'core_agreement_desk_session_fixed';
  ELSIF NEW.email IS DISTINCT FROM OLD.email
      AND NOT (NEW.email IS NULL AND NEW.erased_at IS NOT NULL) THEN
    RAISE EXCEPTION 'core_agreement_desk_session_fixed';
  ELSIF NEW.dependant_ids IS DISTINCT FROM OLD.dependant_ids
      AND jsonb_array_length(NEW.dependant_ids) > jsonb_array_length(OLD.dependant_ids) THEN
    RAISE EXCEPTION 'core_agreement_desk_session_fixed';
  ELSIF OLD.claimed_at IS NOT NULL AND (NEW.claimed_at IS DISTINCT FROM OLD.claimed_at
      OR NEW.claimed_device_id IS DISTINCT FROM OLD.claimed_device_id) THEN
    RAISE EXCEPTION 'core_agreement_desk_session_fixed';
  ELSIF OLD.ended_at IS NOT NULL AND (NEW.ended_at IS DISTINCT FROM OLD.ended_at
      OR NEW.end_reason IS DISTINCT FROM OLD.end_reason
      OR NEW.claimed_at IS DISTINCT FROM OLD.claimed_at
      OR NEW.last_activity_at IS DISTINCT FROM OLD.last_activity_at
      OR (NEW.token_hash IS NOT NULL AND NEW.token_hash IS DISTINCT FROM OLD.token_hash)
      OR (NEW.code_hash IS NOT NULL AND NEW.code_hash IS DISTINCT FROM OLD.code_hash)) THEN
    RAISE EXCEPTION 'core_agreement_desk_session_fixed';
  ELSIF NEW.erased_at IS DISTINCT FROM OLD.erased_at AND OLD.erased_at IS NOT NULL THEN
    RAISE EXCEPTION 'core_agreement_desk_session_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_agreement_desk_session_no_update BEFORE UPDATE ON core_agreement_desk_session
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_desk_session_no_update();

-- core_agreement_desk_session_no_delete (0858)
CREATE FUNCTION core_agreement_desk_session_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_desk_session_fixed';
END
$$;
CREATE TRIGGER core_agreement_desk_session_no_delete BEFORE DELETE ON core_agreement_desk_session
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_desk_session_no_delete();

-- core_agreement_desk_guard -----------------------------------------------------------------------

-- core_agreement_desk_guard_check (0858)
CREATE FUNCTION core_agreement_desk_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_agreement_desk_session s WHERE s.id = NEW.session_id
      AND s.claimed_device_id = NEW.device_id AND s.claimed_at IS NOT NULL
      AND s.ended_at IS NULL) THEN
    RAISE EXCEPTION 'core_agreement_desk_claim_lost';
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_desk_guard_check BEFORE INSERT ON core_agreement_desk_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_desk_guard_check();

-- core_agreement_acceptance -----------------------------------------------------------------------

-- core_agreement_acceptance_new (1032): context stays text (its exact text is hashed), so SQLite's json_valid is Postgres's IS JSON
CREATE FUNCTION core_agreement_acceptance_new() RETURNS trigger LANGUAGE plpgsql AS $$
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
      OR EXISTS (
        SELECT 1 FROM core_person_link l
        JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
        JOIN core_person p ON p.id = l.dependant_id AND p.deleted_at IS NULL
        WHERE l.dependant_id = CASE NEW."by" WHEN 'self' THEN NEW.person_id
            ELSE NEW.agent_person_id END
          AND l.kind = 'guardian' AND l.ended_at IS NULL
      )
    ) THEN
    RAISE EXCEPTION 'core_agreement_minor_self';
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
CREATE TRIGGER core_agreement_acceptance_11_new BEFORE INSERT ON core_agreement_acceptance
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_acceptance_new();

-- core_agreement_acceptance_no_update (1032)
CREATE FUNCTION core_agreement_acceptance_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- erased_at: set once, and only as part of one of the three erasures.
  -- A paper form's free text (who signed it, the note staff typed) may name a guardian: erase
  -- of a guardian clears both on their dependants' paper forms (coordinator decision of
  -- 2026-11-23, owner to confirm). Only ever to nothing, both together, and only on paper.
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.document_id IS DISTINCT FROM OLD.document_id
      OR NEW.version_id IS DISTINCT FROM OLD.version_id
      OR NEW.shown_hash IS DISTINCT FROM OLD.shown_hash
      OR NEW.context IS DISTINCT FROM OLD.context OR NEW."by" IS DISTINCT FROM OLD."by"
      OR NEW.order_id IS DISTINCT FROM OLD.order_id
      OR NEW.subscription_checkout IS DISTINCT FROM OLD.subscription_checkout
      OR NEW.how IS DISTINCT FROM OLD.how OR NEW.email IS DISTINCT FROM OLD.email
      OR NEW.channel IS DISTINCT FROM OLD.channel
      OR NEW.desk_session_id IS DISTINCT FROM OLD.desk_session_id
      OR NEW.accepted_at IS DISTINCT FROM OLD.accepted_at
      OR NEW.signed_on IS DISTINCT FROM OLD.signed_on
      OR NEW.recorded_by IS DISTINCT FROM OLD.recorded_by THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  ELSIF NOT (NEW.erased_at IS NOT DISTINCT FROM OLD.erased_at OR (OLD.erased_at IS NULL
      AND NEW.erased_at IS NOT NULL AND ((OLD.person_id IS NOT NULL AND NEW.person_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = OLD.person_id))
      OR (OLD."by" = 'guardian' AND OLD.agent_person_id IS NOT NULL
      AND NEW.agent_person_id IS NULL AND NOT EXISTS (SELECT 1 FROM core_person p
      WHERE p.id = OLD.agent_person_id)) OR (OLD."by" = 'guest' AND OLD.person_id IS NULL
      AND NEW.person_id IS NULL AND EXISTS (SELECT 1 FROM core_order o WHERE o.id = OLD.order_id
      AND o.person_id IS NULL AND o.email IS NULL AND o.paid > 0))))) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  ELSIF NOT (NEW.person_id IS NOT DISTINCT FROM OLD.person_id OR (OLD.person_id IS NULL
      AND NEW.person_id IS NOT NULL AND OLD."by" = 'guest' AND OLD.erased_at IS NULL
      AND NEW.erased_at IS NULL AND (NEW.person_id IS NOT DISTINCT FROM (SELECT o.person_id FROM core_order o
      WHERE o.id = OLD.order_id) OR EXISTS (SELECT 1 FROM core_subscription_checkout c
      WHERE c.id = OLD.subscription_checkout
      AND NEW.person_id IN (c.payer_person_id, c.holder_person_id))))
      OR (OLD.person_id IS NOT NULL AND NEW.person_id IS NULL AND NEW.erased_at IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = OLD.person_id))
      OR (OLD.person_id IS NOT NULL AND NEW.person_id IS NOT NULL
      AND NEW.person_id IS NOT DISTINCT FROM (SELECT p.merged_into_id FROM core_person p
      WHERE p.id = OLD.person_id))) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  ELSIF NOT (NEW.agent_person_id IS NOT DISTINCT FROM OLD.agent_person_id
      OR (OLD.agent_person_id IS NOT NULL AND NEW.agent_person_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = OLD.agent_person_id))
      OR (OLD.agent_person_id IS NOT NULL AND NEW.agent_person_id IS NOT NULL
      AND NEW.agent_person_id IS NOT DISTINCT FROM (SELECT p.merged_into_id FROM core_person p
      WHERE p.id = OLD.agent_person_id))) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  ELSIF NOT (NEW.account_id IS NOT DISTINCT FROM OLD.account_id OR (NEW.account_id IS NULL
      AND NEW.erased_at IS NOT NULL)) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  ELSIF NOT (NEW.typed_name IS NOT DISTINCT FROM OLD.typed_name OR (NEW.typed_name IS NULL
      AND OLD."by" = 'guardian' AND NEW.agent_person_id IS NULL AND NEW.erased_at IS NOT NULL)) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  ELSIF (NEW.signed_by IS DISTINCT FROM OLD.signed_by OR NEW.note IS DISTINCT FROM OLD.note)
      AND NOT (OLD."by" = 'paper' AND NEW.signed_by IS NULL AND NEW.note IS NULL) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_agreement_acceptance_no_update BEFORE UPDATE ON core_agreement_acceptance
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_acceptance_no_update();

-- core_agreement_acceptance_no_delete (1032): kept unless a guest's unsettled acceptance, or past keeping: erased longer ago than the years the agreement_retention setting gives (a whole number from 1 to 50; any other value keeps it 1000 years; no setting, 7), with nothing hanging on it
CREATE FUNCTION core_agreement_acceptance_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT (
      (OLD."by" = 'guest' AND OLD.person_id IS NULL AND OLD.erased_at IS NULL)
      OR (OLD.erased_at IS NOT NULL
        AND coalesce(OLD.erased_at < now() - make_interval(years => coalesce((
        SELECT CASE WHEN jsonb_typeof(s.value -> 'years') = 'number'
            AND s.value ->> 'years' ~ '^-?[0-9]+$'
          THEN CASE WHEN CAST(s.value ->> 'years' AS numeric) BETWEEN 1 AND 50
            THEN CAST(s.value ->> 'years' AS int) ELSE 1000 END
          ELSE 1000 END
        FROM core_settings s WHERE s.key = 'agreement_retention'), 7)), false)
        AND NOT EXISTS (SELECT 1 FROM core_agreement_hold h WHERE h.acceptance_id = OLD.id)
        AND NOT EXISTS (SELECT 1 FROM core_agreement_signature s WHERE s.acceptance_id = OLD.id)
        AND NOT EXISTS (SELECT 1 FROM core_agreement_answer n WHERE n.acceptance_id = OLD.id)
        AND NOT EXISTS (SELECT 1 FROM core_agreement_copy c WHERE c.acceptance_id = OLD.id))
    ) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_agreement_acceptance_no_delete BEFORE DELETE ON core_agreement_acceptance
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_acceptance_no_delete();

-- core_agreement_copy_on_accept (1032): a copy of what was accepted is queued for the address it was accepted with
CREATE FUNCTION core_agreement_copy_on_accept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO core_agreement_copy (acceptance_id, to_address, state, send_key, attempts, queued_at,
    next_at)
  VALUES (NEW.id, NEW.email, 'queued', 'agreement-copy:' || NEW.id, 0, NEW.accepted_at,
    NEW.accepted_at);
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_copy_on_accept AFTER INSERT ON core_agreement_acceptance
  FOR EACH ROW WHEN (NEW.by IN ('self', 'guardian') AND NEW.email IS NOT NULL
      AND NEW.person_id IS NOT NULL)
  EXECUTE FUNCTION core_agreement_copy_on_accept();

-- core_agreement_copy_on_settle (1032): SQLite's strftime(…, 'now') is now()
CREATE FUNCTION core_agreement_copy_on_settle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO core_agreement_copy (acceptance_id, to_address, state, send_key, attempts, queued_at,
    next_at)
  SELECT NEW.id, NEW.email, 'queued', 'agreement-copy:' || NEW.id, 0, now(), now()
  WHERE NOT EXISTS (SELECT 1 FROM core_agreement_copy c WHERE c.acceptance_id = NEW.id);
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_copy_on_settle AFTER UPDATE OF person_id ON core_agreement_acceptance
  FOR EACH ROW WHEN (OLD.person_id IS NULL AND NEW.person_id IS NOT NULL AND NEW.by = 'guest'
      AND NEW.email IS NOT NULL AND NEW.erased_at IS NULL)
  EXECUTE FUNCTION core_agreement_copy_on_settle();

-- core_agreement_copy_on_erase (1032)
CREATE FUNCTION core_agreement_copy_on_erase() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_agreement_copy
  SET to_address = NULL, next_at = NULL, error = NULL, pending_action_id = NULL,
    state = CASE WHEN state IN ('sent', 'failed') THEN state ELSE 'cancelled' END,
    scrub_due_at = CASE WHEN attempts > 0 THEN NEW.erased_at ELSE scrub_due_at END,
    scrub_owed_since = CASE WHEN attempts > 0 THEN coalesce(scrub_owed_since, NEW.erased_at)
      ELSE scrub_owed_since END
  WHERE acceptance_id = NEW.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_copy_on_erase AFTER UPDATE OF erased_at ON core_agreement_acceptance
  FOR EACH ROW WHEN (OLD.erased_at IS NULL AND NEW.erased_at IS NOT NULL)
  EXECUTE FUNCTION core_agreement_copy_on_erase();

-- core_agreement_acceptance_desk (1032): dependant_ids is a JSON array of Person ids; ? is SQLite's json_each … value =
CREATE FUNCTION core_agreement_acceptance_desk() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.channel <> 'desk' AND NEW.desk_session_id IS NOT NULL THEN
    RAISE EXCEPTION 'core_agreement_acceptance_desk';
  ELSIF NEW.channel = 'desk' AND NOT EXISTS (
      SELECT 1 FROM core_agreement_desk_session s
      WHERE s.id = NEW.desk_session_id AND s.claimed_at IS NOT NULL AND s.ended_at IS NULL
        AND s.person_id IS NOT NULL AND NEW.account_id IS NULL
        AND ((NEW."by" = 'self' AND NEW.person_id = s.person_id)
          OR (NEW."by" = 'guardian' AND NEW.agent_person_id = s.person_id
            AND s.dependant_ids ? NEW.person_id))) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_desk';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_agreement_acceptance_10_desk BEFORE INSERT ON core_agreement_acceptance
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_acceptance_desk();

-- core_agreement_answer ---------------------------------------------------------------------------

-- core_agreement_answer_new (1032)
CREATE FUNCTION core_agreement_answer_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_agreement_answer s WHERE s.acceptance_id = NEW.acceptance_id) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  ELSIF NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a
      JOIN core_agreement_document d ON d.id = a.document_id WHERE a.id = NEW.acceptance_id
      AND d.kind = 'health' AND a.erased_at IS NULL) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_agreement_answer_new BEFORE INSERT ON core_agreement_answer
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_answer_new();

-- core_agreement_answer_no_delete (1032): past keeping: erased longer ago than the years the agreement_retention setting gives (a whole number from 1 to 50; any other value keeps it 1000 years; no setting, 7)
CREATE FUNCTION core_agreement_answer_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_agreement_acceptance a WHERE a.id = OLD.acceptance_id
      AND NOT (a.erased_at IS NOT NULL AND a.person_id IS NULL)
      AND NOT (a."by" = 'guest' AND a.person_id IS NULL AND a.erased_at IS NULL)
      AND NOT (a.erased_at IS NOT NULL
        AND coalesce(a.erased_at < now() - make_interval(years => coalesce((
        SELECT CASE WHEN jsonb_typeof(s.value -> 'years') = 'number'
            AND s.value ->> 'years' ~ '^-?[0-9]+$'
          THEN CASE WHEN CAST(s.value ->> 'years' AS numeric) BETWEEN 1 AND 50
            THEN CAST(s.value ->> 'years' AS int) ELSE 1000 END
          ELSE 1000 END
        FROM core_settings s WHERE s.key = 'agreement_retention'), 7)), false)
        AND NOT EXISTS (SELECT 1 FROM core_agreement_hold h WHERE h.acceptance_id = a.id))) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_agreement_answer_no_delete BEFORE DELETE ON core_agreement_answer
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_answer_no_delete();

-- core_agreement_answer_no_update (1032)
CREATE FUNCTION core_agreement_answer_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_acceptance_immutable';
END
$$;
CREATE TRIGGER core_agreement_answer_no_update BEFORE UPDATE ON core_agreement_answer
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_answer_no_update();

-- core_agreement_copy -----------------------------------------------------------------------------

-- core_agreement_copy_new (1032)
CREATE FUNCTION core_agreement_copy_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_agreement_copy c WHERE c.acceptance_id = NEW.acceptance_id) THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF NEW.state <> 'queued' OR NEW.attempts <> 0 OR NEW.sent_at IS NOT NULL
      OR NEW.next_at IS NULL OR NEW.to_address IS NULL
      OR NEW.send_key <> 'agreement-copy:' || NEW.acceptance_id
      OR NEW.guardian_erased_at IS NOT NULL OR NEW.guardian_ended_at IS NOT NULL THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  -- Migration 0854's rule: the acceptance's own address, or for paper the Person's, and for
  -- paper never a minor's (marked, or with a live guardian link: as the host reads a minor).
  ELSIF NEW.guardian_id IS NULL AND NOT EXISTS (
      SELECT 1 FROM core_agreement_acceptance a
      WHERE a.id = NEW.acceptance_id AND a.erased_at IS NULL AND a.person_id IS NOT NULL
        AND (
          (a."by" <> 'paper' AND a.email IS NOT NULL AND lower(a.email) = lower(NEW.to_address))
          OR (a."by" = 'paper'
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
CREATE TRIGGER core_agreement_copy_new BEFORE INSERT ON core_agreement_copy
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_copy_new();

-- core_agreement_copy_no_delete (1032): past keeping: erased longer ago than the years the agreement_retention setting gives (a whole number from 1 to 50; any other value keeps it 1000 years; no setting, 7); a scrub given up on as unreachable for 30 days lets it go
CREATE FUNCTION core_agreement_copy_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (OLD.scrub_due_at IS NOT NULL AND NOT (OLD.scrub_error IS NOT DISTINCT FROM 'unreachable'
        AND coalesce(OLD.scrub_gone_since < now() - interval '30 days', false)))
    OR NOT EXISTS (
      SELECT 1 FROM core_agreement_acceptance a WHERE a.id = OLD.acceptance_id
        AND a.erased_at IS NOT NULL
        AND coalesce(a.erased_at < now() - make_interval(years => coalesce((
        SELECT CASE WHEN jsonb_typeof(s.value -> 'years') = 'number'
            AND s.value ->> 'years' ~ '^-?[0-9]+$'
          THEN CASE WHEN CAST(s.value ->> 'years' AS numeric) BETWEEN 1 AND 50
            THEN CAST(s.value ->> 'years' AS int) ELSE 1000 END
          ELSE 1000 END
        FROM core_settings s WHERE s.key = 'agreement_retention'), 7)), false)
        AND NOT EXISTS (SELECT 1 FROM core_agreement_hold h WHERE h.acceptance_id = a.id)) THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_agreement_copy_no_delete BEFORE DELETE ON core_agreement_copy
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_copy_no_delete();

-- core_agreement_copy_no_update (1032): via is a JSON array of the ways it went; a way once recorded stays (@>: every element of the old list is in the new)
CREATE FUNCTION core_agreement_copy_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.acceptance_id IS DISTINCT FROM OLD.acceptance_id
      OR NEW.queued_at IS DISTINCT FROM OLD.queued_at
      OR NEW.requested_by IS DISTINCT FROM OLD.requested_by THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF NEW.guardian_id IS DISTINCT FROM OLD.guardian_id AND NOT (
      (OLD.guardian_id IS NOT NULL AND NEW.guardian_id IS NOT NULL
        AND NEW.guardian_id IS NOT DISTINCT FROM (
          SELECT p.merged_into_id FROM core_person p WHERE p.id = OLD.guardian_id))
      OR (OLD.guardian_id IS NOT NULL AND NEW.guardian_id IS NULL
        AND NEW.guardian_erased_at IS NOT NULL AND NEW.to_address IS NULL
        AND NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = OLD.guardian_id))) THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF NEW.guardian_erased_at IS DISTINCT FROM OLD.guardian_erased_at AND NOT (
      OLD.guardian_erased_at IS NULL AND OLD.guardian_id IS NOT NULL
      AND NEW.guardian_id IS NULL) THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  -- Set once, on a copy not yet gone, cancelled with its address cleared, only when the
  -- guardian's link to the child is no longer live.
  ELSIF NEW.guardian_ended_at IS DISTINCT FROM OLD.guardian_ended_at AND NOT (
      OLD.guardian_ended_at IS NULL AND OLD.guardian_id IS NOT NULL
      AND OLD.state IN ('queued', 'sending', 'waiting') AND NEW.state = 'cancelled'
      AND NEW.to_address IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM core_agreement_acceptance a
        JOIN core_person d ON d.id = a.person_id AND d.deleted_at IS NULL
        JOIN core_person_link l ON l.dependant_id = a.person_id
          AND l.guardian_id = OLD.guardian_id AND l.kind = 'guardian' AND l.ended_at IS NULL
        JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
        WHERE a.id = OLD.acceptance_id)) THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF NEW.to_address IS DISTINCT FROM OLD.to_address AND NOT (NEW.to_address IS NULL
      AND (NEW.guardian_erased_at IS NOT NULL OR NEW.guardian_ended_at IS NOT NULL
        OR EXISTS (SELECT 1 FROM core_agreement_acceptance a
          WHERE a.id = OLD.acceptance_id AND a.erased_at IS NOT NULL))) THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF OLD.state = 'sent' AND NEW.state <> 'sent' THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF NEW.scrub_due_at IS NOT NULL AND NEW.guardian_erased_at IS NULL
      AND NEW.guardian_ended_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a
        WHERE a.id = OLD.acceptance_id AND a.erased_at IS NOT NULL) THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF OLD.scrub_due_at IS NOT NULL AND NEW.scrub_due_at IS NULL
      AND NEW.scrubbed_at IS NOT DISTINCT FROM OLD.scrubbed_at THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF OLD.scrub_owed_since IS NOT NULL
      AND NEW.scrub_owed_since IS DISTINCT FROM OLD.scrub_owed_since THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF NEW.scrub_due_at IS NOT NULL AND NEW.scrub_owed_since IS NULL THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF OLD.via IS NOT NULL AND (NEW.via IS NULL OR NOT (NEW.via @> OLD.via)) THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_agreement_copy_11_no_update BEFORE UPDATE ON core_agreement_copy
  FOR EACH ROW WHEN (NOT (OLD.state = 'cancelled' AND NEW.state != 'cancelled'))
  EXECUTE FUNCTION core_agreement_copy_no_update();

-- core_agreement_copy_reopen (1032)
CREATE FUNCTION core_agreement_copy_reopen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT (OLD.attempts = 0 AND OLD.sent_at IS NULL AND OLD.to_address IS NULL
      AND OLD.scrub_due_at IS NULL AND OLD.scrub_owed_since IS NULL AND OLD.scrubbed_at IS NULL
      AND OLD.pending_action_id IS NULL
      AND (OLD.guardian_ended_at IS NOT NULL OR OLD.guardian_erased_at IS NOT NULL)) THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF NEW.acceptance_id IS DISTINCT FROM OLD.acceptance_id OR NEW.state <> 'queued'
      OR NEW.attempts <> 0 OR NEW.sent_at IS NOT NULL OR NEW.next_at IS NULL
      OR NEW.claimed_at IS NOT NULL OR NEW.to_address IS NULL OR NEW.requested_by IS NULL
      OR NEW.send_key <> 'agreement-copy:' || OLD.acceptance_id
      OR NEW.guardian_id IS NULL OR NEW.guardian_ended_at IS NOT NULL
      OR NEW.guardian_erased_at IS NOT NULL OR NEW.pending_action_id IS NOT NULL
      OR NEW.scrub_due_at IS NOT NULL OR NEW.scrub_owed_since IS NOT NULL
      OR NEW.scrub_error IS NOT NULL OR NEW.scrub_done IS NOT NULL
      OR NEW.scrub_gone_since IS NOT NULL OR NEW.scrubbed_at IS NOT NULL
      OR NEW.via IS DISTINCT FROM OLD.via THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF NOT EXISTS (
      SELECT 1 FROM core_agreement_acceptance a
      JOIN core_person d ON d.id = a.person_id AND d.deleted_at IS NULL
      JOIN core_person_link l ON l.dependant_id = a.person_id AND l.guardian_id = NEW.guardian_id
        AND l.kind = 'guardian' AND l.ended_at IS NULL
      JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
      WHERE a.id = OLD.acceptance_id AND a.erased_at IS NULL AND a."by" = 'paper'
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
CREATE TRIGGER core_agreement_copy_10_reopen BEFORE UPDATE ON core_agreement_copy
  FOR EACH ROW WHEN (OLD.state = 'cancelled' AND NEW.state != 'cancelled')
  EXECUTE FUNCTION core_agreement_copy_reopen();

-- core_agreement_signature ------------------------------------------------------------------------

-- core_agreement_signature_new (1032)
CREATE FUNCTION core_agreement_signature_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_agreement_signature s
      WHERE s.acceptance_id = NEW.acceptance_id) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  ELSIF NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a WHERE a.id = NEW.acceptance_id
      AND a.how = 'drawn' AND a.erased_at IS NULL) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_agreement_signature_new BEFORE INSERT ON core_agreement_signature
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_signature_new();

-- core_agreement_signature_no_delete (1032): past keeping: erased longer ago than the years the agreement_retention setting gives (a whole number from 1 to 50; any other value keeps it 1000 years; no setting, 7)
CREATE FUNCTION core_agreement_signature_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_agreement_acceptance a WHERE a.id = OLD.acceptance_id
      AND NOT (a."by" = 'guardian' AND a.erased_at IS NOT NULL AND a.agent_person_id IS NULL)
      AND NOT (a."by" = 'guest' AND a.person_id IS NULL AND a.erased_at IS NULL)
      AND NOT (a.erased_at IS NOT NULL
        AND coalesce(a.erased_at < now() - make_interval(years => coalesce((
        SELECT CASE WHEN jsonb_typeof(s.value -> 'years') = 'number'
            AND s.value ->> 'years' ~ '^-?[0-9]+$'
          THEN CASE WHEN CAST(s.value ->> 'years' AS numeric) BETWEEN 1 AND 50
            THEN CAST(s.value ->> 'years' AS int) ELSE 1000 END
          ELSE 1000 END
        FROM core_settings s WHERE s.key = 'agreement_retention'), 7)), false)
        AND NOT EXISTS (SELECT 1 FROM core_agreement_hold h WHERE h.acceptance_id = a.id))) THEN
    RAISE EXCEPTION 'core_agreement_acceptance_immutable';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_agreement_signature_no_delete BEFORE DELETE ON core_agreement_signature
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_signature_no_delete();

-- core_agreement_signature_no_update (1032)
CREATE FUNCTION core_agreement_signature_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_acceptance_immutable';
END
$$;
CREATE TRIGGER core_agreement_signature_no_update BEFORE UPDATE ON core_agreement_signature
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_signature_no_update();

-- core_record_handover ----------------------------------------------------------------------------

-- core_record_handover_new (1071)
CREATE FUNCTION core_record_handover_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_record_handover h WHERE h.id = NEW.id)
      OR NEW.opened_at IS NOT NULL OR NEW.session_hash IS NOT NULL OR NEW.ended_at IS NOT NULL
      OR NEW.token_hash IS NULL OR NEW.ends_at <= NEW.started_at THEN
    RAISE EXCEPTION 'core_record_handover_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_record_handover_new BEFORE INSERT ON core_record_handover
  FOR EACH ROW
  EXECUTE FUNCTION core_record_handover_new();

-- core_record_handover_no_update (1071)
CREATE FUNCTION core_record_handover_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.object IS DISTINCT FROM OLD.object
      OR NEW.record_id IS DISTINCT FROM OLD.record_id OR NEW.point IS DISTINCT FROM OLD.point
      OR NEW.started_by IS DISTINCT FROM OLD.started_by
      OR NEW.customer_present IS DISTINCT FROM OLD.customer_present
      OR NEW.started_at IS DISTINCT FROM OLD.started_at
      OR NEW.ends_at IS DISTINCT FROM OLD.ends_at THEN
    RAISE EXCEPTION 'core_record_handover_fixed';
  ELSIF OLD.opened_at IS NOT NULL AND NEW.opened_at IS DISTINCT FROM OLD.opened_at THEN
    RAISE EXCEPTION 'core_record_handover_fixed';
  ELSIF OLD.session_hash IS NOT NULL AND NEW.session_hash IS DISTINCT FROM OLD.session_hash
      AND NEW.session_hash IS NOT NULL THEN
    RAISE EXCEPTION 'core_record_handover_fixed';
  ELSIF OLD.ended_at IS NOT NULL AND (NEW.ended_at IS DISTINCT FROM OLD.ended_at
      OR NEW.end_reason IS DISTINCT FROM OLD.end_reason) THEN
    RAISE EXCEPTION 'core_record_handover_fixed';
  ELSIF NEW.token_hash IS DISTINCT FROM OLD.token_hash AND NEW.token_hash IS NOT NULL THEN
    RAISE EXCEPTION 'core_record_handover_fixed';
  ELSIF (NEW.person_id IS DISTINCT FROM OLD.person_id OR NEW.email IS DISTINCT FROM OLD.email)
      AND NOT (NEW.person_id IS NULL AND NEW.email IS NULL)
      AND NOT (NEW.email IS NOT DISTINCT FROM OLD.email
      AND NEW.person_id IS NOT DISTINCT FROM (SELECT p.merged_into_id FROM core_person p
      WHERE p.id = OLD.person_id)) THEN
    RAISE EXCEPTION 'core_record_handover_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_record_handover_no_update BEFORE UPDATE ON core_record_handover
  FOR EACH ROW
  EXECUTE FUNCTION core_record_handover_no_update();

-- core_record_handover_no_delete (1071)
CREATE FUNCTION core_record_handover_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_record_handover_fixed';
END
$$;
CREATE TRIGGER core_record_handover_no_delete BEFORE DELETE ON core_record_handover
  FOR EACH ROW
  EXECUTE FUNCTION core_record_handover_no_delete();

-- core_record_acceptance --------------------------------------------------------------------------

-- core_record_acceptance_new (1071)
CREATE FUNCTION core_record_acceptance_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_record_acceptance a WHERE a.id = NEW.id)
      OR NEW.erased_at IS NOT NULL THEN
    RAISE EXCEPTION 'core_record_acceptance_immutable';
  ELSIF NEW.version_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM core_agreement_version v
      JOIN core_agreement_document d ON d.id = v.document_id
      JOIN core_agreement_point p ON p.document_id = d.id AND p.point = NEW.point
      WHERE v.id = NEW.version_id AND v.document_id = NEW.document_id AND d.state = 'live'
      AND d.current_version_id IS NOT NULL
      AND v.number >= (SELECT c.number FROM core_agreement_version c
      WHERE c.id = d.current_version_id)) THEN
    RAISE EXCEPTION 'core_agreement_version_not_open';
  ELSIF NEW.channel = 'handover' AND NOT EXISTS (SELECT 1 FROM core_record_handover h
      WHERE h.id = NEW.handover_id AND h.object = NEW.object AND h.record_id = NEW.record_id
      AND h.point = NEW.point AND h.started_by = NEW.started_by AND h.ended_at IS NULL
      AND h.opened_at IS NOT NULL AND (NEW."by" != 'customer' OR h.customer_present)) THEN
    RAISE EXCEPTION 'core_record_handover_ended';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_record_acceptance_new BEFORE INSERT ON core_record_acceptance
  FOR EACH ROW
  EXECUTE FUNCTION core_record_acceptance_new();

-- core_record_acceptance_no_update (1071)
CREATE FUNCTION core_record_acceptance_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.object IS DISTINCT FROM OLD.object
      OR NEW.record_id IS DISTINCT FROM OLD.record_id OR NEW.point IS DISTINCT FROM OLD.point
      OR NEW.decision IS DISTINCT FROM OLD.decision
      OR NEW.fingerprint IS DISTINCT FROM OLD.fingerprint
      OR NEW.snapshot IS DISTINCT FROM OLD.snapshot
      OR NEW.document_id IS DISTINCT FROM OLD.document_id
      OR NEW.version_id IS DISTINCT FROM OLD.version_id OR NEW."by" IS DISTINCT FROM OLD."by"
      OR NEW.how IS DISTINCT FROM OLD.how OR NEW.channel IS DISTINCT FROM OLD.channel
      OR NEW.typed_name IS DISTINCT FROM OLD.typed_name
      OR NEW.signature IS DISTINCT FROM OLD.signature OR NEW.note IS DISTINCT FROM OLD.note
      OR NEW.handover_id IS DISTINCT FROM OLD.handover_id
      OR NEW.started_by IS DISTINCT FROM OLD.started_by
      OR NEW.recorded_by IS DISTINCT FROM OLD.recorded_by OR NEW.email IS DISTINCT FROM OLD.email
      OR NEW.accepted_at IS DISTINCT FROM OLD.accepted_at THEN
    RAISE EXCEPTION 'core_record_acceptance_immutable';
  ELSIF NOT (NEW.erased_at IS NOT DISTINCT FROM OLD.erased_at OR (OLD.erased_at IS NULL
      AND NEW.erased_at IS NOT NULL AND OLD.person_id IS NOT NULL AND NEW.person_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = OLD.person_id))) THEN
    RAISE EXCEPTION 'core_record_acceptance_immutable';
  ELSIF NOT (NEW.person_id IS NOT DISTINCT FROM OLD.person_id OR (OLD.person_id IS NOT NULL
      AND NEW.person_id IS NULL AND NEW.erased_at IS NOT NULL) OR (OLD.person_id IS NOT NULL
      AND NEW.person_id IS NOT NULL AND NEW.person_id IS NOT DISTINCT FROM (SELECT p.merged_into_id FROM core_person p
      WHERE p.id = OLD.person_id))) THEN
    RAISE EXCEPTION 'core_record_acceptance_immutable';
  ELSIF NOT (NEW.account_id IS NOT DISTINCT FROM OLD.account_id OR (NEW.account_id IS NULL
      AND NEW.erased_at IS NOT NULL)) THEN
    RAISE EXCEPTION 'core_record_acceptance_immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_record_acceptance_no_update BEFORE UPDATE ON core_record_acceptance
  FOR EACH ROW
  EXECUTE FUNCTION core_record_acceptance_no_update();

-- core_record_acceptance_no_delete (1071)
CREATE FUNCTION core_record_acceptance_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_record_acceptance_immutable';
END
$$;
CREATE TRIGGER core_record_acceptance_no_delete BEFORE DELETE ON core_record_acceptance
  FOR EACH ROW
  EXECUTE FUNCTION core_record_acceptance_no_delete();

-- core_record_copy_on_accept (1071)
CREATE FUNCTION core_record_copy_on_accept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO core_record_copy (acceptance_id, to_address, state, send_key, attempts, queued_at,
    next_at)
  VALUES (NEW.id, NEW.email, 'queued', 'agreement-copy:' || NEW.id, 0, NEW.accepted_at,
    NEW.accepted_at);
  RETURN NULL;
END
$$;
CREATE TRIGGER core_record_copy_on_accept AFTER INSERT ON core_record_acceptance
  FOR EACH ROW WHEN (NEW.email IS NOT NULL)
  EXECUTE FUNCTION core_record_copy_on_accept();

-- core_record_copy_on_erase (1071)
CREATE FUNCTION core_record_copy_on_erase() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_record_copy
  SET to_address = NULL, next_at = NULL, error = NULL, pending_action_id = NULL,
    state = CASE WHEN state IN ('sent', 'failed') THEN state ELSE 'cancelled' END
  WHERE acceptance_id = NEW.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_record_copy_on_erase AFTER UPDATE OF erased_at ON core_record_acceptance
  FOR EACH ROW WHEN (OLD.erased_at IS NULL AND NEW.erased_at IS NOT NULL)
  EXECUTE FUNCTION core_record_copy_on_erase();

-- core_record_accept_guard ------------------------------------------------------------------------

-- core_record_accept_guard_check (1071): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_record_accept_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_record_acceptance a WHERE a.id = NEW.acceptance_id) THEN
    RAISE EXCEPTION 'core_record_changed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_record_accept_guard_check BEFORE INSERT ON core_record_accept_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_record_accept_guard_check();

-- core_record_copy --------------------------------------------------------------------------------

-- core_record_copy_new (1071)
CREATE FUNCTION core_record_copy_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_record_copy c WHERE c.acceptance_id = NEW.acceptance_id) THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF NEW.state <> 'queued' OR NEW.attempts <> 0 OR NEW.sent_at IS NOT NULL
      OR NEW.next_at IS NULL OR NEW.to_address IS NULL
      OR NEW.send_key <> 'agreement-copy:' || NEW.acceptance_id THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF NOT EXISTS (
      SELECT 1 FROM core_record_acceptance a
      WHERE a.id = NEW.acceptance_id AND a.erased_at IS NULL AND a.email IS NOT NULL
        AND lower(a.email) = lower(NEW.to_address)) THEN
    RAISE EXCEPTION 'core_agreement_copy_address';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_record_copy_new BEFORE INSERT ON core_record_copy
  FOR EACH ROW
  EXECUTE FUNCTION core_record_copy_new();

-- core_record_copy_no_update (1071)
CREATE FUNCTION core_record_copy_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.acceptance_id IS DISTINCT FROM OLD.acceptance_id
      OR NEW.queued_at IS DISTINCT FROM OLD.queued_at THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF NEW.to_address IS DISTINCT FROM OLD.to_address AND NOT (NEW.to_address IS NULL
      AND EXISTS (SELECT 1 FROM core_record_acceptance a WHERE a.id = OLD.acceptance_id
      AND a.erased_at IS NOT NULL)) THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  ELSIF OLD.state = 'sent' AND NEW.state != 'sent' THEN
    RAISE EXCEPTION 'core_agreement_copy_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_record_copy_no_update BEFORE UPDATE ON core_record_copy
  FOR EACH ROW
  EXECUTE FUNCTION core_record_copy_no_update();

-- core_record_copy_no_delete (1071)
CREATE FUNCTION core_record_copy_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_copy_fixed';
END
$$;
CREATE TRIGGER core_record_copy_no_delete BEFORE DELETE ON core_record_copy
  FOR EACH ROW
  EXECUTE FUNCTION core_record_copy_no_delete();
