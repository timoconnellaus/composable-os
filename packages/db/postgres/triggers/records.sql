-- The triggers of records: people, organisations, tasks, users, links, activity, notes, files, devices and their guards,
-- ported by hand from the SQLite migrations (stage 67 step 3). Applied after baseline.sql and
-- views.sql. The conventions are in ../README.md: each function has its SQLite trigger's name, and
-- so does its trigger, but for the order prefix (<table>_<nn>_…) where two triggers on one table
-- and event can refuse one write with different codes. The number after each name is the
-- migration that made the trigger's final form.

-- core_person_emails ------------------------------------------------------------------------------

-- core_person_emails_live_on_insert (0003): an address added to a Person in the Trash is not live; its update fires core_person_emails_search_au, as on SQLite
CREATE FUNCTION core_person_emails_live_on_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT deleted_at FROM core_person WHERE id = NEW.person_id) IS NOT NULL THEN
    UPDATE core_person_emails SET live = false WHERE id = NEW.id;
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_person_emails_live_on_insert AFTER INSERT ON core_person_emails
  FOR EACH ROW
  EXECUTE FUNCTION core_person_emails_live_on_insert();

-- core_person_emails_search_ai (0006)
CREATE FUNCTION core_person_emails_search_ai() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'person' AND record_id = NEW.person_id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'person', p.id,
    trim(p.display_name || ' ' || coalesce(p.given_name, '') || ' ' || coalesce(p.family_name, '')),
    coalesce((SELECT string_agg(e.email, ' ') FROM core_person_emails e
        WHERE e.person_id = p.id), '')
  FROM core_person p WHERE p.id = NEW.person_id AND p.deleted_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_person_emails_search_ai AFTER INSERT ON core_person_emails
  FOR EACH ROW
  EXECUTE FUNCTION core_person_emails_search_ai();

-- core_person_emails_search_au (0006)
CREATE FUNCTION core_person_emails_search_au() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'person' AND record_id = OLD.person_id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'person', p.id,
    trim(p.display_name || ' ' || coalesce(p.given_name, '') || ' ' || coalesce(p.family_name, '')),
    coalesce((SELECT string_agg(e.email, ' ') FROM core_person_emails e
        WHERE e.person_id = p.id), '')
  FROM core_person p WHERE p.id = OLD.person_id AND p.deleted_at IS NULL;
  DELETE FROM core_search_docs WHERE object_type = 'person' AND record_id = NEW.person_id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'person', p.id,
    trim(p.display_name || ' ' || coalesce(p.given_name, '') || ' ' || coalesce(p.family_name, '')),
    coalesce((SELECT string_agg(e.email, ' ') FROM core_person_emails e
        WHERE e.person_id = p.id), '')
  FROM core_person p WHERE p.id = NEW.person_id AND p.deleted_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_person_emails_search_au AFTER UPDATE ON core_person_emails
  FOR EACH ROW
  EXECUTE FUNCTION core_person_emails_search_au();

-- core_person_emails_search_ad (0006)
CREATE FUNCTION core_person_emails_search_ad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'person' AND record_id = OLD.person_id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'person', p.id,
    trim(p.display_name || ' ' || coalesce(p.given_name, '') || ' ' || coalesce(p.family_name, '')),
    coalesce((SELECT string_agg(e.email, ' ') FROM core_person_emails e
        WHERE e.person_id = p.id), '')
  FROM core_person p WHERE p.id = OLD.person_id AND p.deleted_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_person_emails_search_ad AFTER DELETE ON core_person_emails
  FOR EACH ROW
  EXECUTE FUNCTION core_person_emails_search_ad();

-- core_person -------------------------------------------------------------------------------------

-- core_person_emails_live_on_delete (0003)
CREATE FUNCTION core_person_emails_live_on_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_person_emails SET live = (NEW.deleted_at IS NULL) WHERE person_id = NEW.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_person_emails_live_on_delete AFTER UPDATE OF deleted_at ON core_person
  FOR EACH ROW WHEN ((OLD.deleted_at IS NULL) <> (NEW.deleted_at IS NULL))
  EXECUTE FUNCTION core_person_emails_live_on_delete();

-- core_person_purge_tags (0003)
CREATE FUNCTION core_person_purge_tags() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_record_tags WHERE object_type = 'person' AND record_id = OLD.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_person_purge_tags AFTER DELETE ON core_person
  FOR EACH ROW
  EXECUTE FUNCTION core_person_purge_tags();

-- core_person_purge_links (0004)
CREATE FUNCTION core_person_purge_links() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_activity_links WHERE object_type = 'person' AND record_id = OLD.id;
  DELETE FROM core_task_links WHERE object_type = 'person' AND record_id = OLD.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_person_purge_links AFTER DELETE ON core_person
  FOR EACH ROW
  EXECUTE FUNCTION core_person_purge_links();

-- core_person_search_ai (0006): keeps core_search_docs, the words search reads, in step (group_concat is string_agg)
CREATE FUNCTION core_person_search_ai() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'person' AND record_id = NEW.id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'person', p.id,
    trim(p.display_name || ' ' || coalesce(p.given_name, '') || ' ' || coalesce(p.family_name, '')),
    coalesce((SELECT string_agg(e.email, ' ') FROM core_person_emails e
        WHERE e.person_id = p.id), '')
  FROM core_person p WHERE p.id = NEW.id AND p.deleted_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_person_search_ai AFTER INSERT ON core_person
  FOR EACH ROW
  EXECUTE FUNCTION core_person_search_ai();

-- core_person_search_au (0006)
CREATE FUNCTION core_person_search_au() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'person' AND record_id = NEW.id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'person', p.id,
    trim(p.display_name || ' ' || coalesce(p.given_name, '') || ' ' || coalesce(p.family_name, '')),
    coalesce((SELECT string_agg(e.email, ' ') FROM core_person_emails e
        WHERE e.person_id = p.id), '')
  FROM core_person p WHERE p.id = NEW.id AND p.deleted_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_person_search_au AFTER UPDATE OF display_name, given_name, family_name, deleted_at ON core_person
  FOR EACH ROW
  EXECUTE FUNCTION core_person_search_au();

-- core_person_search_ad (0006)
CREATE FUNCTION core_person_search_ad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'person' AND record_id = OLD.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_person_search_ad AFTER DELETE ON core_person
  FOR EACH ROW
  EXECUTE FUNCTION core_person_search_ad();

