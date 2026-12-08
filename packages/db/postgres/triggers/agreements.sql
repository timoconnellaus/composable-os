-- The triggers of agreements: documents, versions, acceptances, copies, the desk, and records handed over and accepted,
-- ported by hand from the SQLite migrations (stage 67 step 3). Applied after baseline.sql and
-- views.sql. The conventions are in ../README.md: each function has its SQLite trigger's name, and
-- so does its trigger, but for the order prefix (<table>_<nn>_…) where two triggers on one table
-- and event can refuse one write with different codes. The number after each name is the
-- migration that made the trigger's final form.

-- core_agreement_document -------------------------------------------------------------------------

-- core_agreement_document_draft_rev (0850): a draft's revision moves one step at a time
CREATE FUNCTION core_agreement_document_draft_rev() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_agreement_draft_changed';
END
$$;
CREATE TRIGGER core_agreement_document_15_draft_rev BEFORE UPDATE OF draft_rev ON core_agreement_document
  FOR EACH ROW WHEN (NEW.draft_rev != OLD.draft_rev + 1)
  EXECUTE FUNCTION core_agreement_document_draft_rev();
