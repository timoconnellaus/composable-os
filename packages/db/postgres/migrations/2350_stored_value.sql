-- Stage 155 (ADRs 2150 to 2154): money a person has with the business ("credit"), and gift cards.
--
-- Adds tables, one column and two read views, and CHANGES A RULE existing rows passed: the two
-- triggers that refused every payment and refund of method `stored_value` (migration 0952, ADR
-- 0694) now take one whose ledger entry is in the same batch, and a payment page may be opened for
-- less than an order's total by exactly the credit put towards it. A `voucher` row is refused as
-- before. It cannot be rolled back once credit has paid for something: the release before does not
-- know what a `stored_value` row means.
--
-- Whose the money is: `core_stored_value`, one `credit` row a person a currency, or one row a gift
-- card. What happened to it: `core_stored_value_entry`, append only. The balance is the sum of the
-- entries, kept on the row by trigger, and is never below zero whatever happens at once.

CREATE TABLE core_stored_value (
  id text COLLATE "C" PRIMARY KEY,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('credit', 'gift_card')),
  -- Whose credit it is. Null on a gift card (whoever has the code), and after an erase.
  person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE SET NULL,
  currency text COLLATE "C" NOT NULL CHECK (length(currency) = 3 AND currency = upper(currency)),
  balance bigint NOT NULL DEFAULT 0,
  -- The row a person's credit is added to. A merge brings the other person's row with it, marked
  -- not main: its history and what it holds on open orders stay as they were written.
  main boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  CONSTRAINT core_stored_value_not_below_zero CHECK (balance >= 0),
  CHECK (kind = 'credit' OR person_id IS NULL)
);
CREATE UNIQUE INDEX core_stored_value_person ON core_stored_value (person_id, currency)
  WHERE kind = 'credit' AND main AND person_id IS NOT NULL;
CREATE INDEX core_stored_value_person_idx ON core_stored_value (person_id) WHERE person_id IS NOT NULL;
-- Credit an erased person's order gave back: the minute's sweep takes it off.
CREATE INDEX core_stored_value_left ON core_stored_value (id)
  WHERE kind = 'credit' AND person_id IS NULL AND balance > 0;

-- One amount put in, and what is left of it: amounts run out on their own dates, and the one that
-- runs out first is used first. Made and kept by the entries' trigger, never written by the host.
CREATE TABLE core_stored_value_lot (
  id text COLLATE "C" PRIMARY KEY,
  stored_value_id text COLLATE "C" NOT NULL REFERENCES core_stored_value (id),
  remaining bigint NOT NULL,
  expires_at timestamptz,
  created_at timestamptz NOT NULL,
  CONSTRAINT core_stored_value_lot_not_below_zero CHECK (remaining >= 0)
);
CREATE INDEX core_stored_value_lot_of ON core_stored_value_lot (stored_value_id) WHERE remaining > 0;
CREATE INDEX core_stored_value_lot_expiry ON core_stored_value_lot (expires_at) WHERE remaining > 0;

