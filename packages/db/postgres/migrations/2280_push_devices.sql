-- Stage 148 (ADRs 2080 and 2081, 2026-12-25): alerts on the phone.
--
-- 1. The phones the business's own app is signed in on: one row per device session, so signing
--    out, ending the session, erasing the account and deleting it all remove the phone with it.
--    Whose phone it is, is the session's; it is never copied here.
-- 2. A text that waits to hear whether the same message reached the person's app.
-- 3. Alerts as a channel of a staff member's notifications, which may wait for quiet hours to end.
--
-- It adds only: the two checks are put back wider, so every row there passes. Marked breaking all
-- the same (stage 70): a release before this one does not know the channel or the status, so a
-- rollback must not cross it once a notice has gone to a phone.
-- cos: breaking
CREATE TABLE core_push_device (
  id text COLLATE "C" PRIMARY KEY,
  session_id text COLLATE "C" NOT NULL UNIQUE REFERENCES core_device_session (id) ON DELETE CASCADE,
  platform text COLLATE "C" NOT NULL CHECK (platform IN ('ios', 'android')),
  -- The phone platform's token. Never in an answer, an export, the audit or a log.
  token text COLLATE "C" NOT NULL CHECK (length(token) BETWEEN 20 AND 4096),
  -- SHA-256 of the platform and the token: one phone is one row, whoever is signed in on it.
  token_hash text COLLATE "C" NOT NULL UNIQUE,
  app_version text COLLATE "C",
  created_at timestamptz NOT NULL,
  seen_at timestamptz NOT NULL
);

-- The push row a text waits for ("text only without the app"); null for every other row.
ALTER TABLE core_routine_mail ADD COLUMN after_push_id text COLLATE "C";
CREATE INDEX core_routine_mail_after_push_idx ON core_routine_mail (after_push_id) WHERE after_push_id IS NOT NULL AND status = 'waiting';
CREATE INDEX core_routine_mail_pushes_idx ON core_routine_mail (status, updated_at) WHERE channel = 'push' AND status IN ('ready', 'sending');

ALTER TABLE core_notification_delivery DROP CONSTRAINT core_notification_delivery_channel_check;
ALTER TABLE core_notification_delivery ADD CONSTRAINT core_notification_delivery_channel_check
  CHECK (channel IN ('email', 'slack', 'push', 'inApp'));
ALTER TABLE core_notification_delivery DROP CONSTRAINT core_notification_delivery_status_check;
ALTER TABLE core_notification_delivery ADD CONSTRAINT core_notification_delivery_status_check
  CHECK (status IN ('waiting', 'sending', 'sent', 'pending', 'failed', 'skipped'));
CREATE INDEX core_notification_delivery_waiting_idx ON core_notification_delivery (created_at) WHERE status = 'waiting';
