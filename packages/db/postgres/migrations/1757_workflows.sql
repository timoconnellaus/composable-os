-- The workflow engine of our own, in the client's schema (stage 68 step 6, ADR 1310 decision 14):
-- an instance per run, a row per step it has taken (its result or its error, its attempts, when it
-- wakes) and the events sent to it. A slice of an instance is a job (core_jobs); the instance's
-- lease keeps one slice at a time, and `pending` says something arrived while it was held
-- (@composable-os/core's workflows module; not wired until stage 68 step 8).
CREATE TABLE core_workflow_instances (
  id text COLLATE "C" PRIMARY KEY,
  workflow text COLLATE "C" NOT NULL,
  params jsonb NOT NULL,
  status text COLLATE "C" NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'waiting', 'complete', 'errored', 'terminated')),
  output jsonb,
  error text COLLATE "C",
  lease text COLLATE "C",
  lease_expires_at timestamptz,
  pending boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  finished_at timestamptz
);

CREATE INDEX core_workflow_instances_finished ON core_workflow_instances (finished_at)
  WHERE finished_at IS NOT NULL;

CREATE TABLE core_workflow_steps (
  instance_id text COLLATE "C" NOT NULL REFERENCES core_workflow_instances (id) ON DELETE CASCADE,
  name text COLLATE "C" NOT NULL,
  state text COLLATE "C" NOT NULL CHECK (state IN ('waiting', 'done', 'failed')),
  result jsonb,
  error jsonb,
  attempts bigint NOT NULL DEFAULT 0,
  wake_at timestamptz,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (instance_id, name)
);

CREATE TABLE core_workflow_events (
  id text COLLATE "C" PRIMARY KEY,
  instance_id text COLLATE "C" NOT NULL REFERENCES core_workflow_instances (id) ON DELETE CASCADE,
  type text COLLATE "C" NOT NULL,
  payload jsonb,
  received_at timestamptz NOT NULL,
  taken_by text COLLATE "C"
);

CREATE INDEX core_workflow_events_waiting ON core_workflow_events (instance_id, type, received_at, id)
  WHERE taken_by IS NULL;
