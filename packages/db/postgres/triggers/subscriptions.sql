-- The triggers of subscriptions, trials, offers, allowances and the cooling-off period,
-- ported by hand from the SQLite migrations (stage 67 step 3). Applied after baseline.sql and
-- views.sql. The conventions are in ../README.md: each function has its SQLite trigger's name, and
-- so does its trigger, but for the order prefix (<table>_<nn>_…) where two triggers on one table
-- and event can refuse one write with different codes. The number after each name is the
-- migration that made the trigger's final form.

-- core_subscription -------------------------------------------------------------------------------

-- core_subscription_stale (0530)
CREATE FUNCTION core_subscription_stale() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_subscription_stale';
END
$$;
CREATE TRIGGER core_subscription_stale BEFORE UPDATE OF state, cancel_at_period_end, current_period_end, observed_at ON core_subscription
  FOR EACH ROW WHEN (NEW.version <> OLD.version + 1)
  EXECUTE FUNCTION core_subscription_stale();

-- core_subscription_trial -------------------------------------------------------------------------

-- core_subscription_trial_one (0531): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_subscription_trial_one() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_subscription_trial t
      WHERE t.holder_person_id = NEW.holder_person_id AND t.plan_object = NEW.plan_object
      AND (t.used_at IS NOT NULL OR t.released_at IS NULL)) THEN
    RAISE EXCEPTION 'core_subscription_trial_taken';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_subscription_trial_one BEFORE INSERT ON core_subscription_trial
  FOR EACH ROW
  EXECUTE FUNCTION core_subscription_trial_one();

-- core_subscription_trial_folded (0955): an address with a +tag is the same person's for a trial
CREATE FUNCTION core_subscription_trial_folded() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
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
    JOIN core_subscription_trial t ON t.holder_person_id = theirs.person_id
    WHERE mine.person_id = NEW.holder_person_id
      AND theirs.person_id <> NEW.holder_person_id
      AND t.plan_object = NEW.plan_object
      AND (t.used_at IS NOT NULL OR t.released_at IS NULL)
  ) THEN
    RAISE EXCEPTION 'core_subscription_trial_taken';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_subscription_trial_folded BEFORE INSERT ON core_subscription_trial
  FOR EACH ROW
  EXECUTE FUNCTION core_subscription_trial_folded();

-- core_subscription_offer -------------------------------------------------------------------------

-- core_subscription_offer_one_page (0532)
CREATE FUNCTION core_subscription_offer_one_page() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_subscription_offer_held';
END
$$;
CREATE TRIGGER core_subscription_offer_11_one_page BEFORE UPDATE OF checkout_id ON core_subscription_offer
  FOR EACH ROW WHEN (NEW.checkout_id IS NOT NULL AND (OLD.checkout_id IS NOT NULL
      OR OLD.subscription_id IS NOT NULL OR OLD.withdrawn_at IS NOT NULL))
  EXECUTE FUNCTION core_subscription_offer_one_page();

-- core_subscription_offer_stale (0532)
CREATE FUNCTION core_subscription_offer_stale() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_subscription_offer_stale';
END
$$;
CREATE TRIGGER core_subscription_offer_10_stale BEFORE UPDATE ON core_subscription_offer
  FOR EACH ROW WHEN (NEW.version <> OLD.version + 1)
  EXECUTE FUNCTION core_subscription_offer_stale();

-- core_allowance_period ---------------------------------------------------------------------------

-- core_allowance_refuse_spend (0533): the message carries the numbers as JSON
CREATE FUNCTION core_allowance_refuse_spend() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '%', format('core_allowance_refused %s', json_build_object(
    'reason', 'no_uses_left',
    'object', NEW.object_type,
    'record', NEW.record_id,
    'period', NEW.period,
    'uses', NEW.uses,
    'used', OLD.used,
    'asked', NEW.used - OLD.used
  ));
  RETURN NEW;
END
$$;
CREATE TRIGGER core_allowance_refuse_spend BEFORE UPDATE OF used ON core_allowance_period
  FOR EACH ROW WHEN (NEW.uses IS NOT NULL AND NEW.used > NEW.uses AND NEW.used > OLD.used
      AND NEW.rekeyed = OLD.rekeyed)
  EXECUTE FUNCTION core_allowance_refuse_spend();

-- core_allowance_use ------------------------------------------------------------------------------

