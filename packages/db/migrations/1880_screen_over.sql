-- Migration 1880: a view over a screen's view (stage 83 step 5, ADR 1032's note of 2026-12-09).
-- Nothing here touches core_write_guard, and no rec_* view reads these columns.
--
-- A screen shows one view (`showing`, migration 1630). A view that declares `over` (a timer) may
-- also run over whatever the screen shows, drawn small at its edge: a coach starts a timer over a
-- class's program and the program stays up. That is a second row of state on the device, `over`:
-- the view key, its arguments as JSON, who set it and when, as `showing` is kept. The device check
-- lets the screen read that view's read tool, with exactly those arguments, beside the one it shows.
ALTER TABLE core_device ADD COLUMN over_view TEXT;
ALTER TABLE core_device ADD COLUMN over_args TEXT;
ALTER TABLE core_device ADD COLUMN over_by TEXT;
ALTER TABLE core_device ADD COLUMN over_at TEXT;
