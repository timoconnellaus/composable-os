-- The triggers of selling: stock, orders, payments, refunds, discounts, quotes, invoices and credit notes,
-- ported by hand from the SQLite migrations (stage 67 step 3). Applied after baseline.sql and
-- views.sql. The conventions are in ../README.md: each function has its SQLite trigger's name, and
-- so does its trigger, but for the order prefix (<table>_<nn>_…) where two triggers on one table
-- and event can refuse one write with different codes. The number after each name is the
-- migration that made the trigger's final form.

-- core_stock_movement -----------------------------------------------------------------------------

-- core_stock_movement_new (0930): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_stock_movement_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_stock_movement m WHERE m.id = NEW.id) THEN
    RAISE EXCEPTION 'core_stock_movement_immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_stock_movement_11_new BEFORE INSERT ON core_stock_movement
  FOR EACH ROW
  EXECUTE FUNCTION core_stock_movement_new();

-- core_stock_opening_once (0930): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_stock_opening_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.kind = 'opening' AND EXISTS (SELECT 1 FROM core_stock_movement m
      WHERE m.object_type = NEW.object_type AND m.record_id = NEW.record_id
      AND m.kind = 'opening') THEN
    RAISE EXCEPTION 'core_stock_opening_exists';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_stock_movement_10_stock_opening_once BEFORE INSERT ON core_stock_movement
  FOR EACH ROW
  EXECUTE FUNCTION core_stock_opening_once();

-- core_stock_movement_no_update (0930)
CREATE FUNCTION core_stock_movement_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_stock_movement_immutable';
END
$$;
CREATE TRIGGER core_stock_movement_no_update BEFORE UPDATE ON core_stock_movement
  FOR EACH ROW
  EXECUTE FUNCTION core_stock_movement_no_update();

-- core_stock_movement_no_delete (0930)
CREATE FUNCTION core_stock_movement_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_stock_movement_immutable';
END
$$;
CREATE TRIGGER core_stock_movement_no_delete BEFORE DELETE ON core_stock_movement
  FOR EACH ROW
  EXECUTE FUNCTION core_stock_movement_no_delete();

-- core_order --------------------------------------------------------------------------------------

-- core_order_channel_fixed (0932)
CREATE FUNCTION core_order_channel_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_channel_fixed';
END
$$;
CREATE TRIGGER core_order_15_channel_fixed BEFORE UPDATE OF channel ON core_order
  FOR EACH ROW WHEN (NEW.channel IS DISTINCT FROM OLD.channel)
  EXECUTE FUNCTION core_order_channel_fixed();

-- core_order_total_checkout_open (0951): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_order_total_checkout_open() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.total IS DISTINCT FROM OLD.total AND EXISTS (SELECT 1 FROM core_order_checkout
      WHERE order_id = NEW.id) THEN
    RAISE EXCEPTION 'core_order_checkout_open';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_order_14_total_checkout_open BEFORE UPDATE OF total ON core_order
  FOR EACH ROW
  EXECUTE FUNCTION core_order_total_checkout_open();

-- core_order_invoice_new (1031): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_order_invoice_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.invoice_id IS NOT NULL AND (NEW.expires_at IS NOT NULL
      OR NOT EXISTS (SELECT 1 FROM core_invoice i WHERE i.id = NEW.invoice_id
      AND i.order_id = NEW.id AND i.state = 'issued' AND i.total = NEW.total
      AND i.currency = NEW.currency)) THEN
    RAISE EXCEPTION 'core_order_invoice';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_order_invoice_new BEFORE INSERT ON core_order
  FOR EACH ROW
  EXECUTE FUNCTION core_order_invoice_new();

-- core_order_invoice_fixed (1031)
CREATE FUNCTION core_order_invoice_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_invoice';
END
$$;
CREATE TRIGGER core_order_13_invoice_fixed BEFORE UPDATE OF invoice_id, total, discount, credited, paid, expires_at, currency ON core_order
  FOR EACH ROW WHEN (NEW.invoice_id IS DISTINCT FROM OLD.invoice_id
      OR (OLD.invoice_id IS NOT NULL AND (NEW.total IS DISTINCT FROM OLD.total
      OR NEW.discount IS DISTINCT FROM OLD.discount OR NEW.expires_at IS NOT NULL
      OR NEW.currency IS DISTINCT FROM OLD.currency)) OR NEW.credited < OLD.credited
      OR (NEW.credited > 0 AND NEW.invoice_id IS NULL) OR NEW.paid + NEW.credited > NEW.total)
  EXECUTE FUNCTION core_order_invoice_fixed();

-- core_order_invoice_tax (1031): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_order_invoice_tax() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.invoice_id IS NOT NULL AND (NEW.tax_amount IS DISTINCT FROM (SELECT coalesce(sum(p.tax_amount), 0) FROM core_order_payment p
      WHERE p.order_id = NEW.id AND p.outcome = 'applied'
      AND NOT EXISTS (SELECT 1 FROM core_order_payment q WHERE q.order_id = p.order_id
      AND q.reverses = p.event_id)) OR NEW.tax_refunded IS DISTINCT FROM (SELECT coalesce(sum(r.tax_amount), 0) FROM core_order_refund r
      WHERE r.order_id = NEW.id AND r.status = 'confirmed')) THEN
    RAISE EXCEPTION 'core_order_invoice';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_order_12_invoice_tax BEFORE UPDATE OF tax_amount, tax_refunded ON core_order
  FOR EACH ROW
  EXECUTE FUNCTION core_order_invoice_tax();

-- core_order_invoice_kept (1031)
CREATE FUNCTION core_order_invoice_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_invoice';
END
$$;
CREATE TRIGGER core_order_invoice_kept BEFORE DELETE ON core_order
  FOR EACH ROW WHEN (OLD.invoice_id IS NOT NULL)
  EXECUTE FUNCTION core_order_invoice_kept();

-- core_order_invoice_replaced (1031): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_order_invoice_replaced() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_order o WHERE o.id = NEW.id AND o.invoice_id IS NOT NULL) THEN
    RAISE EXCEPTION 'core_order_invoice';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_order_invoice_replaced BEFORE INSERT ON core_order
  FOR EACH ROW
  EXECUTE FUNCTION core_order_invoice_replaced();

-- core_order_unpaid_again (1031)
CREATE FUNCTION core_order_unpaid_again() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_invoice';
END
$$;
CREATE TRIGGER core_order_11_unpaid_again BEFORE UPDATE OF state ON core_order
  FOR EACH ROW WHEN (NEW.state = 'pending' AND OLD.state IN ('paid', 'part_paid')
      AND OLD.invoice_id IS NULL)
  EXECUTE FUNCTION core_order_unpaid_again();

-- core_order_stale (1031)
CREATE FUNCTION core_order_stale() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_stale';
END
$$;
CREATE TRIGGER core_order_10_stale BEFORE UPDATE OF state, paid, refunded, total, discount, deposit, balance_due_at, tax_amount, tax_refunded, credited ON core_order
  FOR EACH ROW WHEN (NEW.version <> OLD.version + 1)
  EXECUTE FUNCTION core_order_stale();

-- core_agreement_guest_settle_order (1032): a guest's acceptance takes the Person of the order once it is paid
CREATE FUNCTION core_agreement_guest_settle_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_agreement_acceptance SET person_id = NEW.person_id
  WHERE order_id = NEW.id AND "by" = 'guest' AND person_id IS NULL AND erased_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_guest_settle_order AFTER UPDATE OF paid, person_id ON core_order
  FOR EACH ROW WHEN (NEW.person_id IS NOT NULL AND NEW.paid > 0)
  EXECUTE FUNCTION core_agreement_guest_settle_order();

-- core_agreement_guest_unpaid (1032): a guest's acceptance of an order never paid goes, with its answers and signature
CREATE FUNCTION core_agreement_guest_unpaid() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM core_agreement_answer WHERE acceptance_id IN (
    SELECT id FROM core_agreement_acceptance
    WHERE order_id = NEW.id AND "by" = 'guest' AND person_id IS NULL AND erased_at IS NULL);
  DELETE FROM core_agreement_signature WHERE acceptance_id IN (
    SELECT id FROM core_agreement_acceptance
    WHERE order_id = NEW.id AND "by" = 'guest' AND person_id IS NULL AND erased_at IS NULL);
  DELETE FROM core_agreement_acceptance
  WHERE order_id = NEW.id AND "by" = 'guest' AND person_id IS NULL AND erased_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_guest_unpaid AFTER UPDATE OF state ON core_order
  FOR EACH ROW WHEN (NEW.state IN ('expired', 'cancelled') AND NEW.paid = 0)
  EXECUTE FUNCTION core_agreement_guest_unpaid();

