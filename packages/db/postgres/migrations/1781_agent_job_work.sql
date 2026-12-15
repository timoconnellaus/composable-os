-- An agent's working state as rows in the client's schema (stage 72 step 4, ADR 1310), beside the
-- job's row (core_agent_job), in place of the AgentJob Durable Object's SQLite (`job_meta`,
-- `job_messages`) and its alarm. The worker process runs the agent a slice at a time from the
-- queue (core_jobs, kind `agent-slice`, keyed by the job).
--
-- - core_agent_job_work: what the agent carries between slices: its phase (running, then
--   reviewing while changes wait for the person, or finished), the brief it was given (`spec`), its
--   usage, what its grant has used, how many empty fields it filled, the slice's lease (one slice
--   at a time: a slice takes it for its length; a process that died leaves it to expire), and until
--   when a caller is waiting for it to finish (an awaited agent's words go back through that call,
--   not as a card).
-- - core_agent_job_message: the agent's conversation, in order. Deleted when it finishes: only the
--   reminder's row stays while changes wait, as before.
--
-- Both go with the job's row.
CREATE TABLE core_agent_job_work (
  job_id text COLLATE "C" PRIMARY KEY,
  phase text COLLATE "C" NOT NULL CHECK (phase IN ('running', 'reviewing', 'finished')),
  spec jsonb NOT NULL,
  usage jsonb NOT NULL,
  grant_usage jsonb NOT NULL,
  filled bigint NOT NULL DEFAULT 0,
  lease text COLLATE "C",
  lease_expires_at timestamptz,
  awaited_until timestamptz,
  updated_at timestamptz NOT NULL
);

CREATE TABLE core_agent_job_message (
  job_id text COLLATE "C" NOT NULL,
  seq bigint NOT NULL,
  message jsonb NOT NULL,
  PRIMARY KEY (job_id, seq)
);

ALTER TABLE core_agent_job_work ADD FOREIGN KEY (job_id) REFERENCES core_agent_job (id) ON DELETE CASCADE;
ALTER TABLE core_agent_job_message ADD FOREIGN KEY (job_id) REFERENCES core_agent_job (id) ON DELETE CASCADE;