-- core_agreement_rev_person_trash (0851)
CREATE FUNCTION core_agreement_rev_person_trash() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_agreement_rev SET rev = rev + 1 WHERE id = 1;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_rev_person_trash AFTER UPDATE OF deleted_at, merged_into_id ON core_person
  FOR EACH ROW WHEN (NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
      OR NEW.merged_into_id IS DISTINCT FROM OLD.merged_into_id)
  EXECUTE FUNCTION core_agreement_rev_person_trash();

-- core_agreement_rev_person_delete (0851)
CREATE FUNCTION core_agreement_rev_person_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_agreement_rev SET rev = rev + 1 WHERE id = 1;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_rev_person_delete AFTER DELETE ON core_person
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_rev_person_delete();

-- core_person_no_replace (0851): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_person_no_replace() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_person p WHERE p.id = NEW.id) THEN
    RAISE EXCEPTION 'core_person_exists';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_person_no_replace BEFORE INSERT ON core_person
  FOR EACH ROW
  EXECUTE FUNCTION core_person_no_replace();

-- core_agreement_copy_person_trash (1032)
CREATE FUNCTION core_agreement_copy_person_trash() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_pending_action SET
    input = '"[erased]"', reason = '[erased]', preview = '[]',
    simulated = '{"output":null,"records":[]}',
    status_reason = CASE WHEN status = 'pending'
      THEN 'Rejected: the parent or guardian it was for is no longer linked to the child'
      ELSE status_reason END,
    decided_at = CASE WHEN status = 'pending' THEN now() ELSE decided_at END,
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
    scrub_due_at = CASE WHEN attempts > 0 THEN now() ELSE scrub_due_at END,
    scrub_owed_since = CASE WHEN attempts > 0 THEN coalesce(scrub_owed_since, now())
      ELSE scrub_owed_since END,
    to_address = NULL, next_at = NULL, error = NULL, pending_action_id = NULL,
    state = 'cancelled', guardian_ended_at = now()
  WHERE guardian_id IS NOT NULL AND state IN ('queued', 'sending', 'waiting')
    AND NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a
      JOIN core_person_link l ON l.dependant_id = a.person_id
        AND l.guardian_id = core_agreement_copy.guardian_id
        AND l.kind = 'guardian' AND l.ended_at IS NULL
      JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
      JOIN core_person d ON d.id = l.dependant_id AND d.deleted_at IS NULL
      WHERE a.id = core_agreement_copy.acceptance_id);
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_copy_person_trash AFTER UPDATE OF deleted_at ON core_person
  FOR EACH ROW WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL)
  EXECUTE FUNCTION core_agreement_copy_person_trash();

-- core_party_person_purge (1830)
CREATE FUNCTION core_party_person_purge() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_party WHERE person_id = OLD.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_party_person_purge AFTER DELETE ON core_person
  FOR EACH ROW
  EXECUTE FUNCTION core_party_person_purge();

-- core_organisation_domains -----------------------------------------------------------------------

-- core_organisation_domains_live_on_insert (0003): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_organisation_domains_live_on_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT deleted_at FROM core_organisation WHERE id = NEW.organisation_id) IS NOT NULL THEN
    UPDATE core_organisation_domains SET live = false WHERE id = NEW.id;
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_organisation_domains_live_on_insert AFTER INSERT ON core_organisation_domains
  FOR EACH ROW
  EXECUTE FUNCTION core_organisation_domains_live_on_insert();

-- core_organisation_domains_search_ai (0006)
CREATE FUNCTION core_organisation_domains_search_ai() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'organisation'
      AND record_id = NEW.organisation_id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'organisation', o.id, o.name,
    coalesce((SELECT string_agg(d.domain, ' ') FROM core_organisation_domains d
              WHERE d.organisation_id = o.id), '')
  FROM core_organisation o WHERE o.id = NEW.organisation_id AND o.deleted_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_organisation_domains_search_ai AFTER INSERT ON core_organisation_domains
  FOR EACH ROW
  EXECUTE FUNCTION core_organisation_domains_search_ai();

-- core_organisation_domains_search_au (0006)
CREATE FUNCTION core_organisation_domains_search_au() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'organisation'
      AND record_id = OLD.organisation_id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'organisation', o.id, o.name,
    coalesce((SELECT string_agg(d.domain, ' ') FROM core_organisation_domains d
              WHERE d.organisation_id = o.id), '')
  FROM core_organisation o WHERE o.id = OLD.organisation_id AND o.deleted_at IS NULL;
  DELETE FROM core_search_docs WHERE object_type = 'organisation'
      AND record_id = NEW.organisation_id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'organisation', o.id, o.name,
    coalesce((SELECT string_agg(d.domain, ' ') FROM core_organisation_domains d
              WHERE d.organisation_id = o.id), '')
  FROM core_organisation o WHERE o.id = NEW.organisation_id AND o.deleted_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_organisation_domains_search_au AFTER UPDATE ON core_organisation_domains
  FOR EACH ROW
  EXECUTE FUNCTION core_organisation_domains_search_au();

-- core_organisation_domains_search_ad (0006)
CREATE FUNCTION core_organisation_domains_search_ad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'organisation'
      AND record_id = OLD.organisation_id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'organisation', o.id, o.name,
    coalesce((SELECT string_agg(d.domain, ' ') FROM core_organisation_domains d
              WHERE d.organisation_id = o.id), '')
  FROM core_organisation o WHERE o.id = OLD.organisation_id AND o.deleted_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_organisation_domains_search_ad AFTER DELETE ON core_organisation_domains
  FOR EACH ROW
  EXECUTE FUNCTION core_organisation_domains_search_ad();

-- core_organisation -------------------------------------------------------------------------------

-- core_organisation_domains_live_on_delete (0003)
CREATE FUNCTION core_organisation_domains_live_on_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_organisation_domains SET live = (NEW.deleted_at IS NULL)
  WHERE organisation_id = NEW.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_organisation_domains_live_on_delete AFTER UPDATE OF deleted_at ON core_organisation
  FOR EACH ROW WHEN ((OLD.deleted_at IS NULL) <> (NEW.deleted_at IS NULL))
  EXECUTE FUNCTION core_organisation_domains_live_on_delete();