-- core_order_delivery -----------------------------------------------------------------------------

-- core_order_delivery_fixed (0932)
CREATE FUNCTION core_order_delivery_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_delivery_fixed';
END
$$;
CREATE TRIGGER core_order_delivery_fixed BEFORE UPDATE ON core_order_delivery
  FOR EACH ROW WHEN (NEW.order_id IS DISTINCT FROM OLD.order_id
      OR NEW.line_id IS DISTINCT FROM OLD.line_id OR NEW.kind IS DISTINCT FROM OLD.kind
      OR NEW.created_at IS DISTINCT FROM OLD.created_at OR OLD.erased_at IS NOT NULL
      OR NEW.erased_at IS NULL OR NEW.name IS NOT NULL OR NEW.line1 IS NOT NULL
      OR NEW.line2 IS NOT NULL OR NEW.city IS NOT NULL OR NEW.region IS NOT NULL
      OR NEW.postcode IS NOT NULL OR NEW.country IS NOT NULL)
  EXECUTE FUNCTION core_order_delivery_fixed();

-- core_order_delivery_once (0932): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_order_delivery_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_order_delivery WHERE order_id = NEW.order_id
      OR line_id = NEW.line_id) THEN
    RAISE EXCEPTION 'core_order_delivery_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_order_delivery_once BEFORE INSERT ON core_order_delivery
  FOR EACH ROW
  EXECUTE FUNCTION core_order_delivery_once();

-- core_order_delivery_kept (0932)
CREATE FUNCTION core_order_delivery_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_delivery_kept';
END
$$;
CREATE TRIGGER core_order_delivery_kept BEFORE DELETE ON core_order_delivery
  FOR EACH ROW
  EXECUTE FUNCTION core_order_delivery_kept();

-- core_order_checkout -----------------------------------------------------------------------------

-- core_order_checkout_amount (0951): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_order_checkout_amount() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.kind = 'full' AND NEW.amount IS DISTINCT FROM (SELECT total FROM core_order
      WHERE id = NEW.order_id)) OR (NEW.kind = 'deposit'
      AND NEW.amount IS DISTINCT FROM (SELECT CASE WHEN deposit < total
      THEN deposit END FROM core_order WHERE id = NEW.order_id)) THEN
    RAISE EXCEPTION 'core_order_checkout_stale';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_order_checkout_amount BEFORE INSERT ON core_order_checkout
  FOR EACH ROW
  EXECUTE FUNCTION core_order_checkout_amount();

-- core_order_payment ------------------------------------------------------------------------------

-- core_order_payment_method (0952)
CREATE FUNCTION core_order_payment_method() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_payment_method';
END
$$;
CREATE TRIGGER core_order_payment_14_method BEFORE INSERT ON core_order_payment
  FOR EACH ROW WHEN ((NEW.method = 'provider') = (NEW.provider = 'host')
      OR (NEW.method <> 'provider' AND NEW.outcome <> 'applied') OR (NEW.method <> 'recorded'
      AND (NEW.recorded_kind IS NOT NULL OR NEW.recorded_by IS NOT NULL
      OR NEW.reverses IS NOT NULL)))
  EXECUTE FUNCTION core_order_payment_method();

-- core_order_payment_recorded (0952)
CREATE FUNCTION core_order_payment_recorded() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_payment_recorded';
END
$$;
CREATE TRIGGER core_order_payment_13_recorded BEFORE INSERT ON core_order_payment
  FOR EACH ROW WHEN (NEW.method = 'recorded' AND (NEW.recorded_by IS NULL
      OR NEW.recorded_kind IS NULL OR NEW.received_on IS NULL))
  EXECUTE FUNCTION core_order_payment_recorded();

-- core_order_payment_ledger (0952)
CREATE FUNCTION core_order_payment_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_payment_ledger';
END
$$;
CREATE TRIGGER core_order_payment_12_ledger BEFORE INSERT ON core_order_payment
  FOR EACH ROW WHEN (NEW.method IN ('voucher', 'stored_value'))
  EXECUTE FUNCTION core_order_payment_ledger();

-- core_order_payment_amount (0952)
CREATE FUNCTION core_order_payment_amount() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_payment_amount';
END
$$;
CREATE TRIGGER core_order_payment_11_amount BEFORE INSERT ON core_order_payment
  FOR EACH ROW WHEN (NEW.provider = 'host' AND NEW.reverses IS NULL AND NEW.amount <= 0)
  EXECUTE FUNCTION core_order_payment_amount();

-- core_order_payment_reversal (0952): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_order_payment_reversal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.reverses IS NOT NULL AND (NEW.reason IS NULL
      OR NOT EXISTS (SELECT 1 FROM core_order_payment p WHERE p.provider = 'host'
      AND p.event_id = NEW.reverses AND p.order_id = NEW.order_id AND p.method = 'recorded'
      AND p.outcome = 'applied' AND p.reverses IS NULL AND p.amount = - NEW.amount
      AND p.currency = NEW.currency)) THEN
    RAISE EXCEPTION 'core_order_payment_reversal';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_order_payment_10_reversal BEFORE INSERT ON core_order_payment
  FOR EACH ROW
  EXECUTE FUNCTION core_order_payment_reversal();

-- core_order_payment_host_fixed (0952)
CREATE FUNCTION core_order_payment_host_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_payment_fixed';
END
$$;
CREATE TRIGGER core_order_payment_host_fixed BEFORE UPDATE ON core_order_payment
  FOR EACH ROW WHEN (OLD.provider = 'host' AND (NEW.provider IS DISTINCT FROM OLD.provider
      OR NEW.event_id IS DISTINCT FROM OLD.event_id OR NEW.order_id IS DISTINCT FROM OLD.order_id
      OR NEW.amount IS DISTINCT FROM OLD.amount OR NEW.currency IS DISTINCT FROM OLD.currency
      OR NEW.outcome IS DISTINCT FROM OLD.outcome
      OR NEW.payment_ref IS DISTINCT FROM OLD.payment_ref
      OR NEW.method IS DISTINCT FROM OLD.method
      OR NEW.recorded_kind IS DISTINCT FROM OLD.recorded_kind
      OR NEW.recorded_by IS DISTINCT FROM OLD.recorded_by
      OR NEW.received_on IS DISTINCT FROM OLD.received_on
      OR NEW.voucher_id IS DISTINCT FROM OLD.voucher_id
      OR NEW.stored_value_id IS DISTINCT FROM OLD.stored_value_id
      OR NEW.reverses IS DISTINCT FROM OLD.reverses
      OR (NEW.reference IS DISTINCT FROM OLD.reference AND NEW.reference IS NOT NULL)
      OR (NEW.reason IS DISTINCT FROM OLD.reason AND NEW.reason IS NOT NULL)))
  EXECUTE FUNCTION core_order_payment_host_fixed();

-- core_order_payment_host_kept (0952)
CREATE FUNCTION core_order_payment_host_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_payment_kept';
END
$$;
CREATE TRIGGER core_order_payment_host_kept BEFORE DELETE ON core_order_payment
  FOR EACH ROW WHEN (OLD.provider = 'host')
  EXECUTE FUNCTION core_order_payment_host_kept();

-- core_order_refund -------------------------------------------------------------------------------

-- core_order_refund_method (0952)
CREATE FUNCTION core_order_refund_method() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_refund_method';
END
$$;
CREATE TRIGGER core_order_refund_12_method BEFORE INSERT ON core_order_refund
  FOR EACH ROW WHEN ((NEW.method = 'provider') = (NEW.provider = 'host')
      OR (NEW.method <> 'recorded' AND NEW.recorded_kind IS NOT NULL))
  EXECUTE FUNCTION core_order_refund_method();

-- core_order_refund_recorded (0952): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_order_refund_recorded() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.method = 'recorded' AND (NEW.status <> 'confirmed' OR NEW.requested_by IS NULL
      OR NEW.recorded_kind IS NULL OR NOT EXISTS (SELECT 1 FROM core_order_payment p
      WHERE p.provider = 'host' AND p.event_id = NEW.payment_ref AND p.order_id = NEW.order_id
      AND p.method = 'recorded' AND p.reverses IS NULL)) THEN
    RAISE EXCEPTION 'core_order_refund_recorded';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_order_refund_11_recorded BEFORE INSERT ON core_order_refund
  FOR EACH ROW
  EXECUTE FUNCTION core_order_refund_recorded();

