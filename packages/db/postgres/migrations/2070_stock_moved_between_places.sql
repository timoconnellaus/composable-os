-- Stage 105 (ADR 1890): stock moved from one place to another. A transfer is two movements (ADR
-- 1387): what leaves the place it was sent from (`moved_out`) and what arrives where it was
-- received (`moved_in`). They are kinds of their own, so a move between a business's own places
-- is never read as stock used, written off or bought in.
ALTER TABLE core_stock_movement DROP CONSTRAINT core_stock_movement_kind_check;
ALTER TABLE core_stock_movement ADD CONSTRAINT core_stock_movement_kind_check CHECK (
  kind IN (
    'opening', 'received', 'sold', 'returned', 'written_off', 'counted', 'adjusted', 'used',
    'moved_out', 'moved_in'
  )
);
