-- The automation events outbox becomes the jobs table (stage 68 step 8, ADR 0171's dated note):
-- an operation's events are `automation-event` jobs inserted in the change's own batch, so nothing
-- is re-sent after commit. A row still in the outbox (a send that had not gone through) becomes
-- one waiting job per message, due now; then the outbox goes.
INSERT INTO core_jobs (id, kind, key, payload, due_at, attempts, state, created_at)
SELECT o.id || ':' || (m.ordinality - 1), 'automation-event', NULL, m.message, now(), 0, 'waiting',
  o.created_at
FROM core_automation_outbox o
CROSS JOIN LATERAL jsonb_array_elements(o.messages) WITH ORDINALITY AS m(message, ordinality);

DROP TABLE core_automation_outbox;
