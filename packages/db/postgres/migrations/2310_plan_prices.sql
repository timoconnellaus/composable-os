-- Stage 151 (ADRs 2110 to 2113): a plan has several prices. How often a price is paid and how long
-- it lasts are written on the subscription when it starts, and never change with the plan after.
--
-- Only adds: every subscription there keeps what it had, paid every 1 of its interval, with no
-- contract and no later price. Two checks and one list of kinds allow more than before (a price of
-- nothing, a move the host makes at an agreed date), so every row there passes them. It is marked
-- breaking all the same (stage 70): a release before this one would read a price paid every 2 weeks
-- as paid every week, and does not know a `move`, so a rollback must not cross it.
-- cos: breaking
ALTER TABLE core_subscription
  ADD COLUMN interval_count bigint NOT NULL DEFAULT 1 CHECK (interval_count BETWEEN 1 AND 52),
  -- The pack's price record it was started on (`sellable.recurring.prices`). Null: a plan with one
  -- price of its own.
  ADD COLUMN price_id text COLLATE "C",
  -- The contract's last moment, or null with no contract.
  ADD COLUMN committed_until timestamptz,
  -- The price it moves to, as it was agreed at the start, and when. All null when it does not move;
  -- cleared once it has moved.
  ADD COLUMN moves_at timestamptz,
  ADD COLUMN then_price_id text COLLATE "C",
  ADD COLUMN then_amount bigint CHECK (then_amount IS NULL OR then_amount >= 0),
  ADD COLUMN then_interval text COLLATE "C" CHECK (then_interval IS NULL OR then_interval IN ('week', 'month', 'year')),
  ADD COLUMN then_interval_count bigint CHECK (then_interval_count IS NULL OR then_interval_count BETWEEN 1 AND 52),
  ADD CONSTRAINT core_subscription_then_check CHECK (
    (moves_at IS NULL) = (then_amount IS NULL)
    AND (moves_at IS NULL) = (then_interval IS NULL)
    AND (moves_at IS NULL) = (then_interval_count IS NULL)
  );
ALTER TABLE core_subscription DROP CONSTRAINT core_subscription_amount_check;
ALTER TABLE core_subscription ADD CONSTRAINT core_subscription_amount_check CHECK (amount >= 0);

ALTER TABLE core_subscription_checkout
  ADD COLUMN interval_count bigint NOT NULL DEFAULT 1 CHECK (interval_count BETWEEN 1 AND 52),
  ADD COLUMN price_id text COLLATE "C",
  ADD COLUMN committed_until timestamptz,
  -- How long the price lasts before it moves: counted from the first full payment, so the date is
  -- worked out when the subscription starts.
  ADD COLUMN moves_after_unit text COLLATE "C" CHECK (moves_after_unit IS NULL OR moves_after_unit IN ('weeks', 'months', 'payments')),
  ADD COLUMN moves_after bigint CHECK (moves_after IS NULL OR moves_after > 0),
  ADD COLUMN then_price_id text COLLATE "C",
  ADD COLUMN then_amount bigint CHECK (then_amount IS NULL OR then_amount >= 0),
  ADD COLUMN then_interval text COLLATE "C" CHECK (then_interval IS NULL OR then_interval IN ('week', 'month', 'year')),
  ADD COLUMN then_interval_count bigint CHECK (then_interval_count IS NULL OR then_interval_count BETWEEN 1 AND 52),
  -- A shared payment day: what is paid at the start, for the days until the first shared day.
  ADD COLUMN first_amount bigint CHECK (first_amount IS NULL OR first_amount >= 0),
  ADD COLUMN first_until timestamptz,
  ADD CONSTRAINT core_subscription_checkout_first_check CHECK ((first_amount IS NULL) = (first_until IS NULL)),
  ADD CONSTRAINT core_subscription_checkout_then_check CHECK (
    (moves_after IS NULL) = (then_amount IS NULL)
    AND (moves_after IS NULL) = (moves_after_unit IS NULL)
    AND (moves_after IS NULL) = (then_interval IS NULL)
    AND (moves_after IS NULL) = (then_interval_count IS NULL)
  );
ALTER TABLE core_subscription_checkout DROP CONSTRAINT core_subscription_checkout_amount_check;
ALTER TABLE core_subscription_checkout ADD CONSTRAINT core_subscription_checkout_amount_check CHECK (amount >= 0);

-- A change to another price: what it is paid every, and the contract it brings.
ALTER TABLE core_subscription_change
  ADD COLUMN from_interval text COLLATE "C" CHECK (from_interval IS NULL OR from_interval IN ('week', 'month', 'year')),
  ADD COLUMN from_interval_count bigint CHECK (from_interval_count IS NULL OR from_interval_count BETWEEN 1 AND 52),
  ADD COLUMN to_price_id text COLLATE "C",
  ADD COLUMN to_interval text COLLATE "C" CHECK (to_interval IS NULL OR to_interval IN ('week', 'month', 'year')),
  ADD COLUMN to_interval_count bigint CHECK (to_interval_count IS NULL OR to_interval_count BETWEEN 1 AND 52),
  ADD COLUMN to_committed_until timestamptz,
  -- A move whose date falls inside a period: the last payment at the old price, for the days left.
  ADD COLUMN part_amount bigint CHECK (part_amount IS NULL OR part_amount >= 0);