-- core_organisation_purge_tags (0003)
CREATE FUNCTION core_organisation_purge_tags() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_record_tags WHERE object_type = 'organisation' AND record_id = OLD.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_organisation_purge_tags AFTER DELETE ON core_organisation
  FOR EACH ROW
  EXECUTE FUNCTION core_organisation_purge_tags();

-- core_organisation_purge_links (0004)
CREATE FUNCTION core_organisation_purge_links() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_activity_links WHERE object_type = 'organisation' AND record_id = OLD.id;
  DELETE FROM core_task_links WHERE object_type = 'organisation' AND record_id = OLD.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_organisation_purge_links AFTER DELETE ON core_organisation
  FOR EACH ROW
  EXECUTE FUNCTION core_organisation_purge_links();

-- core_organisation_search_ai (0006): keeps core_search_docs, the words search reads, in step (group_concat is string_agg)
CREATE FUNCTION core_organisation_search_ai() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'organisation' AND record_id = NEW.id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'organisation', o.id, o.name,
    coalesce((SELECT string_agg(d.domain, ' ') FROM core_organisation_domains d
              WHERE d.organisation_id = o.id), '')
  FROM core_organisation o WHERE o.id = NEW.id AND o.deleted_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_organisation_search_ai AFTER INSERT ON core_organisation
  FOR EACH ROW
  EXECUTE FUNCTION core_organisation_search_ai();

-- core_organisation_search_au (0006)
CREATE FUNCTION core_organisation_search_au() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'organisation' AND record_id = NEW.id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'organisation', o.id, o.name,
    coalesce((SELECT string_agg(d.domain, ' ') FROM core_organisation_domains d
              WHERE d.organisation_id = o.id), '')
  FROM core_organisation o WHERE o.id = NEW.id AND o.deleted_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_organisation_search_au AFTER UPDATE OF name, deleted_at ON core_organisation
  FOR EACH ROW
  EXECUTE FUNCTION core_organisation_search_au();

-- core_organisation_search_ad (0006)
CREATE FUNCTION core_organisation_search_ad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'organisation' AND record_id = OLD.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_organisation_search_ad AFTER DELETE ON core_organisation
  FOR EACH ROW
  EXECUTE FUNCTION core_organisation_search_ad();

-- core_party_organisation_purge (1830)
CREATE FUNCTION core_party_organisation_purge() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_party WHERE organisation_id = OLD.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_party_organisation_purge AFTER DELETE ON core_organisation
  FOR EACH ROW
  EXECUTE FUNCTION core_party_organisation_purge();

-- core_task ---------------------------------------------------------------------------------------

-- core_task_purge_links (0004)
CREATE FUNCTION core_task_purge_links() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_activity_links WHERE object_type = 'task' AND record_id = OLD.id;
  DELETE FROM core_record_tags WHERE object_type = 'task' AND record_id = OLD.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_task_purge_links AFTER DELETE ON core_task
  FOR EACH ROW
  EXECUTE FUNCTION core_task_purge_links();

-- core_task_search_ai (0006): keeps core_search_docs, the words search reads, in step (group_concat is string_agg)
CREATE FUNCTION core_task_search_ai() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'task' AND record_id = NEW.id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'task', t.id, t.title, coalesce(t.notes, '')
  FROM core_task t WHERE t.id = NEW.id AND t.deleted_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_task_search_ai AFTER INSERT ON core_task
  FOR EACH ROW
  EXECUTE FUNCTION core_task_search_ai();

-- core_task_search_au (0006)
CREATE FUNCTION core_task_search_au() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'task' AND record_id = NEW.id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'task', t.id, t.title, coalesce(t.notes, '')
  FROM core_task t WHERE t.id = NEW.id AND t.deleted_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_task_search_au AFTER UPDATE OF title, notes, deleted_at ON core_task
  FOR EACH ROW
  EXECUTE FUNCTION core_task_search_au();

-- core_task_search_ad (0006)
CREATE FUNCTION core_task_search_ad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'task' AND record_id = OLD.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_task_search_ad AFTER DELETE ON core_task
  FOR EACH ROW
  EXECUTE FUNCTION core_task_search_ad();

-- core_user ---------------------------------------------------------------------------------------

-- core_user_first_admin (0020): the first human user is an admin (its WHEN reads the table, so it is in the function; an AFTER row trigger on Postgres counts every row of its statement, so two humans inserted by one statement into an empty table make neither an admin, where SQLite made the first: core inserts one user at a time)
CREATE FUNCTION core_user_first_admin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.kind = 'human' AND (SELECT count(*) FROM core_user WHERE kind = 'human') = 1 THEN
    UPDATE core_user SET role = 'admin' WHERE id = NEW.id;
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_user_first_admin AFTER INSERT ON core_user
  FOR EACH ROW
  EXECUTE FUNCTION core_user_first_admin();

-- core_media --------------------------------------------------------------------------------------

-- core_media_object_ad (0510): INSERT OR IGNORE is ON CONFLICT DO NOTHING
CREATE FUNCTION core_media_object_ad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO core_blob_deletion (key, queued_at)
  SELECT coalesce(OLD.key, 'stream/' || OLD.stream_uid), now()
  WHERE OLD.key IS NOT NULL OR OLD.stream_uid IS NOT NULL
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_media_object_ad AFTER DELETE ON core_media
  FOR EACH ROW
  EXECUTE FUNCTION core_media_object_ad();

-- core_media_caption_ad (0510)
CREATE FUNCTION core_media_caption_ad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_media_caption WHERE media_id = OLD.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_media_caption_ad AFTER DELETE ON core_media
  FOR EACH ROW
  EXECUTE FUNCTION core_media_caption_ad();

-- core_person_link --------------------------------------------------------------------------------

-- core_person_link_no_reverse_insert (0650)
CREATE FUNCTION core_person_link_no_reverse_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_person_link r WHERE r.guardian_id = NEW.dependant_id
      AND r.dependant_id = NEW.guardian_id AND r.kind = NEW.kind AND r.ended_at IS NULL) THEN
    RAISE EXCEPTION 'core_person_link_reverse';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_person_link_no_reverse_insert BEFORE INSERT ON core_person_link
  FOR EACH ROW WHEN (NEW.ended_at IS NULL)
  EXECUTE FUNCTION core_person_link_no_reverse_insert();

