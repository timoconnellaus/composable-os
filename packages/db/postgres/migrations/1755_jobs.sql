-- The queue of our own, in the client's schema (stage 68 step 5, ADR 1310 decision 14): a job is a
-- row (an automation event, a routine delivery, a workflow slice, a one-off wake-up), claimed for a
-- while by the process that runs it, retried by its kind's rules and kept dead when its retries
-- are spent. A one-off wake-up carries a key: a second set with the same kind and key replaces the
-- waiting one. A schedule's firing is a row keyed by schedule and minute, inserted before its
-- handler runs, so a repeated tick or a second worker does not run it twice
-- (@composable-os/core's queue module; not wired until stage 68 step 8).
CREATE TABLE core_jobs (
  id text COLLATE "C" PRIMARY KEY,
  kind text COLLATE "C" NOT NULL,
  key text COLLATE "C",
  payload jsonb NOT NULL,
  due_at timestamptz NOT NULL,
  attempts bigint NOT NULL DEFAULT 0,
  claim text COLLATE "C",
  claim_expires_at timestamptz,
  state text COLLATE "C" NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'done', 'dead')),
  last_error text COLLATE "C",
  created_at timestamptz NOT NULL,
  finished_at timestamptz
);

CREATE INDEX core_jobs_due ON core_jobs (due_at, id) WHERE state = 'waiting';

CREATE UNIQUE INDEX core_jobs_key ON core_jobs (kind, key) WHERE key IS NOT NULL AND state = 'waiting';

CREATE INDEX core_jobs_finished ON core_jobs (state, finished_at) WHERE state <> 'waiting';

CREATE TABLE core_schedule_firings (
  schedule text COLLATE "C" NOT NULL,
  minute timestamptz NOT NULL,
  fired_at timestamptz NOT NULL,
  PRIMARY KEY (schedule, minute)
);