-- core_order_refund_recorded_fixed (0952)
CREATE FUNCTION core_order_refund_recorded_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_refund_fixed';
END
$$;
CREATE TRIGGER core_order_refund_recorded_fixed BEFORE UPDATE ON core_order_refund
  FOR EACH ROW WHEN (OLD.method <> 'provider' AND (NEW.id IS DISTINCT FROM OLD.id
      OR NEW.order_id IS DISTINCT FROM OLD.order_id OR NEW.provider IS DISTINCT FROM OLD.provider
      OR NEW.payment_ref IS DISTINCT FROM OLD.payment_ref
      OR NEW.amount IS DISTINCT FROM OLD.amount OR NEW.currency IS DISTINCT FROM OLD.currency
      OR NEW.status IS DISTINCT FROM OLD.status OR NEW.method IS DISTINCT FROM OLD.method
      OR NEW.recorded_kind IS DISTINCT FROM OLD.recorded_kind
      OR NEW.requested_by IS DISTINCT FROM OLD.requested_by
      OR NEW.confirmed_at IS DISTINCT FROM OLD.confirmed_at
      OR (NEW.reason IS DISTINCT FROM OLD.reason AND NEW.reason IS NOT NULL)
      OR (NEW.reference IS DISTINCT FROM OLD.reference AND NEW.reference IS NOT NULL)))
  EXECUTE FUNCTION core_order_refund_recorded_fixed();

-- core_order_refund_recorded_kept (0952)
CREATE FUNCTION core_order_refund_recorded_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_refund_kept';
END
$$;
CREATE TRIGGER core_order_refund_recorded_kept BEFORE DELETE ON core_order_refund
  FOR EACH ROW WHEN (OLD.method <> 'provider')
  EXECUTE FUNCTION core_order_refund_recorded_kept();

-- core_order_refund_ledger (0952)
CREATE FUNCTION core_order_refund_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_payment_ledger';
END
$$;
CREATE TRIGGER core_order_refund_10_ledger BEFORE INSERT ON core_order_refund
  FOR EACH ROW WHEN (NEW.method IN ('voucher', 'stored_value'))
  EXECUTE FUNCTION core_order_refund_ledger();

-- core_discount_use -------------------------------------------------------------------------------

-- core_discount_use_limit (0953): its WHEN reads tables, so it is in the function; an address with a +tag is the same person's
CREATE FUNCTION core_discount_use_limit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state IN ('held', 'used') AND NEW.kind = 'code' AND (
    (NEW.max_uses IS NOT NULL AND (
      SELECT count(*) FROM core_discount_use u
      WHERE u.discount_object = NEW.discount_object AND u.discount_id = NEW.discount_id
        AND u.state IN ('held', 'used')
    ) >= NEW.max_uses)
    OR (NEW.code_max_uses IS NOT NULL AND (
      SELECT count(*) FROM core_discount_use u
      WHERE u.code_object = NEW.code_object AND u.code_id = NEW.code_id
        AND u.state IN ('held', 'used')
    ) >= NEW.code_max_uses)
    OR (NEW.max_per_person IS NOT NULL AND (
      SELECT count(*) FROM core_discount_use u
      WHERE u.discount_object = NEW.discount_object AND u.discount_id = NEW.discount_id
        AND u.state IN ('held', 'used')
        AND u.person_id IN (
          SELECT NEW.person_id
          UNION
          SELECT theirs.person_id FROM core_person_emails mine
          JOIN core_person_emails theirs ON (
            CASE
              WHEN strpos(theirs.email, '+') > 1
                  AND strpos(theirs.email, '+') < strpos(theirs.email, '@')
              THEN substr(theirs.email, 1, strpos(theirs.email, '+') - 1) || substr(theirs.email, strpos(theirs.email, '@'))
              ELSE theirs.email
            END
          ) = (
            CASE
              WHEN strpos(mine.email, '+') > 1 AND strpos(mine.email, '+') < strpos(mine.email, '@')
              THEN substr(mine.email, 1, strpos(mine.email, '+') - 1) || substr(mine.email, strpos(mine.email, '@'))
              ELSE mine.email
            END
          )
          WHERE mine.person_id = NEW.person_id
        )
    ) >= NEW.max_per_person)
  ) THEN
    RAISE EXCEPTION 'core_discount_use_limit';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_discount_use_11_limit BEFORE INSERT ON core_discount_use
  FOR EACH ROW
  EXECUTE FUNCTION core_discount_use_limit();

-- core_discount_use_auto_limit (0953): its WHEN reads tables, so it is in the function
CREATE FUNCTION core_discount_use_auto_limit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state IN ('held', 'used') AND NEW.kind = 'automatic' AND (
    (NEW.max_uses IS NOT NULL AND (
      SELECT count(*) FROM core_discount_use u
      WHERE u.discount_object = NEW.discount_object AND u.discount_id = NEW.discount_id
        AND u.state IN ('held', 'used')
    ) >= NEW.max_uses)
    OR (NEW.code_max_uses IS NOT NULL AND (
      SELECT count(*) FROM core_discount_use u
      WHERE u.code_object = NEW.code_object AND u.code_id = NEW.code_id
        AND u.state IN ('held', 'used')
    ) >= NEW.code_max_uses)
    OR (NEW.max_per_person IS NOT NULL AND (
      SELECT count(*) FROM core_discount_use u
      WHERE u.discount_object = NEW.discount_object AND u.discount_id = NEW.discount_id
        AND u.state IN ('held', 'used')
        AND u.person_id IN (
          SELECT NEW.person_id
          UNION
          SELECT theirs.person_id FROM core_person_emails mine
          JOIN core_person_emails theirs ON (
            CASE
              WHEN strpos(theirs.email, '+') > 1
                  AND strpos(theirs.email, '+') < strpos(theirs.email, '@')
              THEN substr(theirs.email, 1, strpos(theirs.email, '+') - 1) || substr(theirs.email, strpos(theirs.email, '@'))
              ELSE theirs.email
            END
          ) = (
            CASE
              WHEN strpos(mine.email, '+') > 1 AND strpos(mine.email, '+') < strpos(mine.email, '@')
              THEN substr(mine.email, 1, strpos(mine.email, '+') - 1) || substr(mine.email, strpos(mine.email, '@'))
              ELSE mine.email
            END
          )
          WHERE mine.person_id = NEW.person_id
        )
    ) >= NEW.max_per_person)
  ) THEN
    RAISE EXCEPTION 'core_discount_use_auto_limit';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_discount_use_10_auto_limit BEFORE INSERT ON core_discount_use
  FOR EACH ROW
  EXECUTE FUNCTION core_discount_use_auto_limit();

-- core_discount_use_fixed (0953)
CREATE FUNCTION core_discount_use_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_discount_use_fixed';
END
$$;
CREATE TRIGGER core_discount_use_fixed BEFORE UPDATE ON core_discount_use
  FOR EACH ROW WHEN (NEW.id IS DISTINCT FROM OLD.id
      OR NEW.discount_object IS DISTINCT FROM OLD.discount_object
      OR NEW.discount_id IS DISTINCT FROM OLD.discount_id
      OR NEW.code_object IS DISTINCT FROM OLD.code_object
      OR NEW.code_id IS DISTINCT FROM OLD.code_id OR NEW.kind IS DISTINCT FROM OLD.kind
      OR NEW.order_id IS DISTINCT FROM OLD.order_id OR NEW.amount IS DISTINCT FROM OLD.amount
      OR NEW.max_uses IS DISTINCT FROM OLD.max_uses
      OR NEW.max_per_person IS DISTINCT FROM OLD.max_per_person
      OR NEW.code_max_uses IS DISTINCT FROM OLD.code_max_uses
      OR NEW.created_at IS DISTINCT FROM OLD.created_at OR (NEW.state IS DISTINCT FROM OLD.state
      AND NOT (OLD.state = 'held' AND NEW.state IN ('used', 'released'))))
  EXECUTE FUNCTION core_discount_use_fixed();

-- core_discount_use_kept (0953)
CREATE FUNCTION core_discount_use_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_discount_use_kept';
END
$$;
CREATE TRIGGER core_discount_use_kept BEFORE DELETE ON core_discount_use
  FOR EACH ROW
  EXECUTE FUNCTION core_discount_use_kept();