-- core_person_link_no_reverse_update (0650)
CREATE FUNCTION core_person_link_no_reverse_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_person_link r WHERE r.guardian_id = NEW.dependant_id
      AND r.dependant_id = NEW.guardian_id AND r.kind = NEW.kind AND r.ended_at IS NULL
      AND r.id != NEW.id) THEN
    RAISE EXCEPTION 'core_person_link_reverse';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_person_link_no_reverse_update BEFORE UPDATE OF guardian_id, dependant_id, ended_at ON core_person_link
  FOR EACH ROW WHEN (NEW.ended_at IS NULL)
  EXECUTE FUNCTION core_person_link_no_reverse_update();

-- core_agreement_rev_link_insert (0851): a change of guardian links moves the agreements revision the write guard reads
CREATE FUNCTION core_agreement_rev_link_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_agreement_rev SET rev = rev + 1 WHERE id = 1;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_rev_link_insert AFTER INSERT ON core_person_link
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_rev_link_insert();

-- core_agreement_rev_link_update (0851)
CREATE FUNCTION core_agreement_rev_link_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_agreement_rev SET rev = rev + 1 WHERE id = 1;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_rev_link_update AFTER UPDATE OF guardian_id, dependant_id, ended_at, kind ON core_person_link
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_rev_link_update();

-- core_agreement_rev_link_delete (0851)
CREATE FUNCTION core_agreement_rev_link_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_agreement_rev SET rev = rev + 1 WHERE id = 1;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_rev_link_delete AFTER DELETE ON core_person_link
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_rev_link_delete();

-- core_agreement_copy_link_delete (1032): a guardian no longer linked: copies to them are cancelled and their pending approvals rejected (SQLite's strftime(…, 'now') is now())
CREATE FUNCTION core_agreement_copy_link_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_pending_action SET
    input = '"[erased]"', reason = '[erased]', preview = '[]',
    simulated = '{"output":null,"records":[]}',
    status_reason = CASE WHEN status = 'pending'
      THEN 'Rejected: the parent or guardian it was for is no longer linked to the child'
      ELSE status_reason END,
    decided_at = CASE WHEN status = 'pending' THEN now() ELSE decided_at END,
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
    scrub_due_at = CASE WHEN attempts > 0 THEN now() ELSE scrub_due_at END,
    scrub_owed_since = CASE WHEN attempts > 0 THEN coalesce(scrub_owed_since, now())
      ELSE scrub_owed_since END,
    to_address = NULL, next_at = NULL, error = NULL, pending_action_id = NULL,
    state = 'cancelled', guardian_ended_at = now()
  WHERE guardian_id IS NOT NULL AND state IN ('queued', 'sending', 'waiting')
    AND NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a
      JOIN core_person_link l ON l.dependant_id = a.person_id
        AND l.guardian_id = core_agreement_copy.guardian_id
        AND l.kind = 'guardian' AND l.ended_at IS NULL
      JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
      JOIN core_person d ON d.id = l.dependant_id AND d.deleted_at IS NULL
      WHERE a.id = core_agreement_copy.acceptance_id);
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_copy_link_delete AFTER DELETE ON core_person_link
  FOR EACH ROW
  EXECUTE FUNCTION core_agreement_copy_link_delete();

-- core_agreement_copy_link_end (1032)
CREATE FUNCTION core_agreement_copy_link_end() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_pending_action SET
    input = '"[erased]"', reason = '[erased]', preview = '[]',
    simulated = '{"output":null,"records":[]}',
    status_reason = CASE WHEN status = 'pending'
      THEN 'Rejected: the parent or guardian it was for is no longer linked to the child'
      ELSE status_reason END,
    decided_at = CASE WHEN status = 'pending' THEN now() ELSE decided_at END,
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
    scrub_due_at = CASE WHEN attempts > 0 THEN now() ELSE scrub_due_at END,
    scrub_owed_since = CASE WHEN attempts > 0 THEN coalesce(scrub_owed_since, now())
      ELSE scrub_owed_since END,
    to_address = NULL, next_at = NULL, error = NULL, pending_action_id = NULL,
    state = 'cancelled', guardian_ended_at = now()
  WHERE guardian_id IS NOT NULL AND state IN ('queued', 'sending', 'waiting')
    AND NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a
      JOIN core_person_link l ON l.dependant_id = a.person_id
        AND l.guardian_id = core_agreement_copy.guardian_id
        AND l.kind = 'guardian' AND l.ended_at IS NULL
      JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
      JOIN core_person d ON d.id = l.dependant_id AND d.deleted_at IS NULL
      WHERE a.id = core_agreement_copy.acceptance_id);
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_copy_link_end AFTER UPDATE OF ended_at ON core_person_link
  FOR EACH ROW WHEN (OLD.ended_at IS NULL AND NEW.ended_at IS NOT NULL)
  EXECUTE FUNCTION core_agreement_copy_link_end();

-- core_person_link_guard --------------------------------------------------------------------------

-- core_person_link_guard_check (0650)
CREATE FUNCTION core_person_link_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_person_link l JOIN core_person d ON d.id = l.dependant_id
      AND d.deleted_at IS NULL JOIN core_person g ON g.id = l.guardian_id
      AND g.deleted_at IS NULL WHERE l.guardian_id = NEW.guardian_id
      AND l.dependant_id = NEW.dependant_id AND l.kind = 'guardian' AND l.ended_at IS NULL) THEN
    RAISE EXCEPTION 'core_person_link_not_live';
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_person_link_guard_check BEFORE INSERT ON core_person_link_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_person_link_guard_check();

-- core_extensions ---------------------------------------------------------------------------------

-- core_staff_feed_tool_removed (0814): manifest.tools is an object keyed by tool name; SQLite's LIKE is ILIKE;
-- the manifest is json (kept in its key order), so json's functions
CREATE FUNCTION core_staff_feed_tool_removed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_staff_feed
  WHERE tool ILIKE 'x.' || NEW.id || '.%'
    AND NOT EXISTS (
      SELECT 1 FROM json_object_keys(CASE WHEN json_typeof(NEW.manifest -> 'tools') = 'object'
        THEN NEW.manifest -> 'tools' END) t(key)
      WHERE core_staff_feed.tool = 'x.' || NEW.id || '.' || t.key
    );
  RETURN NULL;
