-- Migration 1631: a screen's settings (stage 83 step 5, ADR 1032's note of 2026-12-09). Nothing
-- here touches core_write_guard.
--
-- Each paired screen (core_device of use `screen`, migration 1630) may have one row here, set by
-- staff with screens:control (`screen.configure`) and read by the screen itself with what it shows
-- (`screen.current`):
--   - its home view: the view it goes back to (the remote's Back from a top view, and the start of
--     the day), a view key (`<pack>.<view>`) and its arguments as JSON, as `showing` keeps one;
--   - its idle hours: from and until (local `HH:MM` in the business's time zone; until may be
--     earlier than from, past midnight), when the screen shows its quiet page whatever it was told;
--   - the interval a carousel turns at (slides, and later the semi-private carousel), in seconds.
-- A screen without a row has none of them and the default interval (15 seconds). Revoking a screen
-- leaves its row, which nothing reads again: a screen paired again is a new device.
--
-- Not a record: no rec_* view reads it.

CREATE TABLE core_screen_settings (
  device_id TEXT PRIMARY KEY,
  home_view TEXT CHECK (home_view IS NULL OR length(home_view) BETWEEN 3 AND 81),
  home_args TEXT CHECK (home_args IS NULL OR (length(home_args) <= 4000
    AND json_valid(home_args) AND json_type(home_args) = 'object')),
  idle_from TEXT CHECK (idle_from IS NULL OR (length(idle_from) = 5
    AND idle_from GLOB '[0-2][0-9]:[0-5][0-9]' AND idle_from <= '23:59')),
  idle_until TEXT CHECK (idle_until IS NULL OR (length(idle_until) = 5
    AND idle_until GLOB '[0-2][0-9]:[0-5][0-9]' AND idle_until <= '23:59')),
  interval_seconds INTEGER NOT NULL DEFAULT 15 CHECK (interval_seconds BETWEEN 5 AND 300),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((home_view IS NULL) = (home_args IS NULL)),
  CHECK ((idle_from IS NULL) = (idle_until IS NULL)),
  CHECK (idle_from IS NULL OR idle_from <> idle_until)
);
