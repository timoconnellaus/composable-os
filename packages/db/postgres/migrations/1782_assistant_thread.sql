-- The rest of the assistant's thread and the builder's chat as rows in the client's schema (stage 72
-- step 3, ADR 1310), in place of the AssistantAgent and BuilderAgent Durable Objects' SQLite.
-- Messages are core_assistant_message (migration 1780). A turn runs in the web process that took
-- the message, holding the thread's advisory lock for its length.
--
-- - core_assistant_turn: one row per turn of a person's thread (`thread_turns` before): running,
--   then done, error or stopped. A turn left running by a process that died shows as interrupted.
-- - core_assistant_meta: the thread's small values by name (`thread_meta` before): its database
--   row's id, what the person has seen, memory's fold state and compaction's state and note.
-- - core_assistant_turn_event: a running turn's events, written in small batches and announced
--   on `cos_assistant`, so a socket held by another web process sees them and a reload resumes
--   from them. Deleted soon after the turn ends.
-- - core_build_message, core_build_turn, core_build_notice: the business's one builder chat
--   (stage 87, ADR 1090), its turns (who wrote each message, what it pointed at and the checklist
--   of changes its reply recorded), and the months whose 80% notice it has given.
CREATE TABLE core_assistant_turn (
  user_id text COLLATE "C" NOT NULL,
  turn bigint NOT NULL,
  status text COLLATE "C" NOT NULL CHECK (status IN ('running', 'done', 'error', 'stopped')),
  error text COLLATE "C",
  model text COLLATE "C",
  prefix_hash text COLLATE "C",
  started_at timestamptz NOT NULL,
  finished_at timestamptz,
  PRIMARY KEY (user_id, turn)
);

CREATE TABLE core_assistant_meta (
  user_id text COLLATE "C" NOT NULL,
  key text COLLATE "C" NOT NULL,
  value text COLLATE "C" NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE core_assistant_turn_event (
  user_id text COLLATE "C" NOT NULL,
  turn bigint NOT NULL,
  seq bigint NOT NULL,
  event jsonb NOT NULL,
  PRIMARY KEY (user_id, turn, seq)
);

ALTER TABLE core_assistant_turn ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_assistant_meta ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
ALTER TABLE core_assistant_turn_event ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;

CREATE TABLE core_build_message (
  seq bigint PRIMARY KEY,
  turn bigint NOT NULL,
  role text COLLATE "C" NOT NULL CHECK (role IN ('user', 'assistant', 'tool', 'notice')),
  via text COLLATE "C" NOT NULL,
  parts jsonb NOT NULL,
  created_at timestamptz NOT NULL,
  deleted_at timestamptz
);

CREATE INDEX core_build_message_turn ON core_build_message (turn);

CREATE TABLE core_build_turn (
  turn bigint PRIMARY KEY,
  status text COLLATE "C" NOT NULL CHECK (status IN ('running', 'done', 'error', 'stopped')),
  error text COLLATE "C",
  by_user text COLLATE "C" NOT NULL,
  by_name text COLLATE "C" NOT NULL,
  pointed jsonb NOT NULL DEFAULT '[]'::jsonb,
  checklist jsonb NOT NULL DEFAULT '[]'::jsonb,
  started_at timestamptz NOT NULL,
  finished_at timestamptz
);

CREATE TABLE core_build_notice (
  month text COLLATE "C" PRIMARY KEY,
  said_at timestamptz NOT NULL
);
