-- Migration 1735: what a draft would have sent (stage 87 step 2, ADR 1091). Nothing sends from a
-- draft: every gatekeeper call made in a draft scope is refused, and recorded here, in the preview
-- copy's own database, so the preview can say "would have sent: a welcome email to …" where it
-- happened. On live the table stays empty; a copy and its rows are thrown away at Publish and
-- Discard.
CREATE TABLE core_build_would_send (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  -- The gatekeeper or connection the call was for (`INTEGRATION_HOST:con_…`, `GATEKEEPER_EMAIL`).
  target TEXT NOT NULL,
  -- The method called (`call`, `sendRoutineMail`, …) and, for a call, the gatekeeper's own.
  method TEXT NOT NULL,
  -- The plain words the preview shows: "would have sent: send to sam@example.com".
  words TEXT NOT NULL
);
CREATE INDEX core_build_would_send_at ON core_build_would_send (at);
