-- Migration 1630: screens (stage 83 step 4, ADR 1030 decision 7, ADR 1032). Nothing here touches
-- core_write_guard.
--
-- A screen (the TV on a gym's wall) is an enrolled device (core_device, migration 1130) of a new
-- use, `screen`. What it shows is one row of state here: `showing`, a view key (`<pack>.<view>`, a
-- view a pack declares in `screenViews`), its arguments as JSON, who set it (a staff user's id, or
-- the screen's own device id for a view it chose itself, ADR 1030 as amended 2026-12-09) and when.
-- The device check (packages/core/src/devices/caller.ts) reads it on every call the screen makes:
-- the screen reaches only the read of the view it shows, with exactly those arguments.
--
-- SQLite cannot alter a CHECK constraint, so core_device is rebuilt with the same rows, as migration
-- 1740 rebuilt core_agent_job. No foreign key names core_device. Its triggers and indexes are made
-- again as migration 1130 made them; the one trigger on another table that reads core_device
-- (core_device_guard_check) is dropped first and made again after, so the rename sees no trigger
-- naming a table that is not there. A device of use `screen` stays one: no change of use moves a
-- device to or from it (an admin revokes a screen and pairs it again).
--
-- Pairing (`screen.pairStart`, `screen.pair`, `screen.pairPoll`): the TV page at the desk
-- origin's /screen, holding no credential, asks for a pairing and shows its 6-character code; the
-- TV keeps the pairing's secret in a cookie. An admin types the code with a name; the host makes
-- the device row (use `screen`, its enrolment code hash the pairing secret's own HMAC under its own
-- purpose) and marks the pairing. The TV's next poll claims the device as /enrol does. Codes and
-- secrets are HMACs under DESK_SECRET, never in the clear. Wrong codes lock the admin out for a
-- while (`core_screen_pair_lock`), as wrong desk codes lock a tablet (ADR 0780).
--
-- None of these tables is a record: no rec_* view reads them.

DROP TRIGGER IF EXISTS core_device_guard_check;

CREATE TABLE core_device_next (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  use TEXT NOT NULL CHECK (use IN ('signing', 'role', 'till', 'screen')),
  role TEXT CHECK (role IS NULL OR length(role) BETWEEN 3 AND 80),
  enrolled_by TEXT NOT NULL,
  enrolled_at TEXT NOT NULL,
  enrol_code_hash TEXT CHECK (enrol_code_hash IS NULL OR length(enrol_code_hash) = 64),
  enrol_expires_at TEXT NOT NULL,
  claimed_at TEXT,
  credential_hash TEXT CHECK (credential_hash IS NULL OR length(credential_hash) = 64),
  pending_credential_hash TEXT
    CHECK (pending_credential_hash IS NULL OR length(pending_credential_hash) = 64),
  previous_credential_hash TEXT
    CHECK (previous_credential_hash IS NULL OR length(previous_credential_hash) = 64),
  rotated_at TEXT,
  last_seen_at TEXT,
  claim_user_agent TEXT CHECK (claim_user_agent IS NULL OR length(claim_user_agent) <= 400),
  claim_address TEXT CHECK (claim_address IS NULL OR length(claim_address) <= 64),
  last_user_agent TEXT CHECK (last_user_agent IS NULL OR length(last_user_agent) <= 400),
  last_address TEXT CHECK (last_address IS NULL OR length(last_address) <= 64),
  flags TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(flags) AND json_type(flags) = 'array'),
  bad_codes INTEGER NOT NULL DEFAULT 0 CHECK (bad_codes >= 0),
  bad_codes_since TEXT,
  locked_until TEXT,
  revoked_at TEXT,
  revoked_by TEXT,
  revoke_reason TEXT CHECK (revoke_reason IN ('admin', 'clone', 'lapsed')),
  -- A screen's view (`<pack>.<view>`), its arguments (a JSON object), who set it (a user, or the
  -- screen itself) and when. None until staff (or the screen) first show something.
  showing_view TEXT CHECK (showing_view IS NULL OR length(showing_view) BETWEEN 3 AND 81),
  showing_args TEXT CHECK (showing_args IS NULL OR (length(showing_args) <= 4000
    AND json_valid(showing_args) AND json_type(showing_args) = 'object')),
  showing_by TEXT,
  showing_at TEXT,
  CHECK ((use = 'role') = (role IS NOT NULL)),
  CHECK ((revoked_at IS NULL) = (revoke_reason IS NULL)),
  CHECK (claimed_at IS NOT NULL OR credential_hash IS NULL),
  CHECK (claimed_at IS NULL OR enrol_code_hash IS NULL),
  CHECK (use = 'screen' OR showing_view IS NULL),
  CHECK ((showing_view IS NULL) = (showing_args IS NULL)
    AND (showing_view IS NULL) = (showing_at IS NULL))
);

