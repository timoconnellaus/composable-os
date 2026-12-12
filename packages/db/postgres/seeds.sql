-- The rows a schema at version 1880 starts with, in the map's types (cut at the switch, stage 67
-- step 14; a change is a migration in postgres/migrations/, never an edit here):
-- applied after baseline.sql, before views.sql and the triggers. An instant the migration
-- took from the clock is now(); a decided value is seeds.ts's DECISIONS. Not seeded:
--   sqlite_sequence: SQLite's own AUTOINCREMENT counters; an identity column keeps its own sequence.
--   core_meta: its one row is schema_version, which the migration runner writes after applying (migrate.ts); a fresh SQLite database holds the last-applied file's number, not the version.

-- core_agreement_rev: 1 row
INSERT INTO core_agreement_rev (id, rev) VALUES
  (1, 0);
SELECT setval(pg_get_serial_sequence('core_agreement_rev', 'id'), (SELECT max(id) FROM core_agreement_rev));

-- core_document_counter: 3 rows
INSERT INTO core_document_counter (series, prefix, next_number, version, updated_at, updated_by) VALUES
  ('credit_note', 'CN-', 1, 0, NULL, NULL),
  ('invoice', 'INV-', 1, 0, NULL, NULL),
  ('quote', 'Q-', 1, 0, NULL, NULL);

-- core_journey: 4 rows
INSERT INTO core_journey (id, name, kind, status, owner_id, draft, draft_rev, draft_updated_at, draft_updated_by, draft_updated_via, draft_ai, current_version_id, starter, created_at, created_by, status_at, status_by) VALUES
  ('jny_starter_not_seen', 'We have not seen you', 'service', 'draft', NULL, '{"entry":{"type":"quiet","signal":"bookings.attended","days":14},"conditions":[{"test":"liveMembership","not":false}],"exits":["bookings.booked","bookings.attended"],"reentry":{"rule":"after","days":30},"includeBulk":false,"replyTo":null,"steps":[{"id":"nudge","type":"send","channel":"email","subject":"We have not seen you for a while","body":"Hi {firstName},\n\nWe have not seen you at {business} for two weeks. Your membership is still here for you, and we would love to see you back.\n\n{unsubscribe}"},{"id":"wait_7","type":"wait","days":7,"hours":0,"weekdaysOnly":false},{"id":"back","type":"branch","condition":{"test":"signalSinceEntry","signal":"bookings.attended","not":false},"goTo":"end","otherwise":"call"},{"id":"call","type":"task","title":"Call them: not seen for three weeks","assignee":"owner","dueDays":2},{"id":"end","type":"end"}]}', 0, '2026-11-24T00:00:00.000Z', 'host', 'host', false, NULL, 'not_seen', '2026-11-24T00:00:00.000Z', 'host', NULL, NULL),
  ('jny_starter_trial_ended', 'Trial ended without joining', 'promotional', 'draft', NULL, '{"entry":{"type":"signal","signal":"memberships.trialEnded"},"conditions":[{"test":"liveMembership","not":true}],"exits":["memberships.started","memberships.passStarted"],"reentry":{"rule":"once"},"includeBulk":false,"replyTo":null,"steps":[{"id":"wait_1","type":"wait","days":1,"hours":0,"weekdaysOnly":false},{"id":"thanks","type":"send","channel":"email","subject":"Thanks for trying {business}","body":"Hi {firstName},\n\nThank you for trying {business}. We hope you enjoyed it. If you would like to keep going, we would love to have you as a member.\n\n{unsubscribe}"},{"id":"wait_5","type":"wait","days":5,"hours":0,"weekdaysOnly":false},{"id":"question","type":"send","channel":"email","subject":"Any questions about joining?","body":"Hi {firstName},\n\nIf anything is stopping you from joining, reply and let us know. We are happy to help.\n\n{unsubscribe}"},{"id":"end","type":"end"}]}', 0, '2026-11-24T00:00:00.000Z', 'host', 'host', false, NULL, 'trial_ended', '2026-11-24T00:00:00.000Z', 'host', NULL, NULL),
  ('jny_starter_welcome', 'Welcome series', 'service', 'draft', NULL, '{"entry":{"type":"signal","signal":"memberships.started"},"conditions":[],"exits":["memberships.ended"],"reentry":{"rule":"once"},"includeBulk":false,"replyTo":null,"steps":[{"id":"welcome","type":"send","channel":"email","subject":"Welcome to {business}","body":"Hi {firstName},\n\nWelcome to {business}. We are glad you joined.\n\nIf you have any questions, just reply to this email.\n\n{unsubscribe}"},{"id":"wait_3","type":"wait","days":3,"hours":0,"weekdaysOnly":false},{"id":"settling","type":"send","channel":"email","subject":"How is your first week going?","body":"Hi {firstName},\n\nHow are your first few days going? Reply and tell us if there is anything we can help with.\n\n{unsubscribe}"},{"id":"wait_7","type":"wait","days":7,"hours":0,"weekdaysOnly":false},{"id":"habit","type":"send","channel":"email","subject":"Making it a habit","body":"Hi {firstName},\n\nYou have been with us for ten days. Booking your next few sessions ahead is the easiest way to keep going.\n\n{unsubscribe}"},{"id":"end","type":"end"}]}', 0, '2026-11-24T00:00:00.000Z', 'host', 'host', false, NULL, 'welcome', '2026-11-24T00:00:00.000Z', 'host', NULL, NULL),
  ('jny_starter_win_back', 'Win-back after a membership ends', 'promotional', 'draft', NULL, '{"entry":{"type":"signal","signal":"memberships.ended"},"conditions":[],"exits":["memberships.started","memberships.passStarted"],"reentry":{"rule":"after","days":180},"includeBulk":false,"replyTo":null,"steps":[{"id":"wait_14","type":"wait","days":14,"hours":0,"weekdaysOnly":false},{"id":"miss_you","type":"send","channel":"email","subject":"We miss you at {business}","body":"Hi {firstName},\n\nIt has been a couple of weeks since your membership ended. If you would like to come back, we would be glad to have you.\n\n{unsubscribe}"},{"id":"wait_21","type":"wait","days":21,"hours":0,"weekdaysOnly":false},{"id":"last","type":"send","channel":"email","subject":"Still thinking about it?","body":"Hi {firstName},\n\nJust checking in one last time. Reply to this email if there is anything we could do better.\n\n{unsubscribe}"},{"id":"end","type":"end"}]}', 0, '2026-11-24T00:00:00.000Z', 'host', 'host', false, NULL, 'win_back', '2026-11-24T00:00:00.000Z', 'host', NULL, NULL);