-- core_sellable_once ------------------------------------------------------------------------------

-- core_sellable_once_folded (0955): its WHEN reads tables, so it is in the function; an address with a +tag is the same person's
CREATE FUNCTION core_sellable_once_folded() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state IN ('held', 'used') AND NEW.source = 'order' AND EXISTS (
    SELECT 1 FROM core_person_emails mine
    JOIN core_person_emails theirs ON (
      CASE
        WHEN strpos(theirs.email, '+') > 1 AND strpos(theirs.email, '+') < strpos(theirs.email, '@')
        THEN substr(theirs.email, 1, strpos(theirs.email, '+') - 1) || substr(theirs.email, strpos(theirs.email, '@'))
        ELSE theirs.email
      END
    ) = (
      CASE
        WHEN strpos(mine.email, '+') > 1 AND strpos(mine.email, '+') < strpos(mine.email, '@')
        THEN substr(mine.email, 1, strpos(mine.email, '+') - 1) || substr(mine.email, strpos(mine.email, '@'))
        ELSE mine.email
      END
    )
    JOIN core_sellable_once o ON o.person_id = theirs.person_id
    WHERE mine.person_id = NEW.person_id
      AND theirs.person_id <> NEW.person_id
      AND o.object_type = NEW.object_type
      AND o.state IN ('held', 'used')
  ) THEN
    RAISE EXCEPTION 'core_sellable_once_folded';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_sellable_once_folded BEFORE INSERT ON core_sellable_once
  FOR EACH ROW
  EXECUTE FUNCTION core_sellable_once_folded();

-- core_document_counter ---------------------------------------------------------------------------

-- core_document_counter_forward (1030)
CREATE FUNCTION core_document_counter_forward() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_document_counter_back';
END
$$;
CREATE TRIGGER core_document_counter_forward BEFORE UPDATE ON core_document_counter
  FOR EACH ROW WHEN (NEW.series IS DISTINCT FROM OLD.series OR NEW.next_number < OLD.next_number
      OR NEW.version IS DISTINCT FROM OLD.version + 1)
  EXECUTE FUNCTION core_document_counter_forward();

-- core_document_counter_no_insert (1030)
CREATE FUNCTION core_document_counter_no_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_document_counter_back';
END
$$;
CREATE TRIGGER core_document_counter_no_insert BEFORE INSERT ON core_document_counter
  FOR EACH ROW
  EXECUTE FUNCTION core_document_counter_no_insert();

-- core_document_counter_no_delete (1030)
CREATE FUNCTION core_document_counter_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_document_counter_back';
END
$$;
CREATE TRIGGER core_document_counter_no_delete BEFORE DELETE ON core_document_counter
  FOR EACH ROW
  EXECUTE FUNCTION core_document_counter_no_delete();

-- core_invoice_event ------------------------------------------------------------------------------

-- core_invoice_event_insert (1030): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_invoice_event_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_invoice_event e WHERE e.seq = NEW.seq) THEN
    RAISE EXCEPTION 'core_invoice_event_immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_invoice_event_insert BEFORE INSERT ON core_invoice_event
  FOR EACH ROW
  EXECUTE FUNCTION core_invoice_event_insert();

-- core_invoice_event_in_order (1030): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_invoice_event_in_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.seq < (SELECT MAX(seq) FROM core_invoice_event) THEN
    RAISE EXCEPTION 'core_invoice_event_immutable';
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_invoice_event_in_order AFTER INSERT ON core_invoice_event
  FOR EACH ROW
  EXECUTE FUNCTION core_invoice_event_in_order();

-- core_invoice_event_no_update (1030)
CREATE FUNCTION core_invoice_event_no_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_invoice_event_immutable';
END
$$;
CREATE TRIGGER core_invoice_event_no_update BEFORE UPDATE ON core_invoice_event
  FOR EACH ROW
  EXECUTE FUNCTION core_invoice_event_no_update();

-- core_invoice_event_no_delete (1030)
CREATE FUNCTION core_invoice_event_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_invoice_event_immutable';
END
$$;
CREATE TRIGGER core_invoice_event_no_delete BEFORE DELETE ON core_invoice_event
  FOR EACH ROW
  EXECUTE FUNCTION core_invoice_event_no_delete();

-- core_quote --------------------------------------------------------------------------------------

-- core_quote_new (1030)
CREATE FUNCTION core_quote_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_quote q WHERE q.id = NEW.id) THEN
    RAISE EXCEPTION 'core_document_immutable';
  ELSIF NEW.state != 'draft' OR NEW.number IS NOT NULL OR NEW.number_seq IS NOT NULL
      OR NEW.version != 0 THEN
    RAISE EXCEPTION 'core_document_new';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_quote_11_new BEFORE INSERT ON core_quote
  FOR EACH ROW
  EXECUTE FUNCTION core_quote_new();