-- What happened, one row each. `issue` and `refund` put an amount in (a lot of the entry's id);
-- the others name the lot they draw on or give back to. A `hold` keeps an amount for one order
-- until it is paid; paying writes its `release` and its `spend` together.
CREATE TABLE core_stored_value_entry (
  id text COLLATE "C" PRIMARY KEY,
  stored_value_id text COLLATE "C" NOT NULL REFERENCES core_stored_value (id),
  lot_id text COLLATE "C" NOT NULL,
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('issue', 'hold', 'spend', 'release', 'refund', 'expire', 'void')),
  amount bigint NOT NULL,
  -- Why it happened, as the host says it: staff gave it, a refund put there, a gift card added.
  rule text COLLATE "C" NOT NULL CHECK (rule IN ('staff', 'refund', 'order', 'gift_card', 'bought', 'expired', 'erased', 'reward')),
  order_id text COLLATE "C",
  payment_id text COLLATE "C",
  refund_id text COLLATE "C",
  -- The gift card an amount came from, when a card was added to someone's credit.
  from_id text COLLATE "C",
  -- When an amount put in runs out. Null: never.
  expires_at timestamptz,
  by_user text COLLATE "C",
  -- The approval it waited in, when a person gave more than they may on their own.
  approval text COLLATE "C",
  -- A person's own words. Blanked by an erase; nothing else of an entry ever changes.
  why text COLLATE "C",
  created_at timestamptz NOT NULL,
  CHECK (CASE WHEN kind IN ('issue', 'release', 'refund') THEN amount > 0 ELSE amount < 0 END),
  CHECK ((kind IN ('issue', 'refund')) = (lot_id = id)),
  CHECK (kind IN ('issue', 'refund') OR expires_at IS NULL),
  CHECK (kind NOT IN ('hold', 'release', 'spend') OR order_id IS NOT NULL OR rule = 'gift_card'),
  CHECK (kind <> 'refund' OR (refund_id IS NOT NULL AND payment_id IS NOT NULL))
);
CREATE INDEX core_stored_value_entry_of ON core_stored_value_entry (stored_value_id, created_at);
CREATE INDEX core_stored_value_entry_order ON core_stored_value_entry (order_id) WHERE order_id IS NOT NULL;
CREATE INDEX core_stored_value_entry_payment ON core_stored_value_entry (payment_id) WHERE payment_id IS NOT NULL;
CREATE INDEX core_stored_value_entry_refund ON core_stored_value_entry (refund_id) WHERE refund_id IS NOT NULL;
CREATE INDEX core_stored_value_entry_given ON core_stored_value_entry (by_user, created_at) WHERE kind = 'issue' AND rule = 'staff' AND approval IS NULL;
CREATE INDEX core_stored_value_entry_day ON core_stored_value_entry (created_at);

-- A gift card: who bought it, who it is for and the day it is sent. Its money is the
-- `core_stored_value` row of the same id. Erasing either person blanks their part.
CREATE TABLE core_gift_card (
  id text COLLATE "C" PRIMARY KEY REFERENCES core_stored_value (id),
  order_id text COLLATE "C" NOT NULL UNIQUE,
  amount bigint NOT NULL CHECK (amount > 0),
  -- `unpaid` until its order is paid; `void` when the order closed unpaid or was refunded.
  state text COLLATE "C" NOT NULL CHECK (state IN ('unpaid', 'live', 'void')),
  buyer_person_id text COLLATE "C" REFERENCES core_person (id) ON DELETE SET NULL,
  from_name text COLLATE "C",
  to_name text COLLATE "C",
  to_email text COLLATE "C",
  message text COLLATE "C",
  -- The day it is sent, in the business's time zone.
  send_on date NOT NULL,
  -- Its email: `none` until paid.
  mail text COLLATE "C" NOT NULL CHECK (mail IN ('none', 'queued', 'sending', 'sent', 'failed', 'cancelled')),
  mail_key text COLLATE "C" UNIQUE,
  mail_attempts bigint NOT NULL DEFAULT 0,
  mail_next_at timestamptz,
  mail_claimed_at timestamptz,
  mail_error text COLLATE "C",
  sent_at timestamptz,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);
CREATE INDEX core_gift_card_mail ON core_gift_card (mail, mail_next_at) WHERE mail IN ('queued', 'sending');
CREATE INDEX core_gift_card_buyer ON core_gift_card (buyer_person_id) WHERE buyer_person_id IS NOT NULL;