INSERT INTO core_device_next
  (id, name, use, role, enrolled_by, enrolled_at, enrol_code_hash, enrol_expires_at, claimed_at,
   credential_hash, pending_credential_hash, previous_credential_hash, rotated_at, last_seen_at,
   claim_user_agent, claim_address, last_user_agent, last_address, flags, bad_codes,
   bad_codes_since, locked_until, revoked_at, revoked_by, revoke_reason)
SELECT id, name, use, role, enrolled_by, enrolled_at, enrol_code_hash, enrol_expires_at, claimed_at,
  credential_hash, pending_credential_hash, previous_credential_hash, rotated_at, last_seen_at,
  claim_user_agent, claim_address, last_user_agent, last_address, flags, bad_codes,
  bad_codes_since, locked_until, revoked_at, revoked_by, revoke_reason
FROM core_device;

DROP TABLE core_device;
ALTER TABLE core_device_next RENAME TO core_device;

CREATE INDEX core_device_credential_idx ON core_device (credential_hash)
  WHERE credential_hash IS NOT NULL;
CREATE INDEX core_device_previous_idx ON core_device (previous_credential_hash)
  WHERE previous_credential_hash IS NOT NULL;
CREATE INDEX core_device_pending_idx ON core_device (pending_credential_hash)
  WHERE pending_credential_hash IS NOT NULL;
CREATE INDEX core_device_enrol_idx ON core_device (enrol_code_hash)
  WHERE enrol_code_hash IS NOT NULL;
CREATE INDEX core_device_list_idx ON core_device (revoked_at, enrolled_at);

-- As migration 1130: a new device is not yet claimed or revoked, and has its enrolment code.
CREATE TRIGGER core_device_new
BEFORE INSERT ON core_device
BEGIN
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM core_device d WHERE d.id = NEW.id)
      THEN RAISE(ABORT, 'core_device_fixed')
    WHEN NEW.claimed_at IS NOT NULL OR NEW.credential_hash IS NOT NULL
      OR NEW.previous_credential_hash IS NOT NULL OR NEW.pending_credential_hash IS NOT NULL
      OR NEW.revoked_at IS NOT NULL
      OR NEW.enrol_code_hash IS NULL
      THEN RAISE(ABORT, 'core_device_fixed')
  END;
END;

-- As migration 1130, and: a screen stays a screen, and nothing else becomes one.
CREATE TRIGGER core_device_no_update
BEFORE UPDATE ON core_device
BEGIN
  SELECT CASE
    WHEN NEW.id IS NOT OLD.id OR NEW.enrolled_by IS NOT OLD.enrolled_by
      OR NEW.enrolled_at IS NOT OLD.enrolled_at OR NEW.enrol_expires_at IS NOT OLD.enrol_expires_at
      THEN RAISE(ABORT, 'core_device_fixed')
    WHEN OLD.claimed_at IS NOT NULL AND NEW.claimed_at IS NOT OLD.claimed_at
      THEN RAISE(ABORT, 'core_device_fixed')
    WHEN NEW.enrol_code_hash IS NOT NULL AND NEW.enrol_code_hash IS NOT OLD.enrol_code_hash
      THEN RAISE(ABORT, 'core_device_fixed')
    WHEN OLD.revoked_at IS NOT NULL AND (NEW.revoked_at IS NOT OLD.revoked_at
        OR NEW.revoke_reason IS NOT OLD.revoke_reason OR NEW.revoked_by IS NOT OLD.revoked_by
        OR NEW.credential_hash IS NOT NULL OR NEW.previous_credential_hash IS NOT NULL
        OR NEW.pending_credential_hash IS NOT NULL OR NEW.enrol_code_hash IS NOT NULL)
      THEN RAISE(ABORT, 'core_device_fixed')
    WHEN (OLD.use = 'screen') IS NOT (NEW.use = 'screen')
      THEN RAISE(ABORT, 'core_device_fixed')
  END;