-- core_quote_update (1030): a branch that is NULL stops the CASE without raising, as SQLite's did; printf('%04d', n) is the CASE that pads to four digits and never cuts
CREATE FUNCTION core_quote_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'core_document_immutable';
  -- An erase's ON DELETE SET NULL: the bill-to's ids set to null, and nothing else at all.
  ELSIF NEW.version IS NOT DISTINCT FROM OLD.version AND ((NEW.person_id IS NULL
      AND OLD.person_id IS NOT NULL) OR (NEW.organisation_id IS NULL
      AND OLD.organisation_id IS NOT NULL)) AND (NEW.person_id IS NULL
      OR NEW.person_id IS NOT DISTINCT FROM OLD.person_id) AND (NEW.organisation_id IS NULL
      OR NEW.organisation_id IS NOT DISTINCT FROM OLD.organisation_id)
      AND NEW.state IS NOT DISTINCT FROM OLD.state AND NEW.number IS NOT DISTINCT FROM OLD.number
      AND NEW.number_seq IS NOT DISTINCT FROM OLD.number_seq
      AND NEW.currency IS NOT DISTINCT FROM OLD.currency
      AND NEW.tax_mode IS NOT DISTINCT FROM OLD.tax_mode
      AND NEW.bill_to_name IS NOT DISTINCT FROM OLD.bill_to_name
      AND NEW.bill_to_address IS NOT DISTINCT FROM OLD.bill_to_address
      AND NEW.bill_to_tax_number IS NOT DISTINCT FROM OLD.bill_to_tax_number
      AND NEW.bill_to_email IS NOT DISTINCT FROM OLD.bill_to_email
      AND NEW.site_address IS NOT DISTINCT FROM OLD.site_address
      AND NEW.about_object IS NOT DISTINCT FROM OLD.about_object
      AND NEW.about_id IS NOT DISTINCT FROM OLD.about_id
      AND NEW.title IS NOT DISTINCT FROM OLD.title AND NEW.notes IS NOT DISTINCT FROM OLD.notes
      AND NEW.valid_until IS NOT DISTINCT FROM OLD.valid_until
      AND NEW.deposit_kind IS NOT DISTINCT FROM OLD.deposit_kind
      AND NEW.deposit_value IS NOT DISTINCT FROM OLD.deposit_value
      AND NEW.net_total IS NOT DISTINCT FROM OLD.net_total
      AND NEW.tax_total IS NOT DISTINCT FROM OLD.tax_total
      AND NEW.total IS NOT DISTINCT FROM OLD.total
      AND NEW.tax_by_rate IS NOT DISTINCT FROM OLD.tax_by_rate
      AND NEW.replaces_quote_id IS NOT DISTINCT FROM OLD.replaces_quote_id
      AND NEW.acceptance_id IS NOT DISTINCT FROM OLD.acceptance_id
      AND NEW.sent_at IS NOT DISTINCT FROM OLD.sent_at
      AND NEW.accepted_at IS NOT DISTINCT FROM OLD.accepted_at
      AND NEW.declined_at IS NOT DISTINCT FROM OLD.declined_at
      AND NEW.decline_reason IS NOT DISTINCT FROM OLD.decline_reason
      AND NEW.withdrawn_at IS NOT DISTINCT FROM OLD.withdrawn_at
      AND NEW.expired_at IS NOT DISTINCT FROM OLD.expired_at
      AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
      AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
      AND NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at
      AND NEW.updated_by IS NOT DISTINCT FROM OLD.updated_by
      AND NEW.version IS NOT DISTINCT FROM OLD.version THEN
    NULL;
  ELSIF NEW.version IS DISTINCT FROM OLD.version + 1 THEN
    RAISE EXCEPTION 'core_document_stale';
  ELSIF OLD.state != 'draft' AND (NEW.state = 'draft' OR NEW.number IS DISTINCT FROM OLD.number
      OR NEW.number_seq IS DISTINCT FROM OLD.number_seq
      OR NEW.currency IS DISTINCT FROM OLD.currency OR NEW.tax_mode IS DISTINCT FROM OLD.tax_mode
      OR NEW.person_id IS DISTINCT FROM OLD.person_id
      OR NEW.organisation_id IS DISTINCT FROM OLD.organisation_id
      OR NEW.bill_to_name IS DISTINCT FROM OLD.bill_to_name
      OR NEW.bill_to_address IS DISTINCT FROM OLD.bill_to_address
      OR NEW.bill_to_tax_number IS DISTINCT FROM OLD.bill_to_tax_number
      OR NEW.bill_to_email IS DISTINCT FROM OLD.bill_to_email
      OR NEW.site_address IS DISTINCT FROM OLD.site_address
      OR NEW.about_object IS DISTINCT FROM OLD.about_object
      OR NEW.about_id IS DISTINCT FROM OLD.about_id OR NEW.title IS DISTINCT FROM OLD.title
      OR NEW.notes IS DISTINCT FROM OLD.notes OR NEW.valid_until IS DISTINCT FROM OLD.valid_until
      OR NEW.deposit_kind IS DISTINCT FROM OLD.deposit_kind
      OR NEW.deposit_value IS DISTINCT FROM OLD.deposit_value
      OR NEW.net_total IS DISTINCT FROM OLD.net_total
      OR NEW.tax_total IS DISTINCT FROM OLD.tax_total OR NEW.total IS DISTINCT FROM OLD.total
      OR NEW.tax_by_rate IS DISTINCT FROM OLD.tax_by_rate
      OR NEW.replaces_quote_id IS DISTINCT FROM OLD.replaces_quote_id
      OR NEW.sent_at IS DISTINCT FROM OLD.sent_at
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
      OR NEW.created_by IS DISTINCT FROM OLD.created_by) THEN
    RAISE EXCEPTION 'core_document_immutable';
  ELSIF OLD.state IN ('accepted', 'declined', 'expired', 'withdrawn')
      AND NEW.state IS DISTINCT FROM OLD.state THEN
    RAISE EXCEPTION 'core_document_immutable';
  -- A draft has no number; anything else has the one its series gave, and only that one.
  ELSIF NEW.state = 'draft' AND (NEW.number IS NOT NULL OR NEW.number_seq IS NOT NULL) THEN
    RAISE EXCEPTION 'core_document_number';
  ELSIF NEW.state != 'draft' AND (NEW.number IS NULL OR NEW.number_seq IS NULL) THEN
    RAISE EXCEPTION 'core_document_number';
  -- (Its last part:) An UPDATE OR REPLACE onto another document's number would delete it unseen.
  ELSIF NEW.number_seq IS DISTINCT FROM OLD.number_seq AND (OLD.number_seq IS NOT NULL
      OR NOT EXISTS (SELECT 1 FROM core_document_counter c WHERE c.series = 'quote'
      AND NEW.number_seq = c.next_number - 1
      AND NEW.number IS NOT DISTINCT FROM c.prefix || (CASE WHEN NEW.number_seq >= 1000
      THEN CAST(NEW.number_seq AS text) ELSE lpad(CAST(NEW.number_seq AS text), 4, '0') END))
      OR EXISTS (SELECT 1 FROM core_quote d WHERE d.number_seq = NEW.number_seq
      AND d.id != NEW.id)) THEN
    RAISE EXCEPTION 'core_document_number';
  ELSIF NEW.number IS DISTINCT FROM OLD.number
      AND NEW.number_seq IS NOT DISTINCT FROM OLD.number_seq THEN
    RAISE EXCEPTION 'core_document_number';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_quote_12_update BEFORE UPDATE ON core_quote
  FOR EACH ROW
  EXECUTE FUNCTION core_quote_update();

-- core_quote_no_delete (1030)
CREATE FUNCTION core_quote_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_document_immutable';
END
$$;
CREATE TRIGGER core_quote_no_delete BEFORE DELETE ON core_quote
  FOR EACH ROW WHEN (OLD.state != 'draft')
  EXECUTE FUNCTION core_quote_no_delete();

-- core_quote_token_new (1032)
CREATE FUNCTION core_quote_token_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_document_new';
END
$$;
CREATE TRIGGER core_quote_10_token_new BEFORE INSERT ON core_quote
  FOR EACH ROW WHEN (NEW.token_hash IS NOT NULL)
  EXECUTE FUNCTION core_quote_token_new();

-- core_quote_token_fixed (1032)
CREATE FUNCTION core_quote_token_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_document_immutable';
END
$$;
CREATE TRIGGER core_quote_11_token_fixed BEFORE UPDATE OF token_hash ON core_quote
  FOR EACH ROW WHEN (NEW.token_hash IS DISTINCT FROM OLD.token_hash
      AND NOT (OLD.token_hash IS NULL AND NEW.token_hash IS NOT NULL AND OLD.state = 'draft'
      AND NEW.state = 'sent'))
  EXECUTE FUNCTION core_quote_token_fixed();

-- core_quote_accepted (1032): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_quote_accepted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state = 'accepted' AND OLD.state IS DISTINCT FROM 'accepted' AND (OLD.state != 'sent'
      OR NEW.acceptance_id IS NULL OR NOT EXISTS (SELECT 1 FROM core_agreement_acceptance a
      WHERE a.id = NEW.acceptance_id)) THEN
    RAISE EXCEPTION 'core_document_immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_quote_10_accepted BEFORE UPDATE OF state ON core_quote
  FOR EACH ROW
  EXECUTE FUNCTION core_quote_accepted();

-- core_quote_line ---------------------------------------------------------------------------------

-- core_quote_line_insert (1030)
CREATE FUNCTION core_quote_line_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_quote_line l WHERE l.id = NEW.id)
      OR NOT EXISTS (SELECT 1 FROM core_quote q WHERE q.id = NEW.quote_id
      AND q.state = 'draft') THEN
    RAISE EXCEPTION 'core_document_immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_quote_line_insert BEFORE INSERT ON core_quote_line
  FOR EACH ROW
  EXECUTE FUNCTION core_quote_line_insert();

-- core_quote_line_update (1030): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_quote_line_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.quote_id IS DISTINCT FROM OLD.quote_id
      OR NOT EXISTS (SELECT 1 FROM core_quote q WHERE q.id = OLD.quote_id
      AND q.state = 'draft') THEN
    RAISE EXCEPTION 'core_document_immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_quote_line_update BEFORE UPDATE ON core_quote_line
  FOR EACH ROW
  EXECUTE FUNCTION core_quote_line_update();

-- core_quote_line_delete (1030): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_quote_line_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_quote q WHERE q.id = OLD.quote_id AND q.state != 'draft') THEN
    RAISE EXCEPTION 'core_document_immutable';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_quote_line_delete BEFORE DELETE ON core_quote_line
  FOR EACH ROW
  EXECUTE FUNCTION core_quote_line_delete();

-- core_invoice ------------------------------------------------------------------------------------

-- core_invoice_new (1030)
CREATE FUNCTION core_invoice_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_invoice i WHERE i.id = NEW.id) THEN
    RAISE EXCEPTION 'core_document_immutable';
  ELSIF NEW.state != 'draft' OR NEW.number IS NOT NULL OR NEW.number_seq IS NOT NULL
      OR NEW.version != 0 THEN
    RAISE EXCEPTION 'core_document_new';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_invoice_new BEFORE INSERT ON core_invoice
  FOR EACH ROW
  EXECUTE FUNCTION core_invoice_new();

