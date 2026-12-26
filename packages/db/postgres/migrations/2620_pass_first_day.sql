-- Stage 182 (ADR 2420): the first day of a pass whose buyer picks it when they buy it, kept on the
-- order's line until the payment grants the pass.
--
-- Adds a column only; a release before this one runs on this schema.
ALTER TABLE core_order_line ADD COLUMN first_day date;
