-- Stage 160 (ADRs 2200 to 2203): joining fees, amounts that wait for someone's next payment, and
-- what is owed when a payment fails.
--
-- Only adds: three tables and one column that is null on every row there. A release before this one
-- reads none of them, so a rollback is safe; what waits then stays waiting until this release runs
-- again.

-- The joining fees agreed when the provider's page was opened: [{"id", "name", "amount"}], minor
-- units. Null: none. The first invoice is split by them, whatever the plan says later.
ALTER TABLE core_subscription_checkout ADD COLUMN fees jsonb;

-- 1. `core_pending_charge`: one amount for one person's next payment. The row is written first and
--    given to the provider by the minute cron, so nothing is charged that is not here. An invoice
--    that carries it makes it `taken`, once, by the order that invoice became. With no payment
--    coming it is an order of its own to pay (`ordered`).
CREATE TABLE core_pending_charge (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  amount bigint NOT NULL CHECK (amount > 0),
  currency text COLLATE "C" NOT NULL,
  -- What the person reads: "Late cancel (Spin, Tue 2 Feb)".
  title text COLLATE "C" NOT NULL,
  source text COLLATE "C" NOT NULL CHECK (source IN ('rule', 'staff')),
  -- The rule that asked, and what it was asked for, once: "payment_failed:<invoice>".
  rule text COLLATE "C",
  occasion text COLLATE "C" UNIQUE,
  added_by text COLLATE "C",
  state text COLLATE "C" NOT NULL CHECK (state IN ('waiting', 'taken', 'ordered', 'removed')),
  -- Whose next payment carries it. Null once it is an order of its own.
  subscription_id text COLLATE "C",
  -- As the subscription's plan is taxed; null: no tax worked out.
  tax_code text COLLATE "C",
  -- Given to the provider: when it was last tried, and the provider's reference once it has it.
  claimed_at timestamptz,
  provider_ref text COLLATE "C",
  -- The invoice that carries it (paid or not yet), and the order it was paid in or became.
  invoice_ref text COLLATE "C",
  order_id text COLLATE "C",
  created_at timestamptz NOT NULL,
  settled_at timestamptz,
  removed_by text COLLATE "C",
  removed_reason text COLLATE "C",
  CHECK ((state = 'waiting') = (settled_at IS NULL)),
  CHECK (source <> 'rule' OR rule IS NOT NULL)
);
CREATE INDEX core_pending_charge_person ON core_pending_charge (person_id, state);
CREATE INDEX core_pending_charge_waiting ON core_pending_charge (subscription_id) WHERE state = 'waiting';

-- A charge settles once. One being given to the provider (claimed, no reference yet) is not taken off
-- until it is known whether the provider has it.
CREATE FUNCTION core_pending_charge_settles() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.state <> 'waiting'
      OR (NEW.state = 'removed' AND OLD.claimed_at IS NOT NULL AND OLD.provider_ref IS NULL) THEN
    RAISE EXCEPTION 'core_pending_charge_settled';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_pending_charge_settles BEFORE UPDATE OF state ON core_pending_charge
  FOR EACH ROW WHEN (NEW.state IS DISTINCT FROM OLD.state)
  EXECUTE FUNCTION core_pending_charge_settles();

-- 2. `core_owed_payment`: a subscription's payment that failed, until it is paid, written off by
--    staff or withdrawn. One row per invoice, however often the provider tries it.
CREATE TABLE core_owed_payment (
  id text COLLATE "C" PRIMARY KEY,
  provider text COLLATE "C" NOT NULL,
  invoice_ref text COLLATE "C" NOT NULL,
  subscription_id text COLLATE "C" NOT NULL,
  person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE CASCADE,
  amount bigint NOT NULL CHECK (amount > 0),
  currency text COLLATE "C" NOT NULL,
  title text COLLATE "C" NOT NULL,
  attempts bigint NOT NULL DEFAULT 0,
  next_attempt_at timestamptz,
  -- The provider's own page for this invoice.
  pay_url text COLLATE "C",
  owed_since timestamptz NOT NULL,
  observed_at timestamptz NOT NULL,
  settled_at timestamptz,
  settled_how text COLLATE "C" CHECK (settled_how IN ('paid', 'written_off')),
  settled_by text COLLATE "C",
  settled_reason text COLLATE "C",
  -- Staff were told it has been owed for as long as the business set.
  staff_told_at timestamptz,
  UNIQUE (provider, invoice_ref),
  CHECK ((settled_at IS NULL) = (settled_how IS NULL))
);
CREATE INDEX core_owed_payment_person ON core_owed_payment (person_id) WHERE settled_at IS NULL;
CREATE INDEX core_owed_payment_since ON core_owed_payment (owed_since) WHERE settled_at IS NULL;

-- 3. `core_owing_mail`: the host's own email about money owed: one when a payment fails, and those
--    staff send from "Owes money" (as core_person_stop_mail).
CREATE TABLE core_owing_mail (
  id text COLLATE "C" PRIMARY KEY,
  person_id text COLLATE "C" NOT NULL REFERENCES core_person (id) ON DELETE CASCADE,
  what text COLLATE "C" NOT NULL CHECK (what IN ('failed', 'staff')),
  -- The payment that failed (`failed`).
  owed_id text COLLATE "C" REFERENCES core_owed_payment (id) ON DELETE CASCADE,
  to_address text COLLATE "C" NOT NULL,
  -- What staff wrote (`staff`); the words of `failed` are made when it is sent.
  words text COLLATE "C",
  sent_by text COLLATE "C",
  state text COLLATE "C" NOT NULL CHECK (state IN ('queued', 'sending', 'sent', 'waiting', 'failed', 'cancelled')),
  send_key text COLLATE "C" NOT NULL UNIQUE,
  attempts bigint NOT NULL DEFAULT 0,
  next_at timestamptz,
  claimed_at timestamptz,
  sent_at timestamptz,
  pending_action_id text COLLATE "C",
  error text COLLATE "C",
  created_at timestamptz NOT NULL,
  UNIQUE (owed_id, what)
);
CREATE INDEX core_owing_mail_due ON core_owing_mail (state, next_at);
CREATE INDEX core_owing_mail_person ON core_owing_mail (person_id, created_at);