-- core_invoice_update (1030): a branch that is NULL stops the CASE without raising, as SQLite's did; printf('%04d', n) is the CASE that pads to four digits and never cuts
CREATE FUNCTION core_invoice_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'core_document_immutable';
  -- An erase's ON DELETE SET NULL: the bill-to's ids set to null, and nothing else at all.
  ELSIF NEW.version IS NOT DISTINCT FROM OLD.version AND ((NEW.person_id IS NULL
      AND OLD.person_id IS NOT NULL) OR (NEW.organisation_id IS NULL
      AND OLD.organisation_id IS NOT NULL)) AND (NEW.person_id IS NULL
      OR NEW.person_id IS NOT DISTINCT FROM OLD.person_id) AND (NEW.organisation_id IS NULL
      OR NEW.organisation_id IS NOT DISTINCT FROM OLD.organisation_id)
      AND NEW.state IS NOT DISTINCT FROM OLD.state AND NEW.kind IS NOT DISTINCT FROM OLD.kind
      AND NEW.number IS NOT DISTINCT FROM OLD.number
      AND NEW.number_seq IS NOT DISTINCT FROM OLD.number_seq
      AND NEW.currency IS NOT DISTINCT FROM OLD.currency
      AND NEW.tax_mode IS NOT DISTINCT FROM OLD.tax_mode
      AND NEW.bill_to_name IS NOT DISTINCT FROM OLD.bill_to_name
      AND NEW.bill_to_address IS NOT DISTINCT FROM OLD.bill_to_address
      AND NEW.bill_to_tax_number IS NOT DISTINCT FROM OLD.bill_to_tax_number
      AND NEW.bill_to_email IS NOT DISTINCT FROM OLD.bill_to_email
      AND NEW.site_address IS NOT DISTINCT FROM OLD.site_address
      AND NEW.about_object IS NOT DISTINCT FROM OLD.about_object
      AND NEW.about_id IS NOT DISTINCT FROM OLD.about_id
      AND NEW.title IS NOT DISTINCT FROM OLD.title AND NEW.notes IS NOT DISTINCT FROM OLD.notes
      AND NEW.quote_id IS NOT DISTINCT FROM OLD.quote_id
      AND NEW.order_id IS NOT DISTINCT FROM OLD.order_id
      AND NEW.payment_terms_days IS NOT DISTINCT FROM OLD.payment_terms_days
      AND NEW.issued_on IS NOT DISTINCT FROM OLD.issued_on
      AND NEW.due_on IS NOT DISTINCT FROM OLD.due_on
      AND NEW.issued_at IS NOT DISTINCT FROM OLD.issued_at
      AND NEW.sent_at IS NOT DISTINCT FROM OLD.sent_at
      AND NEW.allow_part_payments IS NOT DISTINCT FROM OLD.allow_part_payments
      AND NEW.reminders_paused IS NOT DISTINCT FROM OLD.reminders_paused
      AND NEW.reminders_paused_reason IS NOT DISTINCT FROM OLD.reminders_paused_reason
      AND NEW.net_total IS NOT DISTINCT FROM OLD.net_total
      AND NEW.tax_total IS NOT DISTINCT FROM OLD.tax_total
      AND NEW.total IS NOT DISTINCT FROM OLD.total
      AND NEW.tax_by_rate IS NOT DISTINCT FROM OLD.tax_by_rate
      AND NEW.business IS NOT DISTINCT FROM OLD.business
      AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
      AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
      AND NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at
      AND NEW.updated_by IS NOT DISTINCT FROM OLD.updated_by
      AND NEW.version IS NOT DISTINCT FROM OLD.version THEN
    NULL;
  ELSIF NEW.version IS DISTINCT FROM OLD.version + 1 THEN
    RAISE EXCEPTION 'core_document_stale';
  ELSIF OLD.state != 'draft' AND (NEW.state = 'draft' OR NEW.kind IS DISTINCT FROM OLD.kind
      OR NEW.number IS DISTINCT FROM OLD.number OR NEW.number_seq IS DISTINCT FROM OLD.number_seq
      OR NEW.currency IS DISTINCT FROM OLD.currency OR NEW.tax_mode IS DISTINCT FROM OLD.tax_mode
      OR NEW.person_id IS DISTINCT FROM OLD.person_id
      OR NEW.organisation_id IS DISTINCT FROM OLD.organisation_id
      OR NEW.bill_to_name IS DISTINCT FROM OLD.bill_to_name
      OR NEW.bill_to_address IS DISTINCT FROM OLD.bill_to_address
      OR NEW.bill_to_tax_number IS DISTINCT FROM OLD.bill_to_tax_number
      OR NEW.bill_to_email IS DISTINCT FROM OLD.bill_to_email
      OR NEW.site_address IS DISTINCT FROM OLD.site_address
      OR NEW.about_object IS DISTINCT FROM OLD.about_object
      OR NEW.about_id IS DISTINCT FROM OLD.about_id OR NEW.title IS DISTINCT FROM OLD.title
      OR NEW.notes IS DISTINCT FROM OLD.notes OR NEW.quote_id IS DISTINCT FROM OLD.quote_id
      OR NEW.order_id IS DISTINCT FROM OLD.order_id
      OR NEW.payment_terms_days IS DISTINCT FROM OLD.payment_terms_days
      OR NEW.issued_on IS DISTINCT FROM OLD.issued_on
      OR NEW.issued_at IS DISTINCT FROM OLD.issued_at
      OR NEW.net_total IS DISTINCT FROM OLD.net_total
      OR NEW.tax_total IS DISTINCT FROM OLD.tax_total OR NEW.total IS DISTINCT FROM OLD.total
      OR NEW.tax_by_rate IS DISTINCT FROM OLD.tax_by_rate
      OR NEW.business IS DISTINCT FROM OLD.business
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
      OR NEW.created_by IS DISTINCT FROM OLD.created_by) THEN
    RAISE EXCEPTION 'core_document_immutable';
  ELSIF OLD.state IN ('credited', 'void') AND NEW.state IS DISTINCT FROM OLD.state THEN
    RAISE EXCEPTION 'core_document_immutable';
  -- A draft has no number; anything else has the one its series gave, and only that one.
  ELSIF NEW.state = 'draft' AND (NEW.number IS NOT NULL OR NEW.number_seq IS NOT NULL) THEN
    RAISE EXCEPTION 'core_document_number';
  ELSIF NEW.state != 'draft' AND (NEW.number IS NULL OR NEW.number_seq IS NULL) THEN
    RAISE EXCEPTION 'core_document_number';
  -- (Its last part:) An UPDATE OR REPLACE onto another document's number would delete it unseen.
  ELSIF NEW.number_seq IS DISTINCT FROM OLD.number_seq AND (OLD.number_seq IS NOT NULL
      OR NOT EXISTS (SELECT 1 FROM core_document_counter c WHERE c.series = 'invoice'
      AND NEW.number_seq = c.next_number - 1
      AND NEW.number IS NOT DISTINCT FROM c.prefix || (CASE WHEN NEW.number_seq >= 1000
      THEN CAST(NEW.number_seq AS text) ELSE lpad(CAST(NEW.number_seq AS text), 4, '0') END))
      OR EXISTS (SELECT 1 FROM core_invoice d WHERE d.number_seq = NEW.number_seq
      AND d.id != NEW.id)) THEN
    RAISE EXCEPTION 'core_document_number';
  ELSIF NEW.number IS DISTINCT FROM OLD.number
      AND NEW.number_seq IS NOT DISTINCT FROM OLD.number_seq THEN
    RAISE EXCEPTION 'core_document_number';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_invoice_update BEFORE UPDATE ON core_invoice
  FOR EACH ROW
  EXECUTE FUNCTION core_invoice_update();

-- core_invoice_no_delete (1030)
CREATE FUNCTION core_invoice_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_document_immutable';
END
$$;
CREATE TRIGGER core_invoice_no_delete BEFORE DELETE ON core_invoice
  FOR EACH ROW WHEN (OLD.state != 'draft')
  EXECUTE FUNCTION core_invoice_no_delete();

-- core_invoice_line -------------------------------------------------------------------------------

-- core_invoice_line_insert (1030)
CREATE FUNCTION core_invoice_line_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_invoice_line l WHERE l.id = NEW.id)
      OR NOT EXISTS (SELECT 1 FROM core_invoice i WHERE i.id = NEW.invoice_id
      AND i.state = 'draft') THEN
    RAISE EXCEPTION 'core_document_immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_invoice_line_insert BEFORE INSERT ON core_invoice_line
  FOR EACH ROW
  EXECUTE FUNCTION core_invoice_line_insert();

-- core_invoice_line_update (1030): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_invoice_line_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.invoice_id IS DISTINCT FROM OLD.invoice_id
      OR NOT EXISTS (SELECT 1 FROM core_invoice i WHERE i.id = OLD.invoice_id
      AND i.state = 'draft') THEN
    RAISE EXCEPTION 'core_document_immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_invoice_line_update BEFORE UPDATE ON core_invoice_line
  FOR EACH ROW
  EXECUTE FUNCTION core_invoice_line_update();