-- core_location: 1 row
INSERT INTO core_location (id, name, short_name, address, timezone, public, drop_in_price, state, notes, main, created_at, created_by, updated_at, updated_by) VALUES
  ('loc_00000000000000000000000001', 'Main location', NULL, NULL, 'UTC', true, NULL, 'open', NULL, true, now(), NULL, now(), NULL);

-- core_note_kind: 4 rows
INSERT INTO core_note_kind (id, key, name, default_level, lowest_level, sections, files_allowed, evidence, retention_years, active, "position", created_by, created_at, updated_by, updated_at) VALUES
  ('nkd_from_client', 'from_client', 'From the client', 'coaches', 'staff', '[]', true, false, NULL, true, 3, NULL, '2026-11-24T00:00:00.000Z', NULL, '2026-11-24T00:00:00.000Z'),
  ('nkd_note', 'note', 'Note', 'staff', 'staff', '[]', false, false, NULL, true, 0, NULL, '2026-11-24T00:00:00.000Z', NULL, '2026-11-24T00:00:00.000Z'),
  ('nkd_sensitive', 'sensitive', 'Sensitive', 'sensitive', 'sensitive', '[]', false, false, NULL, true, 2, NULL, '2026-11-24T00:00:00.000Z', NULL, '2026-11-24T00:00:00.000Z'),
  ('nkd_session', 'session', 'Session note', 'coaches', 'staff', '[{"key":"worked_on","label":"Worked on","hint":"What you worked on together","required":true},{"key":"how_it_went","label":"How it went","hint":null,"required":false},{"key":"next_time","label":"Next time","hint":null,"required":false}]', false, false, NULL, true, 1, NULL, '2026-11-24T00:00:00.000Z', NULL, '2026-11-24T00:00:00.000Z');

-- core_outbound_kind: 1 row
INSERT INTO core_outbound_kind (tag, vendor, label, auto_approvable, auto_approve, first_seen_at, updated_at, updated_by) VALUES
  ('email.signin', 'email-send', 'Send sign-in codes', true, false, now(), now(), NULL);

-- core_outside_settings: 1 row
INSERT INTO core_outside_settings (id, source, enabled, member_types, manage_url, book_url, largest_age_days, mappings, updated_by, updated_at) VALUES
  (1, 'file', true, NULL, NULL, NULL, 31, '{}', NULL, NULL);
SELECT setval(pg_get_serial_sequence('core_outside_settings', 'id'), (SELECT max(id) FROM core_outside_settings));

-- core_settings: 10 rows
INSERT INTO core_settings (key, value, updated_at, updated_by) VALUES
  ('approval_policy', '{"preset":"balanced"}', now(), NULL),
  ('audit_retention', '{"years":null}', now(), NULL),
  ('automation_debounce_seconds', '30', now(), NULL),
  ('automation_timezone', '"UTC"', now(), NULL),
  ('automations_kill_switch', 'false', now(), NULL),
  ('base_currency', '"USD"', now(), NULL),
  ('finance_installed_at', to_jsonb(to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), now(), NULL),
  ('notification_delivery', '{"email":null,"slack":null,"escalationMinutes":30,"escalationChannels":["email"],"digestHour":8}', now(), NULL),
  ('notification_routes', '[]', now(), NULL),
  ('text_number_salt', to_jsonb(left(encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex'), 32)), now(), NULL);

-- core_setup: 1 row
INSERT INTO core_setup (id, status, step, data, updated_at, updated_by, completed_at) VALUES
  (1, 'pending', 'admin', '{}', now(), NULL, NULL);
SELECT setval(pg_get_serial_sequence('core_setup', 'id'), (SELECT max(id) FROM core_setup));