END
$$;
CREATE TRIGGER core_staff_feed_tool_removed AFTER UPDATE OF manifest ON core_extensions
  FOR EACH ROW
  EXECUTE FUNCTION core_staff_feed_tool_removed();

-- core_staff_feed_extension_removed (0814): SQLite's LIKE is ILIKE
CREATE FUNCTION core_staff_feed_extension_removed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_staff_feed WHERE tool ILIKE 'x.' || OLD.id || '.%';
  RETURN NULL;
END
$$;
CREATE TRIGGER core_staff_feed_extension_removed AFTER DELETE ON core_extensions
  FOR EACH ROW
  EXECUTE FUNCTION core_staff_feed_extension_removed();

-- core_contact_choice -----------------------------------------------------------------------------

-- core_contact_choice_no_update (0913)
CREATE FUNCTION core_contact_choice_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.seq IS DISTINCT FROM OLD.seq OR NEW.id IS DISTINCT FROM OLD.id
      OR NEW.channel IS DISTINCT FROM OLD.channel OR NEW.scope IS DISTINCT FROM OLD.scope
      OR NEW.value IS DISTINCT FROM OLD.value OR NEW.at IS DISTINCT FROM OLD.at
      OR NEW.how IS DISTINCT FROM OLD.how OR NEW.by_id IS DISTINCT FROM OLD.by_id
      OR NEW.reason IS DISTINCT FROM OLD.reason OR NEW.wording IS DISTINCT FROM OLD.wording THEN
    RAISE EXCEPTION 'core_contact_choice_append_only';
  ELSIF NEW.person_id IS DISTINCT FROM OLD.person_id
      AND NEW.person_id IS DISTINCT FROM (SELECT p.merged_into_id FROM core_person p
      WHERE p.id = OLD.person_id) THEN
    RAISE EXCEPTION 'core_contact_choice_append_only';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_contact_choice_no_update BEFORE UPDATE ON core_contact_choice
  FOR EACH ROW
  EXECUTE FUNCTION core_contact_choice_no_update();

-- core_contact_choice_no_delete (0913): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_contact_choice_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_person p WHERE p.id = OLD.person_id) THEN
    RAISE EXCEPTION 'core_contact_choice_append_only';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_contact_choice_no_delete BEFORE DELETE ON core_contact_choice
  FOR EACH ROW
  EXECUTE FUNCTION core_contact_choice_no_delete();

-- core_customer_email_change ----------------------------------------------------------------------

-- core_customer_email_change_closed (0990)
CREATE FUNCTION core_customer_email_change_closed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_email_change_closed';
END
$$;
CREATE TRIGGER core_customer_email_change_closed BEFORE UPDATE ON core_customer_email_change
  FOR EACH ROW WHEN (OLD.confirmed_at IS NOT NULL OR (OLD.ended_at IS NOT NULL
      AND NOT (OLD.end_reason = 'unsent' AND NEW.ended_at IS NULL AND NEW.end_reason IS NULL
      AND NEW.confirmed_at IS NULL)))
  EXECUTE FUNCTION core_customer_email_change_closed();

-- core_intake_link --------------------------------------------------------------------------------

-- core_intake_link_insert (1010): once_days is a whole number of days before created_at
CREATE FUNCTION core_intake_link_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_intake_link WHERE id = NEW.id) THEN
    RAISE EXCEPTION 'core_intake_link_fixed';
  END IF;
  IF NEW.used_at IS NOT NULL OR NEW.submission_id IS NOT NULL OR NEW.used_by IS NOT NULL THEN
    RAISE EXCEPTION 'core_intake_link_fixed';
  END IF;
  IF NEW.record_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM core_intake_link
      WHERE form_object = NEW.form_object AND coalesce(form_id, '') = coalesce(NEW.form_id, '')
        AND person_id = NEW.person_id AND record_object = NEW.record_object
        AND record_id = NEW.record_id) THEN
    RAISE EXCEPTION 'core_intake_link_exists';
  END IF;
  IF NEW.once_days IS NOT NULL AND EXISTS (
      SELECT 1 FROM core_intake_link
      WHERE person_id = NEW.person_id AND form_object = NEW.form_object
        AND coalesce(form_id, '') = coalesce(NEW.form_id, '')
        AND created_at > NEW.created_at - make_interval(days => CAST(NEW.once_days AS int))) THEN
    RAISE EXCEPTION 'core_intake_link_once';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_intake_link_insert BEFORE INSERT ON core_intake_link
  FOR EACH ROW
  EXECUTE FUNCTION core_intake_link_insert();

-- core_intake_link_update (1010)
CREATE FUNCTION core_intake_link_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.used_at IS NOT NULL AND (NEW.used_at IS DISTINCT FROM OLD.used_at
      OR NEW.submission_id IS DISTINCT FROM OLD.submission_id
      OR NEW.used_with IS DISTINCT FROM OLD.used_with
      OR (NEW.used_by IS DISTINCT FROM OLD.used_by AND NEW.used_by IS NOT NULL)) THEN
    RAISE EXCEPTION 'core_intake_link_used';
  ELSIF OLD.used_at IS NULL AND NEW.used_at IS NOT NULL AND NEW.used_at >= OLD.expires_at THEN
    RAISE EXCEPTION 'core_intake_link_used';
  ELSIF NEW.id IS DISTINCT FROM OLD.id OR NEW.form_object IS DISTINCT FROM OLD.form_object
      OR NEW.form_id IS DISTINCT FROM OLD.form_id
      OR NEW.record_object IS DISTINCT FROM OLD.record_object
      OR NEW.record_id IS DISTINCT FROM OLD.record_id
      OR NEW.made_for IS DISTINCT FROM OLD.made_for
      OR NEW.once_days IS DISTINCT FROM OLD.once_days
      OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.expires_at > OLD.expires_at THEN
    RAISE EXCEPTION 'core_intake_link_fixed';
  ELSIF NEW.person_id IS DISTINCT FROM OLD.person_id
      AND NEW.person_id IS DISTINCT FROM (SELECT p.merged_into_id FROM core_person p
      WHERE p.id = OLD.person_id) THEN
    RAISE EXCEPTION 'core_intake_link_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_intake_link_update BEFORE UPDATE ON core_intake_link
  FOR EACH ROW
  EXECUTE FUNCTION core_intake_link_update();