-- core_invoice_line_delete (1030): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_invoice_line_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_invoice i WHERE i.id = OLD.invoice_id AND i.state != 'draft') THEN
    RAISE EXCEPTION 'core_document_immutable';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_invoice_line_delete BEFORE DELETE ON core_invoice_line
  FOR EACH ROW
  EXECUTE FUNCTION core_invoice_line_delete();

-- core_credit_note --------------------------------------------------------------------------------

-- core_credit_note_new (1030)
CREATE FUNCTION core_credit_note_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_credit_note n WHERE n.id = NEW.id) THEN
    RAISE EXCEPTION 'core_document_immutable';
  ELSIF NEW.state != 'draft' OR NEW.number IS NOT NULL OR NEW.number_seq IS NOT NULL
      OR NEW.version != 0 THEN
    RAISE EXCEPTION 'core_document_new';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_credit_note_new BEFORE INSERT ON core_credit_note
  FOR EACH ROW
  EXECUTE FUNCTION core_credit_note_new();

-- core_credit_note_update (1030): a branch that is NULL stops the CASE without raising, as SQLite's did; printf('%04d', n) is the CASE that pads to four digits and never cuts
CREATE FUNCTION core_credit_note_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'core_document_immutable';
  -- An erase's ON DELETE SET NULL: the bill-to's ids set to null, and nothing else at all.
  ELSIF NEW.version IS NOT DISTINCT FROM OLD.version AND ((NEW.person_id IS NULL
      AND OLD.person_id IS NOT NULL) OR (NEW.organisation_id IS NULL
      AND OLD.organisation_id IS NOT NULL)) AND (NEW.person_id IS NULL
      OR NEW.person_id IS NOT DISTINCT FROM OLD.person_id) AND (NEW.organisation_id IS NULL
      OR NEW.organisation_id IS NOT DISTINCT FROM OLD.organisation_id)
      AND NEW.state IS NOT DISTINCT FROM OLD.state AND NEW.number IS NOT DISTINCT FROM OLD.number
      AND NEW.number_seq IS NOT DISTINCT FROM OLD.number_seq
      AND NEW.invoice_id IS NOT DISTINCT FROM OLD.invoice_id
      AND NEW.currency IS NOT DISTINCT FROM OLD.currency
      AND NEW.tax_mode IS NOT DISTINCT FROM OLD.tax_mode
      AND NEW.bill_to_name IS NOT DISTINCT FROM OLD.bill_to_name
      AND NEW.bill_to_address IS NOT DISTINCT FROM OLD.bill_to_address
      AND NEW.bill_to_tax_number IS NOT DISTINCT FROM OLD.bill_to_tax_number
      AND NEW.bill_to_email IS NOT DISTINCT FROM OLD.bill_to_email
      AND NEW.reason IS NOT DISTINCT FROM OLD.reason
      AND NEW.settle IS NOT DISTINCT FROM OLD.settle
      AND NEW.issued_on IS NOT DISTINCT FROM OLD.issued_on
      AND NEW.issued_at IS NOT DISTINCT FROM OLD.issued_at
      AND NEW.net_total IS NOT DISTINCT FROM OLD.net_total
      AND NEW.tax_total IS NOT DISTINCT FROM OLD.tax_total
      AND NEW.total IS NOT DISTINCT FROM OLD.total
      AND NEW.tax_by_rate IS NOT DISTINCT FROM OLD.tax_by_rate
      AND NEW.business IS NOT DISTINCT FROM OLD.business
      AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
      AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
      AND NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at
      AND NEW.updated_by IS NOT DISTINCT FROM OLD.updated_by
      AND NEW.version IS NOT DISTINCT FROM OLD.version THEN
    NULL;
  ELSIF NEW.version IS DISTINCT FROM OLD.version + 1 THEN
    RAISE EXCEPTION 'core_document_stale';
  ELSIF OLD.state != 'draft' AND (NEW.state = 'draft' OR NEW.number IS DISTINCT FROM OLD.number
      OR NEW.number_seq IS DISTINCT FROM OLD.number_seq
      OR NEW.invoice_id IS DISTINCT FROM OLD.invoice_id
      OR NEW.currency IS DISTINCT FROM OLD.currency OR NEW.tax_mode IS DISTINCT FROM OLD.tax_mode
      OR NEW.person_id IS DISTINCT FROM OLD.person_id
      OR NEW.organisation_id IS DISTINCT FROM OLD.organisation_id
      OR NEW.bill_to_name IS DISTINCT FROM OLD.bill_to_name
      OR NEW.bill_to_address IS DISTINCT FROM OLD.bill_to_address
      OR NEW.bill_to_tax_number IS DISTINCT FROM OLD.bill_to_tax_number
      OR NEW.bill_to_email IS DISTINCT FROM OLD.bill_to_email
      OR NEW.reason IS DISTINCT FROM OLD.reason OR NEW.settle IS DISTINCT FROM OLD.settle
      OR NEW.issued_on IS DISTINCT FROM OLD.issued_on
      OR NEW.issued_at IS DISTINCT FROM OLD.issued_at
      OR NEW.net_total IS DISTINCT FROM OLD.net_total
      OR NEW.tax_total IS DISTINCT FROM OLD.tax_total OR NEW.total IS DISTINCT FROM OLD.total
      OR NEW.tax_by_rate IS DISTINCT FROM OLD.tax_by_rate
      OR NEW.business IS DISTINCT FROM OLD.business
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
      OR NEW.created_by IS DISTINCT FROM OLD.created_by) THEN
    RAISE EXCEPTION 'core_document_immutable';
  -- A draft has no number; anything else has the one its series gave, and only that one.
  ELSIF NEW.state = 'draft' AND (NEW.number IS NOT NULL OR NEW.number_seq IS NOT NULL) THEN
    RAISE EXCEPTION 'core_document_number';
  ELSIF NEW.state != 'draft' AND (NEW.number IS NULL OR NEW.number_seq IS NULL) THEN
    RAISE EXCEPTION 'core_document_number';
  -- (Its last part:) An UPDATE OR REPLACE onto another document's number would delete it unseen.
  ELSIF NEW.number_seq IS DISTINCT FROM OLD.number_seq AND (OLD.number_seq IS NOT NULL
      OR NOT EXISTS (SELECT 1 FROM core_document_counter c WHERE c.series = 'credit_note'
      AND NEW.number_seq = c.next_number - 1
      AND NEW.number IS NOT DISTINCT FROM c.prefix || (CASE WHEN NEW.number_seq >= 1000
      THEN CAST(NEW.number_seq AS text) ELSE lpad(CAST(NEW.number_seq AS text), 4, '0') END))
      OR EXISTS (SELECT 1 FROM core_credit_note d WHERE d.number_seq = NEW.number_seq
      AND d.id != NEW.id)) THEN
    RAISE EXCEPTION 'core_document_number';
  ELSIF NEW.number IS DISTINCT FROM OLD.number
      AND NEW.number_seq IS NOT DISTINCT FROM OLD.number_seq THEN
    RAISE EXCEPTION 'core_document_number';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_credit_note_update BEFORE UPDATE ON core_credit_note
  FOR EACH ROW
  EXECUTE FUNCTION core_credit_note_update();

-- core_credit_note_no_delete (1030)
CREATE FUNCTION core_credit_note_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_document_immutable';
END
$$;
CREATE TRIGGER core_credit_note_no_delete BEFORE DELETE ON core_credit_note
  FOR EACH ROW WHEN (OLD.state != 'draft')
  EXECUTE FUNCTION core_credit_note_no_delete();

-- core_credit_note_line ---------------------------------------------------------------------------

-- core_credit_note_line_insert (1030)
CREATE FUNCTION core_credit_note_line_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_credit_note_line l WHERE l.id = NEW.id)
      OR NOT EXISTS (SELECT 1 FROM core_credit_note n WHERE n.id = NEW.credit_note_id
      AND n.state = 'draft') THEN
    RAISE EXCEPTION 'core_document_immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_credit_note_line_insert BEFORE INSERT ON core_credit_note_line
  FOR EACH ROW
  EXECUTE FUNCTION core_credit_note_line_insert();

