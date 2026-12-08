-- Migration 1910: kept rows can no longer be replaced (COS-48, GitHub issue #269).
--
-- D1 runs with recursive triggers off, so the rows a REPLACE deletes (INSERT OR REPLACE, REPLACE,
-- UPDATE OR REPLACE) fire no delete trigger. A table whose "never changed or deleted" rule rests on
-- update and delete triggers alone could therefore be overwritten by a raw statement over an
-- existing key. Migration 0850 closed this for agreement versions; this does the same for every
-- core table that still lacked it: a BEFORE INSERT trigger refusing a key that already exists
-- (a REPLACE and an upsert are inserts first), raising the code the table's delete trigger raises.
-- Where the table keeps only some rows (a host payment, a recorded refund), only those are refused.
--
-- The host never inserts a key that is there already (its ids are new), so nothing it does can
-- fail on these. `packages/db/test/insert-guards.test.ts` checks every core table with an
-- update or delete abort-trigger has such a guard, or a reason on its allowlist.

CREATE TRIGGER core_audit_new
BEFORE INSERT ON core_audit
WHEN EXISTS (SELECT 1 FROM core_audit a WHERE a.id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'core_audit is append-only');
END;

CREATE TRIGGER core_audit_changes_new
BEFORE INSERT ON core_audit_changes
WHEN EXISTS (SELECT 1 FROM core_audit_changes c WHERE c.id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'core_audit_changes is append-only');
END;

CREATE TRIGGER core_audit_redactions_new
BEFORE INSERT ON core_audit_redactions
WHEN EXISTS (SELECT 1 FROM core_audit_redactions r WHERE r.id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'core_audit_redactions is append-only');
END;

-- Beside core_audit_purges_check (migration 0061), which still refuses a cutoff inside the
-- retention window.
CREATE TRIGGER core_audit_purges_new
BEFORE INSERT ON core_audit_purges
WHEN EXISTS (SELECT 1 FROM core_audit_purges p WHERE p.id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'core_audit_purges is append-only');
END;

-- An offer is changed only through its version (0532); it is never written over, and its id never
-- changes (an UPDATE OR REPLACE onto another offer's id would delete that offer).
CREATE TRIGGER core_subscription_offer_new
BEFORE INSERT ON core_subscription_offer
WHEN EXISTS (SELECT 1 FROM core_subscription_offer o WHERE o.id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'core_subscription_offer_fixed');
END;

CREATE TRIGGER core_subscription_offer_id_fixed
BEFORE UPDATE OF id ON core_subscription_offer
WHEN NEW.id IS NOT OLD.id
BEGIN
  SELECT RAISE(ABORT, 'core_subscription_offer_fixed');
END;

CREATE TRIGGER core_discount_use_new
BEFORE INSERT ON core_discount_use
WHEN EXISTS (SELECT 1 FROM core_discount_use u WHERE u.id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'core_discount_use_kept');
END;

-- Keyed by `seq`, and its `id` is unique too: a REPLACE on either would delete a choice.
CREATE TRIGGER core_contact_choice_new
BEFORE INSERT ON core_contact_choice
WHEN EXISTS (SELECT 1 FROM core_contact_choice c WHERE c.seq = NEW.seq OR c.id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'core_contact_choice_append_only');
END;

-- A version's file never changes: neither its key nor the same path in another case (the folded
-- index) is written over.
CREATE TRIGGER core_screen_version_file_new
BEFORE INSERT ON core_screen_version_file
WHEN EXISTS (SELECT 1 FROM core_screen_version_file f
  WHERE f.version_id = NEW.version_id AND (f.path = NEW.path OR lower(f.path) = lower(NEW.path)))
BEGIN
  SELECT RAISE(ABORT, 'core_screen_version_sealed');
END;

-- The host's own payments are kept (core_order_payment_host_kept); a provider's are not.
CREATE TRIGGER core_order_payment_host_new
BEFORE INSERT ON core_order_payment
WHEN EXISTS (SELECT 1 FROM core_order_payment p
  WHERE p.provider = NEW.provider AND p.event_id = NEW.event_id AND p.provider = 'host')
BEGIN
  SELECT RAISE(ABORT, 'core_order_payment_kept');
END;

-- A refund the host recorded is kept (core_order_refund_recorded_kept); a provider's is not.
CREATE TRIGGER core_order_refund_recorded_new
BEFORE INSERT ON core_order_refund
WHEN EXISTS (SELECT 1 FROM core_order_refund r WHERE r.id = NEW.id AND r.method <> 'provider')
BEGIN
  SELECT RAISE(ABORT, 'core_order_refund_kept');
END;

-- Guarded: migrations land out of order (docs/parallel-work.md).
UPDATE core_meta SET value = '1910'
  WHERE key = 'schema_version' AND CAST(value AS INTEGER) < 1910;