-- core_intake_link_delete (1010): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_intake_link_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.used_at IS NOT NULL AND EXISTS (SELECT 1 FROM core_person p
      WHERE p.id = OLD.person_id) THEN
    RAISE EXCEPTION 'core_intake_link_fixed';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_intake_link_delete BEFORE DELETE ON core_intake_link
  FOR EACH ROW
  EXECUTE FUNCTION core_intake_link_delete();

-- core_intake_link_token --------------------------------------------------------------------------

-- core_intake_link_token_insert (1010)
CREATE FUNCTION core_intake_link_token_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_intake_link_token WHERE token_hash = NEW.token_hash) THEN
    RAISE EXCEPTION 'core_intake_link_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_intake_link_token_insert BEFORE INSERT ON core_intake_link_token
  FOR EACH ROW
  EXECUTE FUNCTION core_intake_link_token_insert();

-- core_intake_link_token_fixed (1010)
CREATE FUNCTION core_intake_link_token_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_intake_link_fixed';
END
$$;
CREATE TRIGGER core_intake_link_token_fixed BEFORE UPDATE ON core_intake_link_token
  FOR EACH ROW
  EXECUTE FUNCTION core_intake_link_token_fixed();

-- core_conversation -------------------------------------------------------------------------------

-- core_conversation_stale (1050)
CREATE FUNCTION core_conversation_stale() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_conversation_stale';
END
$$;
CREATE TRIGGER core_conversation_stale BEFORE UPDATE ON core_conversation
  FOR EACH ROW WHEN (NEW.version <> OLD.version + 1)
  EXECUTE FUNCTION core_conversation_stale();

-- core_conversation_private_search (1430)
CREATE FUNCTION core_conversation_private_search() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'activity'
    AND record_id IN (SELECT id FROM core_activity WHERE conversation_id = NEW.id);
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'activity', a.id, coalesce(a.subject, ''), coalesce(a.body, '')
  FROM core_activity a
  WHERE NEW.private_at IS NULL AND a.conversation_id = NEW.id AND a.deleted_at IS NULL
    AND a.private_to IS NULL AND a.level = 'staff';
  RETURN NULL;
END
$$;
CREATE TRIGGER core_conversation_private_search AFTER UPDATE OF private_at ON core_conversation
  FOR EACH ROW WHEN ((OLD.private_at IS NULL) <> (NEW.private_at IS NULL))
  EXECUTE FUNCTION core_conversation_private_search();

-- core_saved_reply --------------------------------------------------------------------------------

-- core_saved_reply_stale (1051)
CREATE FUNCTION core_saved_reply_stale() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_saved_reply_stale';
END
$$;
CREATE TRIGGER core_saved_reply_stale BEFORE UPDATE ON core_saved_reply
  FOR EACH ROW WHEN (NEW.version <> OLD.version + 1)
  EXECUTE FUNCTION core_saved_reply_stale();

-- core_client_guard -------------------------------------------------------------------------------

-- core_client_guard_check (1092)
CREATE FUNCTION core_client_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.clashes > 0 THEN
    RAISE EXCEPTION 'core_client_busy';
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_client_guard_check BEFORE INSERT ON core_client_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_client_guard_check();

-- core_device -------------------------------------------------------------------------------------

-- core_device_new (1130)
CREATE FUNCTION core_device_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_device d WHERE d.id = NEW.id) THEN
    RAISE EXCEPTION 'core_device_fixed';
  ELSIF NEW.claimed_at IS NOT NULL OR NEW.credential_hash IS NOT NULL
      OR NEW.previous_credential_hash IS NOT NULL OR NEW.pending_credential_hash IS NOT NULL
      OR NEW.revoked_at IS NOT NULL OR NEW.enrol_code_hash IS NULL THEN
    RAISE EXCEPTION 'core_device_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_device_new BEFORE INSERT ON core_device
  FOR EACH ROW
  EXECUTE FUNCTION core_device_new();

-- core_device_no_update (1130, 1630: a screen stays a screen, and nothing else becomes one)
CREATE FUNCTION core_device_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.enrolled_by IS DISTINCT FROM OLD.enrolled_by
      OR NEW.enrolled_at IS DISTINCT FROM OLD.enrolled_at
      OR NEW.enrol_expires_at IS DISTINCT FROM OLD.enrol_expires_at THEN
    RAISE EXCEPTION 'core_device_fixed';
  ELSIF OLD.claimed_at IS NOT NULL AND NEW.claimed_at IS DISTINCT FROM OLD.claimed_at THEN
    RAISE EXCEPTION 'core_device_fixed';
  ELSIF NEW.enrol_code_hash IS NOT NULL AND NEW.enrol_code_hash IS DISTINCT FROM OLD.enrol_code_hash THEN
    RAISE EXCEPTION 'core_device_fixed';
  ELSIF OLD.revoked_at IS NOT NULL AND (NEW.revoked_at IS DISTINCT FROM OLD.revoked_at
      OR NEW.revoke_reason IS DISTINCT FROM OLD.revoke_reason
      OR NEW.revoked_by IS DISTINCT FROM OLD.revoked_by OR NEW.credential_hash IS NOT NULL
      OR NEW.previous_credential_hash IS NOT NULL OR NEW.pending_credential_hash IS NOT NULL
      OR NEW.enrol_code_hash IS NOT NULL) THEN
    RAISE EXCEPTION 'core_device_fixed';
  ELSIF (OLD.use = 'screen') IS DISTINCT FROM (NEW.use = 'screen') THEN
    RAISE EXCEPTION 'core_device_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_device_no_update BEFORE UPDATE ON core_device
  FOR EACH ROW
  EXECUTE FUNCTION core_device_no_update();

-- core_device_no_delete (1130)
CREATE FUNCTION core_device_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_device_fixed';
END
$$;
CREATE TRIGGER core_device_no_delete BEFORE DELETE ON core_device
  FOR EACH ROW
  EXECUTE FUNCTION core_device_no_delete();

-- core_device_revoked_ends_sessions (1130)
CREATE FUNCTION core_device_revoked_ends_sessions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_agreement_desk_session
  SET ended_at = NEW.revoked_at, end_reason = 'revoked', code_hash = NULL, token_hash = NULL
  WHERE ended_at IS NULL AND (device_id = NEW.id OR claimed_device_id = NEW.id);
  RETURN NULL;