-- core_allowance_refuse_use (0533): the message carries the reason as JSON; the instant is written as the code writes it (toISOString's form)
CREATE FUNCTION core_allowance_refuse_use() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM core_allowance a
    WHERE a.object_type = NEW.object_type AND a.record_id = NEW.record_id
      AND a.person_id = NEW.person_id AND a.live AND NOT a.trashed
      AND (a.valid_from IS NULL OR a.valid_from <= NEW.at)
      AND (a.valid_until IS NULL OR NEW.at < a.valid_until)
      AND (a.from_date IS NULL OR a.from_date <= NEW.at_date)
      AND (a.until_date IS NULL OR NEW.at_date <= a.until_date)
  ) OR NOT EXISTS (
    SELECT 1 FROM core_person p WHERE p.id = NEW.person_id AND p.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION '%', format('core_allowance_refused %s', json_build_object(
      'reason', coalesce((
        SELECT CASE
          WHEN a.person_id IS DISTINCT FROM NEW.person_id THEN 'not_theirs'
          WHEN NOT EXISTS (
            SELECT 1 FROM core_person p WHERE p.id = NEW.person_id AND p.deleted_at IS NULL
          ) THEN 'not_live'
          WHEN NOT a.live OR a.trashed THEN 'not_live'
          WHEN (a.valid_from IS NOT NULL AND NEW.at < a.valid_from)
            OR (a.from_date IS NOT NULL AND NEW.at_date < a.from_date) THEN 'not_yet_valid'
          ELSE 'ended'
        END
        FROM core_allowance a
        WHERE a.object_type = NEW.object_type AND a.record_id = NEW.record_id
      ), 'no_holder'),
      'object', NEW.object_type,
      'record', NEW.record_id,
      'at', to_char(NEW.at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    ));
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_allowance_refuse_use BEFORE INSERT ON core_allowance_use
  FOR EACH ROW
  EXECUTE FUNCTION core_allowance_refuse_use();

-- core_subscription_cool_off ----------------------------------------------------------------------

-- core_subscription_cool_off_one (0856): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_subscription_cool_off_one() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_subscription_cool_off
      WHERE subscription_id = NEW.subscription_id) THEN
    RAISE EXCEPTION 'core_cool_off_exists';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_subscription_cool_off_one BEFORE INSERT ON core_subscription_cool_off
  FOR EACH ROW
  EXECUTE FUNCTION core_subscription_cool_off_one();

-- core_subscription_cool_off_once (0856)
CREATE FUNCTION core_subscription_cool_off_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_subscription_cool_off
      WHERE holder_person_id = NEW.holder_person_id AND state = 'ended'
      AND subscription_id != NEW.subscription_id) THEN
    RAISE EXCEPTION 'core_cool_off_used';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_subscription_cool_off_11_once BEFORE UPDATE OF state ON core_subscription_cool_off
  FOR EACH ROW WHEN (NEW.holder_person_id IS NOT NULL AND NEW.state = 'ended'
      AND OLD.state != 'ended')
  EXECUTE FUNCTION core_subscription_cool_off_once();

-- core_subscription_cool_off_final (0856)
CREATE FUNCTION core_subscription_cool_off_final() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_cool_off_final';
END
$$;
CREATE TRIGGER core_subscription_cool_off_10_final BEFORE UPDATE OF state ON core_subscription_cool_off
  FOR EACH ROW WHEN ((OLD.state = 'ended' AND NEW.state != 'ended') OR (OLD.state = 'lapsed'
      AND NEW.state NOT IN ('lapsed', 'ended')))
  EXECUTE FUNCTION core_subscription_cool_off_final();

-- core_subscription_checkout ----------------------------------------------------------------------

-- core_agreement_guest_settle_subscription (1032): a guest's acceptance takes the Person the paid checkout made. It writes core_agreement_acceptance, whose triggers only refuse, so recursion cannot reach back here
CREATE FUNCTION core_agreement_guest_settle_subscription() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_agreement_acceptance SET person_id = CASE (
      SELECT v.who FROM core_agreement_version v
      WHERE v.id = core_agreement_acceptance.version_id)
    WHEN 'payer' THEN NEW.payer_person_id ELSE NEW.holder_person_id END
  WHERE subscription_checkout = NEW.id AND "by" = 'guest' AND person_id IS NULL
    AND erased_at IS NULL;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_agreement_guest_settle_subscription AFTER UPDATE OF subscription_ref ON core_subscription_checkout
  FOR EACH ROW WHEN (NEW.subscription_ref IS NOT NULL)
  EXECUTE FUNCTION core_agreement_guest_settle_subscription();