-- The codes that open a card, as hashes: a code is made when its email is sent and is in that email
-- only. Sending it again makes another and stops the ones before.
CREATE TABLE core_gift_card_code (
  code_hash text COLLATE "C" PRIMARY KEY,
  gift_card_id text COLLATE "C" NOT NULL REFERENCES core_gift_card (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL,
  stopped_at timestamptz
);
CREATE INDEX core_gift_card_code_card ON core_gift_card_code (gift_card_id);

-- The credit a payment page was opened with: the page asks for the rest.
ALTER TABLE core_order_checkout ADD COLUMN credit bigint NOT NULL DEFAULT 0;

-- The balance is what its entries add up to, and is not below zero. Two tills spending the last of
-- it at once: the second waits for the first, then is refused here.
CREATE FUNCTION core_stored_value_balance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.balance < 0 THEN
    RAISE EXCEPTION 'core_stored_value_short';
  ELSIF NEW.balance IS DISTINCT FROM (SELECT COALESCE(SUM(e.amount), 0)
      FROM core_stored_value_entry e WHERE e.stored_value_id = NEW.id) THEN
    RAISE EXCEPTION 'core_stored_value_ledger';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_stored_value_balance BEFORE INSERT OR UPDATE OF balance ON core_stored_value
  FOR EACH ROW
  EXECUTE FUNCTION core_stored_value_balance();

CREATE FUNCTION core_stored_value_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_stored_value_kept';
END
$$;
CREATE TRIGGER core_stored_value_kept BEFORE DELETE ON core_stored_value
  FOR EACH ROW
  EXECUTE FUNCTION core_stored_value_kept();
CREATE TRIGGER core_stored_value_entry_kept BEFORE DELETE ON core_stored_value_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_stored_value_kept();

CREATE FUNCTION core_stored_value_entry_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_stored_value_fixed';
END
$$;
CREATE TRIGGER core_stored_value_entry_fixed BEFORE UPDATE ON core_stored_value_entry
  FOR EACH ROW WHEN (to_jsonb(NEW) - 'why' IS DISTINCT FROM to_jsonb(OLD) - 'why'
      OR (NEW.why IS DISTINCT FROM OLD.why AND NEW.why IS NOT NULL))
  EXECUTE FUNCTION core_stored_value_entry_fixed();

-- An entry changes its row's balance and its lot, in its own statement. The row is locked first, so
-- everything read after it is what the last writer left.
CREATE FUNCTION core_stored_value_entry_apply() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE core_stored_value SET balance = balance + NEW.amount, updated_at = NEW.created_at
    WHERE id = NEW.stored_value_id;
  IF NEW.kind IN ('issue', 'refund') THEN
    INSERT INTO core_stored_value_lot (id, stored_value_id, remaining, expires_at, created_at)
      VALUES (NEW.id, NEW.stored_value_id, NEW.amount, NEW.expires_at, NEW.created_at);
  ELSE
    IF EXISTS (SELECT 1 FROM core_stored_value_lot l WHERE l.id = NEW.lot_id
        AND l.remaining + NEW.amount < 0) THEN
      RAISE EXCEPTION 'core_stored_value_short';
    END IF;
    UPDATE core_stored_value_lot SET remaining = remaining + NEW.amount
      WHERE id = NEW.lot_id AND stored_value_id = NEW.stored_value_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'core_stored_value_ledger';
    END IF;
  END IF;
  -- A release gives back what the order holds, and no more.
  IF NEW.kind = 'release' AND (SELECT SUM(e.amount) FROM core_stored_value_entry e
      WHERE e.order_id = NEW.order_id AND e.lot_id = NEW.lot_id
        AND e.kind IN ('hold', 'release')) > 0 THEN
    RAISE EXCEPTION 'core_stored_value_ledger';
  END IF;
  -- A refund puts back what the payment took from this row, and no more.
  IF NEW.kind = 'refund' AND (SELECT SUM(e.amount) FROM core_stored_value_entry e
      WHERE e.payment_id = NEW.payment_id AND e.stored_value_id = NEW.stored_value_id
        AND e.kind IN ('spend', 'refund')) > 0 THEN
    RAISE EXCEPTION 'core_stored_value_ledger';
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER core_stored_value_entry_apply AFTER INSERT ON core_stored_value_entry
  FOR EACH ROW
  EXECUTE FUNCTION core_stored_value_entry_apply();

-- A gift card and a refund of it, asked for in the same moment. Both lock the card's row, so the
-- second reads what the first left: a refund only of a whole card, a use only with no refund open.
CREATE FUNCTION core_gift_card_whole(card text, amount bigint) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM core_stored_value WHERE id = card FOR UPDATE;
  IF amount IS DISTINCT FROM (SELECT s.balance FROM core_stored_value s WHERE s.id = card) THEN
    RAISE EXCEPTION 'core_stored_value_short';
  END IF;
END;
$$;

CREATE FUNCTION core_gift_card_usable(card text, at timestamptz) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM core_stored_value WHERE id = card FOR UPDATE;
  IF EXISTS (SELECT 1 FROM core_gift_card g
      JOIN core_order_refund r ON r.order_id = g.order_id AND r.status = 'requested'
      JOIN core_pending_action p ON p.id = r.pending_action_id
      JOIN core_order_payment o ON o.order_id = r.order_id AND o.payment_ref = r.payment_ref
        AND o.outcome = 'applied'
      WHERE g.id = card
        AND (p.status = 'applied' OR (p.status = 'pending' AND p.expires_at > at))) THEN
    RAISE EXCEPTION 'core_stored_value_short';
  END IF;
END;
$$;

-- What one member of staff has given on their own since a day, as it was read when their limit was judged: two
-- gifts at once cannot both fit under it.
CREATE FUNCTION core_stored_value_given(given_by text, given_since timestamptz, expected bigint)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF expected IS DISTINCT FROM (SELECT COALESCE(SUM(e.amount), 0) FROM core_stored_value_entry e
      WHERE e.kind = 'issue' AND e.rule = 'staff' AND e.approval IS NULL
        AND e.by_user = given_by
        AND e.created_at >= given_since) THEN
    RAISE EXCEPTION 'core_stored_value_given';
  END IF;
END
$$;

-- A payment by stored value: the entries that spent it are there first, for exactly its amount.
CREATE OR REPLACE FUNCTION core_order_payment_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.method = 'stored_value' AND NEW.stored_value_id IS NOT NULL
      AND NEW.amount = (SELECT - SUM(e.amount) FROM core_stored_value_entry e
        WHERE e.payment_id = NEW.event_id AND e.kind = 'spend'
          AND e.stored_value_id = NEW.stored_value_id AND e.order_id = NEW.order_id) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'core_order_payment_ledger';
END
$$;

-- A refund into stored value: the entries that put it there are there first, for exactly its
-- amount: back to what paid (`refund`), or a card's payment given as credit (`issue`).
CREATE OR REPLACE FUNCTION core_order_refund_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.method = 'stored_value' AND NEW.status = 'confirmed'
      AND NEW.amount = (SELECT SUM(e.amount) FROM core_stored_value_entry e
        WHERE e.refund_id = NEW.id AND e.kind IN ('refund', 'issue')
          AND e.order_id = NEW.order_id) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'core_order_payment_ledger';
END
$$;

-- A payment page asks for the whole price or the deposit, less the credit held on the order that
-- the page says it was opened with.
CREATE OR REPLACE FUNCTION core_order_checkout_amount() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.kind = 'full' AND NEW.amount + NEW.credit IS DISTINCT FROM (SELECT total FROM core_order
      WHERE id = NEW.order_id)) OR (NEW.kind = 'deposit'
      AND NEW.amount + NEW.credit IS DISTINCT FROM (SELECT CASE WHEN deposit < total
      THEN deposit END FROM core_order WHERE id = NEW.order_id)) THEN
    RAISE EXCEPTION 'core_order_checkout_stale';
  END IF;
  IF NEW.credit < 0 OR (NEW.credit > 0 AND NEW.credit > (SELECT COALESCE(- SUM(e.amount), 0)
      FROM core_stored_value_entry e WHERE e.order_id = NEW.order_id
        AND e.kind IN ('hold', 'release'))) THEN
    RAISE EXCEPTION 'core_order_checkout_stale';
  END IF;
  RETURN NEW;
END
$$;

-- For reports: what is owed and what moved. No name, code, address or message is in either.
CREATE VIEW rec_stored_value AS
SELECT
  s.id, s.kind, s.person_id, s.currency, s.balance, g.order_id, g.amount AS card_amount,
  g.state AS card_state, g.send_on, g.sent_at, s.created_at
FROM core_stored_value s
LEFT JOIN core_gift_card g ON g.id = s.id;

CREATE VIEW rec_stored_value_entry AS
SELECT
  e.id, e.stored_value_id, s.kind AS stored_value_kind, s.person_id, s.currency, e.kind, e.rule,
  e.amount, e.order_id, e.payment_id, e.refund_id, e.expires_at, e.created_at
FROM core_stored_value_entry e
JOIN core_stored_value s ON s.id = e.stored_value_id;