END
$$;
CREATE TRIGGER core_device_revoked_ends_sessions AFTER UPDATE OF revoked_at ON core_device
  FOR EACH ROW WHEN (OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL)
  EXECUTE FUNCTION core_device_revoked_ends_sessions();

-- core_device_use_changed_ends_sessions (1130)
CREATE FUNCTION core_device_use_changed_ends_sessions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_agreement_desk_session
  SET ended_at = now(), end_reason = 'device_changed', code_hash = NULL, token_hash = NULL
  WHERE ended_at IS NULL AND (device_id = NEW.id OR claimed_device_id = NEW.id);
  RETURN NULL;
END
$$;
CREATE TRIGGER core_device_use_changed_ends_sessions AFTER UPDATE OF use, role ON core_device
  FOR EACH ROW WHEN (NEW.use IS DISTINCT FROM OLD.use OR NEW.role IS DISTINCT FROM OLD.role)
  EXECUTE FUNCTION core_device_use_changed_ends_sessions();

-- core_device_guard -------------------------------------------------------------------------------

-- core_device_guard_check (1130)
CREATE FUNCTION core_device_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_device d WHERE d.id = NEW.device_id
      AND d.credential_hash = NEW.credential_hash AND d.revoked_at IS NULL) THEN
    RAISE EXCEPTION 'core_device_claim_lost';
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_device_guard_check BEFORE INSERT ON core_device_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_device_guard_check();

-- core_screen_pairing -----------------------------------------------------------------------------

-- core_screen_pairing_once (1630): paired once, the device it made never changes.
CREATE FUNCTION core_screen_pairing_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_screen_pairing_used';
END
$$;
CREATE TRIGGER core_screen_pairing_once BEFORE UPDATE ON core_screen_pairing
  FOR EACH ROW WHEN (OLD.device_id IS NOT NULL)
  EXECUTE FUNCTION core_screen_pairing_once();

-- core_birthday_guard -----------------------------------------------------------------------------

-- core_birthday_guard_check (1171)
CREATE FUNCTION core_birthday_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_person p WHERE p.id = NEW.person_id
      AND p.birth_day IS NOT DISTINCT FROM NEW.birth_day
      AND p.birth_month IS NOT DISTINCT FROM NEW.birth_month) THEN
    RAISE EXCEPTION 'core_birthday_changed';
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_birthday_guard_check BEFORE INSERT ON core_birthday_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_birthday_guard_check();

-- core_note_guard ---------------------------------------------------------------------------------

-- core_note_guard_check (1230)
CREATE FUNCTION core_note_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.actual != NEW.expected THEN
    RAISE EXCEPTION 'core_note_changed';
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_note_guard_check BEFORE INSERT ON core_note_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_note_guard_check();

-- core_note_kind ----------------------------------------------------------------------------------

-- core_note_kind_note_insert (1232): the default kind's sections are never required; a section is required when its JSON says true (or 1, as SQLite read true). Its WHEN reads the JSON, so it is in the function
CREATE FUNCTION core_note_kind_note_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.key IS NOT DISTINCT FROM 'note' AND EXISTS (
      SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(NEW.sections) = 'array'
        THEN NEW.sections END) s
      WHERE s.value -> 'required' IN ('true'::jsonb, '1'::jsonb)) THEN
    RAISE EXCEPTION 'core_note_kind_default';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_note_kind_note_insert BEFORE INSERT ON core_note_kind
  FOR EACH ROW
  EXECUTE FUNCTION core_note_kind_note_insert();

-- core_note_kind_note_update (1232)
CREATE FUNCTION core_note_kind_note_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.key IS NOT DISTINCT FROM 'note' AND EXISTS (
      SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(NEW.sections) = 'array'
        THEN NEW.sections END) s
      WHERE s.value -> 'required' IN ('true'::jsonb, '1'::jsonb)) THEN
    RAISE EXCEPTION 'core_note_kind_default';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_note_kind_note_update BEFORE UPDATE OF sections, key ON core_note_kind
  FOR EACH ROW
  EXECUTE FUNCTION core_note_kind_note_update();

-- core_record_file --------------------------------------------------------------------------------

-- core_record_file_ad (1233)
CREATE FUNCTION core_record_file_ad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO core_blob_deletion (key, queued_at) VALUES (OLD.key, now())
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_record_file_ad AFTER DELETE ON core_record_file
  FOR EACH ROW
  EXECUTE FUNCTION core_record_file_ad();

-- core_record_file_fixed (1233)
CREATE FUNCTION core_record_file_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_record_file_fixed';
END
$$;
CREATE TRIGGER core_record_file_fixed BEFORE UPDATE ON core_record_file
  FOR EACH ROW WHEN (OLD.note_id IS NOT NULL)
  EXECUTE FUNCTION core_record_file_fixed();

-- core_record_file_guard --------------------------------------------------------------------------

-- core_record_file_guard_check (1233): stores nothing: a guard that holds is dropped (RAISE(IGNORE)), one that fails raises its rule
CREATE FUNCTION core_record_file_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.ok THEN
    RETURN NULL;
  ELSIF NEW.rule = 'cap' THEN
    RAISE EXCEPTION 'core_file_cap';
  ELSIF NEW.rule = 'note' THEN
    RAISE EXCEPTION 'core_file_note_full';
  ELSIF NEW.rule = 'attach' THEN
    RAISE EXCEPTION 'core_file_changed';
  ELSE
    RAISE EXCEPTION 'core_file_staged_full';
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_record_file_guard_check BEFORE INSERT ON core_record_file_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_record_file_guard_check();

-- core_location -----------------------------------------------------------------------------------

-- core_location_last_open (1390): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_location_last_open() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.state = 'open' AND NEW.state <> 'open' AND NOT EXISTS (SELECT 1 FROM core_location
      WHERE state = 'open' AND id <> OLD.id) THEN
    RAISE EXCEPTION 'core_location_last_open';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_location_11_last_open BEFORE UPDATE OF state ON core_location
  FOR EACH ROW
  EXECUTE FUNCTION core_location_last_open();

