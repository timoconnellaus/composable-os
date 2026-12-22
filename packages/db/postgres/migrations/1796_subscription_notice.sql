-- Notice on cancel (ADR 1751, proposed): the weeks of notice in force when a subscription's
-- checkout was opened, kept with it for good, as cooling_off_days is. Null: the plan's pack
-- declares no notice, or the subscription started before this column: no notice, it ends when its
-- period does. A setting changed later never reaches a subscription already started.
ALTER TABLE core_subscription_checkout
  ADD COLUMN notice_weeks bigint CHECK (notice_weeks IS NULL OR notice_weeks >= 0);