ALTER TABLE core_subscription_change DROP CONSTRAINT core_subscription_change_kind_check;
ALTER TABLE core_subscription_change ADD CONSTRAINT core_subscription_change_kind_check
  CHECK (kind IN ('upgrade', 'downgrade', 'pause', 'move'));
ALTER TABLE core_subscription_change DROP CONSTRAINT core_subscription_change_from_amount_check;
ALTER TABLE core_subscription_change ADD CONSTRAINT core_subscription_change_from_amount_check CHECK (from_amount >= 0);
ALTER TABLE core_subscription_change DROP CONSTRAINT core_subscription_change_to_amount_check;
ALTER TABLE core_subscription_change ADD CONSTRAINT core_subscription_change_to_amount_check CHECK (to_amount IS NULL OR to_amount >= 0);

-- A plan paid once, upfront: an ordinary order line that names its price and how long it gives.
-- `price_id` is how the host tells such an order from any other.
ALTER TABLE core_order_line
  ADD COLUMN price_id text COLLATE "C",
  ADD COLUMN lasts_unit text COLLATE "C" CHECK (lasts_unit IS NULL OR lasts_unit IN ('weeks', 'months')),
  ADD COLUMN lasts bigint CHECK (lasts IS NULL OR lasts > 0),
  ADD CONSTRAINT core_order_line_upfront_check CHECK (
    (price_id IS NULL) = (lasts IS NULL) AND (price_id IS NULL) = (lasts_unit IS NULL)
  );
-- When what the line gave ends by itself. Null: it does not, or it has been ended.
ALTER TABLE core_order_grant ADD COLUMN ends_at timestamptz;

-- The minute sweep's two reads (subscriptions/moves.ts, orders/upfront.ts).
CREATE INDEX core_subscription_moves_idx ON core_subscription (moves_at) WHERE moves_at IS NOT NULL;
CREATE INDEX core_order_grant_ends_idx ON core_order_grant (ends_at) WHERE ends_at IS NOT NULL;
-- Whether someone holds a plan paid upfront (subscriptions/access.ts).
CREATE INDEX core_order_line_price_idx ON core_order_line (object_type, order_id) WHERE price_id IS NOT NULL;

-- The subscription as it is read: what it is paid every, its contract and the price it moves to.
CREATE OR REPLACE VIEW rec_subscription AS
SELECT
  s.id, s.payer_person_id, s.holder_person_id, s.email, s.placed_as, s.plan_object, s.plan_id,
  s.plan_title, s.amount, s.currency, s.interval, s.tax_code IS NOT NULL AS taxed, s.state,
  s.provider, s.provider_ref, s.trial_end, s.current_period_start, s.current_period_end,
  s.cancel_at_period_end, s.cancel_at, s.canceled_at, s.ended_at, s.end_reason, s.action_url,
  s.failing_since, s.created_at, s.updated_at,
  c.id AS change_id,
  c.kind AS change_kind,
  CASE
    WHEN c.state IN ('requested', 'waiting')
      AND c.expires_at <= now() THEN 'lapsed'
    ELSE c.state
  END AS change_state,
  c.call_outcome AS change_call_outcome,
  -- Only while the change is open: a lapsed or withdrawn upgrade shows no page to pay.
  CASE
    WHEN c.state = 'requested' AND c.expires_at > now()
      THEN c.action_url
  END AS change_action_url,
  c.end_outcome AS change_end_outcome,
  c.to_plan_id AS change_to_plan_id,
  c.to_plan_title AS change_to_plan_title,
  c.to_amount AS change_to_amount,
  c.pause_from AS pause_from,
  c.pause_until AS pause_until,
  c.effective_at AS change_effective_at,
  c.requested_at AS change_requested_at,
  s.interval_count, s.price_id, s.committed_until,
  s.moves_at, s.then_amount, s.then_interval, s.then_interval_count,
  c.to_interval AS change_to_interval,
  c.to_interval_count AS change_to_interval_count
FROM core_subscription s
LEFT JOIN core_subscription_change c ON c.id = (
  SELECT x.id FROM core_subscription_change x
  WHERE x.subscription_id = s.id
    AND (x.state IN ('requested', 'waiting')
      OR (x.kind = 'pause' AND x.state = 'applied' AND s.state = 'paused'))
  ORDER BY x.state IN ('requested', 'waiting') DESC, x.requested_at DESC
  LIMIT 1
);