-- core_location_main_kept (1390)
CREATE FUNCTION core_location_main_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_location_main_kept';
END
$$;
CREATE TRIGGER core_location_10_main_kept BEFORE UPDATE OF main ON core_location
  FOR EACH ROW WHEN (OLD.main <> NEW.main)
  EXECUTE FUNCTION core_location_main_kept();

-- core_load_guard ---------------------------------------------------------------------------------

-- core_load_guard_check (1413)
CREATE FUNCTION core_load_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT version FROM core_outside_version) IS DISTINCT FROM NEW.expected THEN
    RAISE EXCEPTION 'core_outside_stale';
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_load_guard_check BEFORE INSERT ON core_load_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_load_guard_check();

-- core_activity -----------------------------------------------------------------------------------

-- core_activity_search_ai (1430): keeps core_search_docs, the words search reads, in step (group_concat is string_agg)
CREATE FUNCTION core_activity_search_ai() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'activity' AND record_id = NEW.id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'activity', a.id, coalesce(a.subject, ''), coalesce(a.body, '')
  FROM core_activity a
  WHERE a.id = NEW.id AND a.deleted_at IS NULL AND a.private_to IS NULL AND a.level = 'staff'
    AND (a.conversation_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM core_conversation c
      WHERE c.id = a.conversation_id AND c.private_at IS NOT NULL));
  RETURN NULL;
END
$$;
CREATE TRIGGER core_activity_search_ai AFTER INSERT ON core_activity
  FOR EACH ROW
  EXECUTE FUNCTION core_activity_search_ai();

-- core_activity_search_au (1430)
CREATE FUNCTION core_activity_search_au() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'activity' AND record_id = NEW.id;
  INSERT INTO core_search_docs (object_type, record_id, title, body)
  SELECT 'activity', a.id, coalesce(a.subject, ''), coalesce(a.body, '')
  FROM core_activity a
  WHERE a.id = NEW.id AND a.deleted_at IS NULL AND a.private_to IS NULL AND a.level = 'staff'
    AND (a.conversation_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM core_conversation c
      WHERE c.id = a.conversation_id AND c.private_at IS NOT NULL));
  RETURN NULL;
END
$$;
CREATE TRIGGER core_activity_search_au AFTER UPDATE OF subject, body, deleted_at, private_to, level ON core_activity
  FOR EACH ROW
  EXECUTE FUNCTION core_activity_search_au();

-- core_activity_search_ad (1430)
CREATE FUNCTION core_activity_search_ad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_search_docs WHERE object_type = 'activity' AND record_id = OLD.id;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_activity_search_ad AFTER DELETE ON core_activity
  FOR EACH ROW
  EXECUTE FUNCTION core_activity_search_ad();

-- core_activity_body_ad (1430)
CREATE FUNCTION core_activity_body_ad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO core_blob_deletion (key, queued_at) VALUES (OLD.body_ref, now())
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_activity_body_ad AFTER DELETE ON core_activity
  FOR EACH ROW WHEN (OLD.body_ref IS NOT NULL)
  EXECUTE FUNCTION core_activity_body_ad();

-- core_activity_body_au (1430)
CREATE FUNCTION core_activity_body_au() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO core_blob_deletion (key, queued_at) VALUES (OLD.body_ref, now())
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_activity_body_au AFTER UPDATE OF body_ref ON core_activity
  FOR EACH ROW WHEN (OLD.body_ref IS NOT NULL AND (NEW.body_ref IS NULL
      OR NEW.body_ref <> OLD.body_ref))
  EXECUTE FUNCTION core_activity_body_au();

-- core_activity_level_note_insert (1430)
CREATE FUNCTION core_activity_level_note_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_activity_level_not_note';
END
$$;
CREATE TRIGGER core_activity_11_level_note_insert BEFORE INSERT ON core_activity
  FOR EACH ROW WHEN (NEW.level != 'staff' AND NEW.type != 'note')
  EXECUTE FUNCTION core_activity_level_note_insert();

-- core_activity_level_note_update (1430)
CREATE FUNCTION core_activity_level_note_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_activity_level_not_note';
END
$$;
CREATE TRIGGER core_activity_11_level_note_update BEFORE UPDATE OF level, type ON core_activity
  FOR EACH ROW WHEN (NEW.level != 'staff' AND NEW.type != 'note')
  EXECUTE FUNCTION core_activity_level_note_update();

-- core_activity_kind_insert (1430)
CREATE FUNCTION core_activity_kind_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.type != 'note' THEN
    RAISE EXCEPTION 'core_activity_kind_not_note';
  ELSIF NOT EXISTS (SELECT 1 FROM core_note_kind k WHERE k.id = NEW.kind_id) THEN
    RAISE EXCEPTION 'core_activity_kind_unknown';
  ELSIF (CASE NEW.level WHEN 'staff' THEN 0 WHEN 'coaches' THEN 1
      ELSE 2 END) < (SELECT CASE k.lowest_level WHEN 'staff' THEN 0 WHEN 'coaches' THEN 1
      ELSE 2 END FROM core_note_kind k WHERE k.id = NEW.kind_id) THEN
    RAISE EXCEPTION 'core_note_below_kind';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_activity_10_kind_insert BEFORE INSERT ON core_activity
  FOR EACH ROW WHEN (NEW.kind_id IS NOT NULL)
  EXECUTE FUNCTION core_activity_kind_insert();

-- core_activity_kind_update (1430)
CREATE FUNCTION core_activity_kind_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.type != 'note' THEN
    RAISE EXCEPTION 'core_activity_kind_not_note';
  ELSIF NOT EXISTS (SELECT 1 FROM core_note_kind k WHERE k.id = NEW.kind_id) THEN
    RAISE EXCEPTION 'core_activity_kind_unknown';
  ELSIF (CASE NEW.level WHEN 'staff' THEN 0 WHEN 'coaches' THEN 1
      ELSE 2 END) < (SELECT CASE k.lowest_level WHEN 'staff' THEN 0 WHEN 'coaches' THEN 1
      ELSE 2 END FROM core_note_kind k WHERE k.id = NEW.kind_id) THEN
    RAISE EXCEPTION 'core_note_below_kind';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_activity_10_kind_update BEFORE UPDATE OF kind_id, level, type ON core_activity
  FOR EACH ROW WHEN (NEW.kind_id IS NOT NULL)
  EXECUTE FUNCTION core_activity_kind_update();
