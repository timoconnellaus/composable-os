-- Two small stores that were Cloudflare's, now rows in the client's schema (stage 68 step 4, ADR
-- 1310 decision 20):
-- - core_code_mode_lease: Code Mode's one script per user at a time, in place of the CodeModeGate
--   Durable Object. A user has at most one lease; acquiring is one statement that inserts it, or
--   replaces it once it has expired, and returns the token or nothing (@composable-os/core's
--   code-mode-lease.ts). A lease ends on its own at its expiry, so a crashed run locks nobody out.
-- - core_oauth_kv: the MCP OAuth provider's store (clients, grants, hashed tokens), in place of the
--   OAUTH_KV namespace. The library is handed an object with a key-value namespace's methods over
--   this table (mcp-oauth-store.ts). A key past its expiry is read as absent and swept daily.
CREATE TABLE core_code_mode_lease (
  user_id text COLLATE "C" PRIMARY KEY,
  token text COLLATE "C" NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE core_oauth_kv (
  key text COLLATE "C" PRIMARY KEY,
  value text COLLATE "C" NOT NULL,
  metadata jsonb,
  expires_at timestamptz
);

CREATE INDEX core_oauth_kv_expires ON core_oauth_kv (expires_at) WHERE expires_at IS NOT NULL;
