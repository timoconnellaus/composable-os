-- The assistant thread's messages as rows in the client's schema (stage 72 step 2, ADR 1310), in
-- place of the AssistantAgent Durable Object's SQLite tables `thread_messages` and `thread_search`
-- (agent-core's SqliteMessageStore). One thread per person (ADR 0340), so a message is keyed by
-- its owner and its number in that thread (`seq`, from 1). The thread has one writer at a time
-- (the turn's lock, stage 72 step 3), so the next seq is the last plus one and the primary key
-- refuses a second writer's clash.
--
-- A deleted message keeps its row with no content (`parts` empty, `deleted_at` set), as before.
-- Search by words is `words`, generated from `search_text` (the words a person reads, set only for
-- a searchable message: isSearchable in agent-core) the way search.sql reduces a record's words:
-- accents off, letters and digits only, the simple configuration. A query is core_search_query
-- with every word required and each a prefix, as the FTS5 query (`ftsQuery`) was.
CREATE TABLE core_assistant_message (
  user_id text COLLATE "C" NOT NULL,
  seq bigint NOT NULL,
  turn bigint NOT NULL,
  role text COLLATE "C" NOT NULL CHECK (role IN ('user', 'assistant', 'tool', 'notice')),
  via text COLLATE "C" NOT NULL,
  parts jsonb NOT NULL,
  playout jsonb,
  search_text text COLLATE "C",
  words tsvector GENERATED ALWAYS AS (to_tsvector('simple'::regconfig, core_search_words(search_text))) STORED,
  created_at timestamptz NOT NULL,
  deleted_at timestamptz,
  PRIMARY KEY (user_id, seq)
);

CREATE INDEX core_assistant_message_turn ON core_assistant_message (user_id, turn);

CREATE INDEX core_assistant_message_words ON core_assistant_message USING gin (words);

ALTER TABLE core_assistant_message ADD FOREIGN KEY (user_id) REFERENCES core_user (id) ON DELETE CASCADE;