-- core_credit_note_line_update (1030): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_credit_note_line_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.credit_note_id IS DISTINCT FROM OLD.credit_note_id
      OR NOT EXISTS (SELECT 1 FROM core_credit_note n WHERE n.id = OLD.credit_note_id
      AND n.state = 'draft') THEN
    RAISE EXCEPTION 'core_document_immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_credit_note_line_update BEFORE UPDATE ON core_credit_note_line
  FOR EACH ROW
  EXECUTE FUNCTION core_credit_note_line_update();

-- core_credit_note_line_delete (1030): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_credit_note_line_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_credit_note n WHERE n.id = OLD.credit_note_id
      AND n.state != 'draft') THEN
    RAISE EXCEPTION 'core_document_immutable';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_credit_note_line_delete BEFORE DELETE ON core_credit_note_line
  FOR EACH ROW
  EXECUTE FUNCTION core_credit_note_line_delete();

-- core_order_line ---------------------------------------------------------------------------------

-- core_order_line_invoice_fixed (1031): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_order_line_invoice_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT invoice_id FROM core_order WHERE id = OLD.order_id) IS NOT NULL
      OR (SELECT invoice_id FROM core_order WHERE id = NEW.order_id) IS NOT NULL THEN
    RAISE EXCEPTION 'core_order_invoice';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_order_line_invoice_fixed BEFORE UPDATE OF unit_price, quantity, line_total, line_discount, object_type, record_id, tax_amount, order_id ON core_order_line
  FOR EACH ROW
  EXECUTE FUNCTION core_order_line_invoice_fixed();

-- core_order_line_invoice_kept (1031): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_order_line_invoice_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT invoice_id FROM core_order WHERE id = OLD.order_id) IS NOT NULL THEN
    RAISE EXCEPTION 'core_order_invoice';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_order_line_invoice_kept BEFORE DELETE ON core_order_line
  FOR EACH ROW
  EXECUTE FUNCTION core_order_line_invoice_kept();

-- core_order_line_invoice_new (1031): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_order_line_invoice_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ((SELECT invoice_id FROM core_order WHERE id = NEW.order_id) IS NOT NULL
      AND EXISTS (SELECT 1 FROM core_transition_history h WHERE h.object_type = 'order'
      AND h.record_id = NEW.order_id)) OR EXISTS (SELECT 1 FROM core_order_line l
      JOIN core_order o ON o.id = l.order_id WHERE l.id = NEW.id AND o.invoice_id IS NOT NULL) THEN
    RAISE EXCEPTION 'core_order_invoice';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_order_line_invoice_new BEFORE INSERT ON core_order_line
  FOR EACH ROW
  EXECUTE FUNCTION core_order_line_invoice_new();

-- core_order_adjustment ---------------------------------------------------------------------------

-- core_order_adjustment_fixed (1031): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_order_adjustment_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.order_id IS DISTINCT FROM OLD.order_id
      OR NEW.line_id IS DISTINCT FROM OLD.line_id OR NEW.kind IS DISTINCT FROM OLD.kind
      OR NEW.source_object IS DISTINCT FROM OLD.source_object
      OR NEW.source_id IS DISTINCT FROM OLD.source_id
      OR NEW.given_by IS DISTINCT FROM OLD.given_by OR NEW.percent IS DISTINCT FROM OLD.percent
      OR NEW.amount IS DISTINCT FROM OLD.amount OR NEW.approval IS DISTINCT FROM OLD.approval
      OR NEW.created_at IS DISTINCT FROM OLD.created_at OR (OLD.removed_at IS NOT NULL
      AND NEW.removed_at IS DISTINCT FROM OLD.removed_at)
      OR (NEW.reason IS DISTINCT FROM OLD.reason AND NEW.reason IS NOT NULL)
      OR (NEW.removed_at IS NOT NULL AND (SELECT invoice_id FROM core_order
      WHERE id = OLD.order_id) IS NOT NULL) THEN
    RAISE EXCEPTION 'core_order_adjustment_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_order_adjustment_fixed BEFORE UPDATE ON core_order_adjustment
  FOR EACH ROW
  EXECUTE FUNCTION core_order_adjustment_fixed();

-- core_order_adjustment_kept (1031)
CREATE FUNCTION core_order_adjustment_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_order_adjustment_kept';
END
$$;
CREATE TRIGGER core_order_adjustment_kept BEFORE DELETE ON core_order_adjustment
  FOR EACH ROW
  EXECUTE FUNCTION core_order_adjustment_kept();

-- core_order_adjustment_pending (1031): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_order_adjustment_pending() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT state FROM core_order WHERE id = NEW.order_id) IS DISTINCT FROM 'pending'
      OR (NEW.kind IN ('prepaid') AND NOT EXISTS (SELECT 1 FROM core_order o
      WHERE o.id = NEW.order_id AND o.invoice_id = NEW.source_id)) THEN
    RAISE EXCEPTION 'core_order_adjustment_pending';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_order_adjustment_11_pending BEFORE INSERT ON core_order_adjustment
  FOR EACH ROW
  EXECUTE FUNCTION core_order_adjustment_pending();

-- core_order_adjustment_replaced (1031): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_order_adjustment_replaced() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_order_adjustment a WHERE a.id = NEW.id) THEN
    RAISE EXCEPTION 'core_order_adjustment_kept';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_order_adjustment_10_replaced BEFORE INSERT ON core_order_adjustment
  FOR EACH ROW
  EXECUTE FUNCTION core_order_adjustment_replaced();

-- core_credit_note_refund -------------------------------------------------------------------------

-- core_credit_note_refund_new (1031): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_credit_note_refund_new() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_credit_note_refund r WHERE r.id = NEW.id)
      OR NOT EXISTS (SELECT 1 FROM core_credit_note n JOIN core_invoice i ON i.id = n.invoice_id
      WHERE n.id = NEW.credit_note_id AND n.state = 'issued' AND i.order_id = NEW.order_id) THEN
    RAISE EXCEPTION 'core_credit_note_refund';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_credit_note_refund_new BEFORE INSERT ON core_credit_note_refund
  FOR EACH ROW
  EXECUTE FUNCTION core_credit_note_refund_new();

-- core_credit_note_refund_fixed (1031): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_credit_note_refund_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.credit_note_id IS DISTINCT FROM OLD.credit_note_id
      OR NEW.order_id IS DISTINCT FROM OLD.order_id OR NEW.provider IS DISTINCT FROM OLD.provider
      OR NEW.payment_ref IS DISTINCT FROM OLD.payment_ref
      OR NEW.method IS DISTINCT FROM OLD.method OR NEW.amount IS DISTINCT FROM OLD.amount
      OR NEW.created_at IS DISTINCT FROM OLD.created_at OR OLD.paid_back_at IS NOT NULL
      OR NEW.refund_id IS NULL OR (OLD.method = 'recorded' AND (NEW.paid_back_at IS NULL
      OR NEW.attempt IS DISTINCT FROM OLD.attempt)) OR (OLD.method = 'provider'
      AND OLD.confirmed_at IS NOT NULL) OR (OLD.method = 'provider'
      AND NEW.confirmed_at IS NOT NULL AND (NEW.attempt IS DISTINCT FROM OLD.attempt
      OR NEW.refund_id IS DISTINCT FROM OLD.refund_id
      OR NOT EXISTS (SELECT 1 FROM core_order_refund r WHERE r.id = NEW.refund_id
      AND r.status = 'confirmed'))) OR (OLD.method = 'provider' AND NEW.confirmed_at IS NULL
      AND (NEW.paid_back_at IS NOT NULL OR NEW.attempt IS DISTINCT FROM OLD.attempt + 1
      OR EXISTS (SELECT 1 FROM core_order_refund r WHERE r.id = OLD.refund_id
      AND r.status = 'confirmed') OR NOT EXISTS (SELECT 1 FROM core_order_refund r
      WHERE r.id = NEW.refund_id AND r.order_id = NEW.order_id
      AND r.payment_ref = NEW.payment_ref AND r.amount = NEW.amount))) THEN
    RAISE EXCEPTION 'core_credit_note_refund';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_credit_note_refund_fixed BEFORE UPDATE ON core_credit_note_refund
  FOR EACH ROW
  EXECUTE FUNCTION core_credit_note_refund_fixed();

-- core_credit_note_refund_kept (1031)
CREATE FUNCTION core_credit_note_refund_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_credit_note_refund';
END
$$;
CREATE TRIGGER core_credit_note_refund_kept BEFORE DELETE ON core_credit_note_refund
  FOR EACH ROW
  EXECUTE FUNCTION core_credit_note_refund_kept();
