-- Stage 185 (ADR 2452): where a sale at the desk was made. `core_order.location` is where an order
-- belongs, whose prices it is at: a member's home. Somebody from one location who buys a drink at
-- another takes it off that one's shelf. Null: sold where it belongs. Adds only, and can be left in
-- place by the version before.
ALTER TABLE core_order ADD COLUMN sold_at text COLLATE "C";