END;

CREATE TRIGGER core_device_no_delete
BEFORE DELETE ON core_device
BEGIN
  SELECT RAISE(ABORT, 'core_device_fixed');
END;

CREATE TRIGGER core_device_revoked_ends_sessions
AFTER UPDATE OF revoked_at ON core_device
WHEN OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL
BEGIN
  UPDATE core_agreement_desk_session
  SET ended_at = NEW.revoked_at, end_reason = 'revoked', code_hash = NULL, token_hash = NULL
  WHERE ended_at IS NULL AND (device_id = NEW.id OR claimed_device_id = NEW.id);
END;

CREATE TRIGGER core_device_use_changed_ends_sessions
AFTER UPDATE OF use, role ON core_device
WHEN NEW.use IS NOT OLD.use OR NEW.role IS NOT OLD.role
BEGIN
  UPDATE core_agreement_desk_session
  SET ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), end_reason = 'device_changed',
    code_hash = NULL, token_hash = NULL
  WHERE ended_at IS NULL AND (device_id = NEW.id OR claimed_device_id = NEW.id);
END;

CREATE TRIGGER core_device_guard_check
BEFORE INSERT ON core_device_guard
BEGIN
  SELECT CASE
    WHEN NOT EXISTS (SELECT 1 FROM core_device d WHERE d.id = NEW.device_id
        AND d.credential_hash = NEW.credential_hash AND d.revoked_at IS NULL)
      THEN RAISE(ABORT, 'core_device_claim_lost')
    ELSE RAISE(IGNORE)
  END;
END;

-- A TV asking to be paired: the code it shows and the secret it keeps (HMACs), a keyed hash of the
-- network address it asked from (the per-address limit; never the address, and no user agent:
-- stage 23 criterion 14), until when, and, once an admin typed the code, the device made for it.
CREATE TABLE core_screen_pairing (
  id TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL CHECK (length(code_hash) = 64),
  secret_hash TEXT NOT NULL CHECK (length(secret_hash) = 64),
  address_key TEXT CHECK (address_key IS NULL OR length(address_key) = 64),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  device_id TEXT,
  paired_by TEXT,
  paired_at TEXT,
  CHECK ((device_id IS NULL) = (paired_at IS NULL) AND (device_id IS NULL) = (paired_by IS NULL))
);
CREATE UNIQUE INDEX core_screen_pairing_code_uq ON core_screen_pairing (code_hash);
CREATE UNIQUE INDEX core_screen_pairing_secret_uq ON core_screen_pairing (secret_hash);
CREATE INDEX core_screen_pairing_address_idx ON core_screen_pairing (address_key, created_at);
CREATE INDEX core_screen_pairing_expires_idx ON core_screen_pairing (expires_at);

-- Paired once: the device it made never changes.
CREATE TRIGGER core_screen_pairing_once
BEFORE UPDATE ON core_screen_pairing
WHEN OLD.device_id IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'core_screen_pairing_used');
END;

-- Wrong pairing codes an admin typed: five in ten minutes lock them out for ten minutes.
CREATE TABLE core_screen_pair_lock (
  user_id TEXT PRIMARY KEY,
  bad_codes INTEGER NOT NULL DEFAULT 0 CHECK (bad_codes >= 0),
  bad_codes_since TEXT,
  locked_until TEXT
);
