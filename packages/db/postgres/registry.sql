-- The registry's own tables on Postgres (stage 67 step 10, ADR 1101; ADR 0613): the `registry`
-- schema of the fleet's one database, beside every client's `c_<client id>` schema. Equal to the
-- registry's SQLite migrations (packages/db/registry-migrations) up to 1738_registry_first_served.sql,
-- in Postgres's own types (stage 67 decision 9): a flag is `boolean`, an instant `timestamptz`,
-- the operator's state `jsonb`, sealed bytes `bytea`, and every text `COLLATE "C"`. Ported by hand,
-- by the conventions of README.md ("Porting a trigger"); test-postgres/registry-schema.test.ts holds
-- every SQLite trigger of the registry to a port here, or to the trigger that replaces it.
--
-- Applied once, in one batch, by `prepareFleetDatabase` (src/postgres-fleet.ts) before the database
-- takes traffic; what follows the `registry:upgrade` line at the end, at every upgrade too.
-- Nothing in a client's schema reaches it: a client's units set their path to their own schema,
-- never this one. Only the code that reads the registry today reads it.
--
-- One statement per `;` at a line's end (`splitPostgresStatements`).

-- The version stamp (0790): every write to a table a host reads moves `value` and writes a new
-- random `nonce`, so a host holding the registry in memory reads one row to know it is current.
CREATE TABLE registry_meta (
  key text COLLATE "C" PRIMARY KEY,
  value bigint NOT NULL,
  nonce text COLLATE "C" NOT NULL
);

INSERT INTO registry_meta (key, value, nonce) VALUES ('version', 1, substr(md5(gen_random_uuid()::text), 1, 16));

-- One row per client of this deployment (0790; 0792 secret_generation; 0793 imported; 1738
-- first_served_at). A client id becomes a schema name (`c_<id>`, hyphens as underscores), a Durable
-- Object name and a hostname's label: its shape is held here as well as by `validateClientId`.
CREATE TABLE registry_clients (
  id text COLLATE "C" PRIMARY KEY CHECK (length(id) BETWEEN 3 AND 30 AND id ~ '^[a-z][a-z0-9-]*$' AND id !~ '-$' AND id !~ '--'),
  environment text COLLATE "C" NOT NULL CHECK (environment IN ('live', 'staging')),
  status text COLLATE "C" NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'moving')),
  tier text COLLATE "C" NOT NULL CHECK (tier IN ('standard', 'bespoke')),
  repository text COLLATE "C" CHECK (repository IS NULL OR repository ~ '^.+/.+$'),
  location_hint text COLLATE "C" CHECK (location_hint IS NULL OR location_hint IN ('wnam', 'enam', 'sam', 'weur', 'eeur', 'apac', 'oc', 'afr', 'me')),
  schema_version bigint CHECK (schema_version IS NULL OR schema_version >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  secret_generation text COLLATE "C" CHECK (secret_generation IS NULL OR secret_generation ~ '^[0-9a-f]{32}$'),
  imported boolean NOT NULL DEFAULT false,
  first_served_at timestamptz
);

-- The hostnames a client is reached on (0790; 0791 is_primary; 0799 custom_hostname_id; 1736 the
-- preview surface), each exactly as a Host header names it once canonical.
CREATE TABLE registry_hostnames (
  hostname text COLLATE "C" PRIMARY KEY CHECK (length(hostname) BETWEEN 1 AND 253 AND hostname = lower(hostname) AND hostname ~ '^[a-z0-9.-]+$' AND hostname !~ '^[.]' AND hostname !~ '[.]$' AND hostname !~ '[.][.]' AND hostname !~ '^-' AND hostname !~ '-$' AND hostname !~ '[.]-' AND hostname !~ '-[.]' AND hostname !~ '[.][0-9]{1,3}$'),
  client text COLLATE "C" NOT NULL REFERENCES registry_clients (id) ON DELETE CASCADE,
  surface text COLLATE "C" NOT NULL CHECK (surface IN ('staff', 'web', 'desk', 'preview')),
  verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  is_primary boolean NOT NULL DEFAULT false CHECK (NOT is_primary OR verified),
  custom_hostname_id text COLLATE "C" CHECK (custom_hostname_id IS NULL OR length(custom_hostname_id) BETWEEN 1 AND 64)
);

CREATE INDEX registry_hostnames_client ON registry_hostnames (client);

CREATE UNIQUE INDEX registry_hostnames_primary ON registry_hostnames (client, surface) WHERE is_primary;

-- A client's deploy-time settings, by the env name each stands for (0790; `CLIENT_SETTINGS`).
CREATE TABLE registry_settings (
  client text COLLATE "C" NOT NULL REFERENCES registry_clients (id) ON DELETE CASCADE,
  name text COLLATE "C" NOT NULL CHECK (name ~ '^[A-Z][A-Z0-9_]*$'),
  value text COLLATE "C" NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (client, name)
);

-- A client's sealed secrets (0792): HPKE's encapsulated key, the AES-256-GCM ciphertext with its
-- tag, and the key it was sealed to (`k2-` and 16 hex digits).
CREATE TABLE registry_secrets (
  client text COLLATE "C" NOT NULL REFERENCES registry_clients (id) ON DELETE CASCADE,
  name text COLLATE "C" NOT NULL CHECK (name ~ '^[A-Z][A-Z0-9_]*$'),
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('given', 'imported')),
  enc bytea NOT NULL CHECK (octet_length(enc) = 32),
  ciphertext bytea NOT NULL CHECK (octet_length(ciphertext) >= 17),
  key_id text COLLATE "C" NOT NULL CHECK (key_id ~ '^k2-[0-9a-f]{16}$'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (client, name)
);

-- Every id a client had, so none is used again (0794).
CREATE TABLE registry_removed_clients (
  id text COLLATE "C" PRIMARY KEY,
  environment text COLLATE "C" NOT NULL,
  secret_generation text COLLATE "C",
  removed_at timestamptz NOT NULL DEFAULT now()
);

-- One row per run of an operator's command that changes more than one thing (0795).
CREATE TABLE registry_operations (
  id text COLLATE "C" PRIMARY KEY CHECK (length(id) BETWEEN 8 AND 64),
  kind text COLLATE "C" NOT NULL CHECK (kind IN ('add', 'update', 'export', 'import', 'remove')),
  client text COLLATE "C",
  state jsonb NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  outcome text COLLATE "C" CHECK (outcome IS NULL OR outcome IN ('succeeded', 'undone', 'failed'))
);

CREATE UNIQUE INDEX registry_operations_unfinished ON registry_operations (kind, coalesce(client, '')) WHERE finished_at IS NULL;

-- The one operator session (0795); `until` is ms since the epoch.
CREATE TABLE registry_operator_session (
  id text COLLATE "C" PRIMARY KEY CHECK (id = 'operator'),
  holder text COLLATE "C" NOT NULL CHECK (length(holder) BETWEEN 8 AND 64),
  command text COLLATE "C" NOT NULL,
  until bigint NOT NULL
);

-- A client's sender domains (0796).
CREATE TABLE registry_sender_domains (
  domain text COLLATE "C" PRIMARY KEY CHECK (length(domain) BETWEEN 1 AND 253 AND domain = lower(domain) AND domain ~ '.[.].' AND domain ~ '^[a-z0-9.-]+$' AND domain !~ '^[.]' AND domain !~ '[.]$' AND domain !~ '[.][.]' AND domain !~ '^-' AND domain !~ '-$' AND domain !~ '[.]-' AND domain !~ '-[.]' AND domain !~ '[.][0-9]{1,3}$'),
  client text COLLATE "C" NOT NULL REFERENCES registry_clients (id) ON DELETE CASCADE,
  verified boolean NOT NULL DEFAULT false,
  verified_at timestamptz CHECK (verified = (verified_at IS NOT NULL)),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX registry_sender_domains_client ON registry_sender_domains (client);

-- Triggers

-- 0790, 0796: the version stamp moves with every statement that writes a table a host reads. One
-- statement-level trigger per table replaces SQLite's three row triggers (`<table>_stamp_insert`,
-- `_update`, `_delete`): a host compares stamps, never counts them. Writes only registry_meta,
-- which has no trigger, so nothing recurses.
CREATE FUNCTION registry_stamp() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE registry_meta SET value = value + 1, nonce = substr(md5(gen_random_uuid()::text), 1, 16) WHERE key = 'version';
  RETURN NULL;
END;
$$;

CREATE TRIGGER registry_clients_stamp AFTER INSERT OR UPDATE OR DELETE ON registry_clients FOR EACH STATEMENT EXECUTE FUNCTION registry_stamp();

CREATE TRIGGER registry_hostnames_stamp AFTER INSERT OR UPDATE OR DELETE ON registry_hostnames FOR EACH STATEMENT EXECUTE FUNCTION registry_stamp();

CREATE TRIGGER registry_settings_stamp AFTER INSERT OR UPDATE OR DELETE ON registry_settings FOR EACH STATEMENT EXECUTE FUNCTION registry_stamp();

CREATE TRIGGER registry_secrets_stamp AFTER INSERT OR UPDATE OR DELETE ON registry_secrets FOR EACH STATEMENT EXECUTE FUNCTION registry_stamp();

CREATE TRIGGER registry_sender_domains_stamp AFTER INSERT OR UPDATE OR DELETE ON registry_sender_domains FOR EACH STATEMENT EXECUTE FUNCTION registry_stamp();

-- A new client's refusals, in SQLite's firing order (newest first): 1738, 0794, 0792. The
-- subqueries of 0794's WHEN are in the body (Postgres refuses a subquery in WHEN).
CREATE FUNCTION registry_clients_first_served_ours() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.first_served_at IS NOT NULL THEN
    RAISE EXCEPTION 'when a client was first served is written by the registry, never supplied';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER registry_clients_10_first_served_ours BEFORE INSERT ON registry_clients FOR EACH ROW EXECUTE FUNCTION registry_clients_first_served_ours();

CREATE FUNCTION registry_clients_id_not_reused() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM registry_removed_clients WHERE id = NEW.id) OR EXISTS (SELECT 1 FROM registry_clients WHERE id = NEW.id) THEN
    RAISE EXCEPTION 'a client''s id is never used again, nor added twice';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER registry_clients_11_id_not_reused BEFORE INSERT ON registry_clients FOR EACH ROW EXECUTE FUNCTION registry_clients_id_not_reused();

CREATE FUNCTION registry_clients_secret_generation_ours() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.secret_generation IS NOT NULL THEN
    RAISE EXCEPTION 'a client''s secret generation is written by the registry, never supplied';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER registry_clients_12_secret_generation_ours BEFORE INSERT ON registry_clients FOR EACH ROW EXECUTE FUNCTION registry_clients_secret_generation_ours();

-- 0792 `registry_clients_secret_generation` and 1738 `registry_clients_first_served_on_insert`:
-- SQLite's AFTER INSERT triggers UPDATE the new row; here the row is written with them, after the
-- refusals above (it sorts last), so no trigger writes to its own table.
CREATE FUNCTION registry_clients_filled() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.secret_generation := md5(gen_random_uuid()::text || gen_random_uuid()::text);
  IF NEW.status = 'active' THEN
    NEW.first_served_at := now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER registry_clients_90_filled BEFORE INSERT ON registry_clients FOR EACH ROW EXECUTE FUNCTION registry_clients_filled();

-- What never changes, in SQLite's firing order (newest first): 1738, 0795, 0794, 0793, 0792.
CREATE FUNCTION registry_clients_first_served_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.first_served_at IS NOT NULL AND (NEW.first_served_at IS NULL OR NEW.first_served_at <> OLD.first_served_at) THEN
    RAISE EXCEPTION 'when a client was first served is written once, never changed';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER registry_clients_10_first_served_fixed BEFORE UPDATE OF first_served_at ON registry_clients FOR EACH ROW EXECUTE FUNCTION registry_clients_first_served_fixed();

CREATE FUNCTION registry_clients_environment_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a client''s environment never changes';
END;
$$;

CREATE TRIGGER registry_clients_11_environment_fixed BEFORE UPDATE OF environment ON registry_clients FOR EACH ROW WHEN (NEW.environment IS DISTINCT FROM OLD.environment) EXECUTE FUNCTION registry_clients_environment_fixed();

CREATE FUNCTION registry_clients_id_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a client''s id never changes';
END;
$$;

CREATE TRIGGER registry_clients_12_id_fixed BEFORE UPDATE OF id ON registry_clients FOR EACH ROW WHEN (NEW.id <> OLD.id) EXECUTE FUNCTION registry_clients_id_fixed();

CREATE FUNCTION registry_clients_imported_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'whether a client was imported is set when it is added, never changed';
END;
$$;

CREATE TRIGGER registry_clients_13_imported_fixed BEFORE UPDATE OF imported ON registry_clients FOR EACH ROW WHEN (NEW.imported <> OLD.imported) EXECUTE FUNCTION registry_clients_imported_fixed();

CREATE FUNCTION registry_clients_secret_generation_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a client''s secret generation never changes';
END;
$$;

CREATE TRIGGER registry_clients_14_secret_generation_fixed BEFORE UPDATE OF secret_generation ON registry_clients FOR EACH ROW WHEN (OLD.secret_generation IS NOT NULL AND (NEW.secret_generation IS NULL OR NEW.secret_generation <> OLD.secret_generation)) EXECUTE FUNCTION registry_clients_secret_generation_fixed();

-- 1738 `registry_clients_first_served`: SQLite's AFTER UPDATE OF status writes the row again; here
-- the row is written with it, after the refusals (it sorts last).
CREATE FUNCTION registry_clients_first_served() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.first_served_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER registry_clients_90_first_served BEFORE UPDATE OF status ON registry_clients FOR EACH ROW WHEN (NEW.status = 'active' AND NEW.first_served_at IS NULL) EXECUTE FUNCTION registry_clients_first_served();

-- 0794: a removed client's id is kept, so it is never used again. Writes registry_removed_clients,
-- which has no trigger.
CREATE FUNCTION registry_clients_removed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO registry_removed_clients (id, environment, secret_generation) VALUES (OLD.id, OLD.environment, OLD.secret_generation) ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$;

CREATE TRIGGER registry_clients_removed AFTER DELETE ON registry_clients FOR EACH ROW EXECUTE FUNCTION registry_clients_removed();

-- 0793: imported secrets only for a client added as imported (the subquery is in the body).
CREATE FUNCTION registry_secrets_imported() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM registry_clients WHERE id = NEW.client AND imported) THEN
    RAISE EXCEPTION 'imported secrets are only for a client added as imported';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER registry_secrets_imported_insert BEFORE INSERT ON registry_secrets FOR EACH ROW WHEN (NEW.kind = 'imported') EXECUTE FUNCTION registry_secrets_imported();

CREATE TRIGGER registry_secrets_imported_update BEFORE UPDATE ON registry_secrets FOR EACH ROW WHEN (NEW.kind = 'imported') EXECUTE FUNCTION registry_secrets_imported();

-- Sender domains, in SQLite's firing order (newest first). Insert: 0797, 0796.
CREATE FUNCTION registry_sender_domains_handover_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM registry_sender_domains WHERE domain = NEW.domain AND client <> NEW.client) THEN
    RAISE EXCEPTION 'a sender domain given to another client starts unverified';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER registry_sender_domains_10_handover_insert BEFORE INSERT ON registry_sender_domains FOR EACH ROW WHEN (NEW.verified) EXECUTE FUNCTION registry_sender_domains_handover_insert();

CREATE FUNCTION registry_sender_domains_one_tree_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM registry_sender_domains WHERE client <> NEW.client AND (NEW.domain LIKE ('%.' || domain) OR domain LIKE ('%.' || NEW.domain))) THEN
    RAISE EXCEPTION 'a sender domain under or over another client''s is refused';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER registry_sender_domains_11_one_tree_insert BEFORE INSERT ON registry_sender_domains FOR EACH ROW EXECUTE FUNCTION registry_sender_domains_one_tree_insert();

-- Update: 0798, 0797, 0796.
CREATE FUNCTION registry_sender_domains_rename() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a sender domain renamed starts unverified';
END;
$$;

CREATE TRIGGER registry_sender_domains_10_rename BEFORE UPDATE OF domain, verified ON registry_sender_domains FOR EACH ROW WHEN (NEW.domain IS DISTINCT FROM OLD.domain AND NEW.verified) EXECUTE FUNCTION registry_sender_domains_rename();

CREATE FUNCTION registry_sender_domains_handover_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a sender domain given to another client starts unverified';
END;
$$;

CREATE TRIGGER registry_sender_domains_11_handover_update BEFORE UPDATE OF client, verified ON registry_sender_domains FOR EACH ROW WHEN (NEW.client IS DISTINCT FROM OLD.client AND NEW.verified) EXECUTE FUNCTION registry_sender_domains_handover_update();

CREATE FUNCTION registry_sender_domains_one_tree_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM registry_sender_domains WHERE client <> NEW.client AND domain <> OLD.domain AND (NEW.domain LIKE ('%.' || domain) OR domain LIKE ('%.' || NEW.domain))) THEN
    RAISE EXCEPTION 'a sender domain under or over another client''s is refused';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER registry_sender_domains_12_one_tree_update BEFORE UPDATE OF domain, client ON registry_sender_domains FOR EACH ROW EXECUTE FUNCTION registry_sender_domains_one_tree_update();

-- registry:upgrade
-- Everything after the line above runs again on a registry that is already made, at every upgrade
-- (`prepareFleetDatabase`; stage 133, ADR 1810). So each statement here can run any number of times
-- (IF NOT EXISTS, OR REPLACE), and only adds: the release before may still be running on it.

-- The domains of the products (stage 133, ADR 1810): many clients of one product share one, each on
-- its own name below it. One is the product's current domain; an older one stays, and stays
-- protected, until every client has left it.
CREATE TABLE IF NOT EXISTS registry_product_domains (
  domain text COLLATE "C" PRIMARY KEY CHECK (length(domain) BETWEEN 1 AND 253 AND domain = lower(domain) AND domain ~ '.[.].' AND domain ~ '^[a-z0-9.-]+$' AND domain !~ '^[.]' AND domain !~ '[.]$' AND domain !~ '[.][.]' AND domain !~ '^-' AND domain !~ '-$' AND domain !~ '[.]-' AND domain !~ '-[.]' AND domain !~ '[.][0-9]{1,3}$'),
  product text COLLATE "C" NOT NULL CHECK (length(product) BETWEEN 1 AND 40 AND product ~ '^[a-z][a-z0-9-]*$'),
  is_current boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS registry_product_domains_current ON registry_product_domains (product) WHERE is_current;

CREATE OR REPLACE TRIGGER registry_product_domains_stamp AFTER INSERT OR UPDATE OR DELETE ON registry_product_domains FOR EACH STATEMENT EXECUTE FUNCTION registry_stamp();

-- The three tables' rules read each other's rows, so each takes one lock first: of two writes at
-- once, the second sees the first.
CREATE OR REPLACE FUNCTION registry_product_domains_lock() RETURNS void LANGUAGE sql AS $$
  SELECT pg_advisory_xact_lock(hashtextextended('registry_product_domains', 0));
$$;

-- The stamp takes the same lock before the version's row, so every write takes the two in one
-- order: otherwise a client's row and then its hostname, beside another client's hostname, would
-- each wait for what the other holds. The operator's own writes are one at a time already
-- (postgres.ts, the schema's lock); this is for SQL run by hand.
CREATE OR REPLACE FUNCTION registry_stamp() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM registry_product_domains_lock();
  UPDATE registry_meta SET value = value + 1, nonce = substr(md5(gen_random_uuid()::text), 1, 16) WHERE key = 'version';
  RETURN NULL;
END;
$$;

-- `<id>-desk` is the desk name of the client `<id>`, so no client is called that. The operator's
-- command refuses it already (`clientIdProblem`); this holds for a row written any other way.
CREATE OR REPLACE FUNCTION registry_clients_no_desk_id() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a client''s id does not end in -desk: that is another client''s desk name';
END;
$$;

CREATE OR REPLACE TRIGGER registry_clients_20_no_desk_id BEFORE INSERT ON registry_clients FOR EACH ROW WHEN (right(NEW.id, 5) = '-desk') EXECUTE FUNCTION registry_clients_no_desk_id();

-- A hostname under a product's domain is its client's own name there and nothing else: `<id>` for
-- staff, `<id>-desk` for the desk, never a web or preview hostname (ADR 0619, rule (a)).
CREATE OR REPLACE FUNCTION registry_hostnames_product_domain() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM registry_product_domains_lock();
  IF EXISTS (
    SELECT 1 FROM registry_product_domains p
    WHERE (NEW.hostname = p.domain OR right(NEW.hostname, length(p.domain) + 1) = '.' || p.domain)
      AND NOT (NEW.surface = 'staff' AND NEW.hostname = NEW.client || '.' || p.domain)
      AND NOT (NEW.surface = 'desk' AND NEW.hostname = NEW.client || '-desk.' || p.domain)
  ) THEN
    RAISE EXCEPTION 'a hostname under a product''s domain is its client''s own staff or desk name there';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER registry_hostnames_20_product_domain BEFORE INSERT OR UPDATE OF hostname, client, surface ON registry_hostnames FOR EACH ROW EXECUTE FUNCTION registry_hostnames_product_domain();

-- A sender domain under a product's domain is its client's own name there or below it.
CREATE OR REPLACE FUNCTION registry_sender_domains_product_domain() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM registry_product_domains_lock();
  IF EXISTS (
    SELECT 1 FROM registry_product_domains p
    WHERE right(p.domain, length(NEW.domain) + 1) = '.' || NEW.domain
      OR ((NEW.domain = p.domain OR right(NEW.domain, length(p.domain) + 1) = '.' || p.domain)
        AND NEW.domain <> NEW.client || '.' || p.domain
        AND right(NEW.domain, length(NEW.client || '.' || p.domain) + 1) <> '.' || NEW.client || '.' || p.domain)
  ) THEN
    RAISE EXCEPTION 'a sender domain under a product''s domain is its client''s own name there, or below it';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER registry_sender_domains_20_product_domain BEFORE INSERT OR UPDATE OF domain, client ON registry_sender_domains FOR EACH ROW EXECUTE FUNCTION registry_sender_domains_product_domain();

-- Declaring one is refused while a row already there breaks those rules, and under or over another.
CREATE OR REPLACE FUNCTION registry_product_domains_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM registry_product_domains_lock();
  IF EXISTS (SELECT 1 FROM registry_product_domains p WHERE p.domain = NEW.domain AND p.product <> NEW.product) THEN
    RAISE EXCEPTION 'that domain is another product''s';
  END IF;
  IF EXISTS (
    SELECT 1 FROM registry_product_domains p
    WHERE right(NEW.domain, length(p.domain) + 1) = '.' || p.domain OR right(p.domain, length(NEW.domain) + 1) = '.' || NEW.domain
  ) THEN
    RAISE EXCEPTION 'a product''s domain under or over another is refused';
  END IF;
  IF EXISTS (
    SELECT 1 FROM registry_hostnames h
    WHERE (h.hostname = NEW.domain OR right(h.hostname, length(NEW.domain) + 1) = '.' || NEW.domain)
      AND NOT (h.surface = 'staff' AND h.hostname = h.client || '.' || NEW.domain)
      AND NOT (h.surface = 'desk' AND h.hostname = h.client || '-desk.' || NEW.domain)
  ) THEN
    RAISE EXCEPTION 'a client has another hostname under that domain';
  END IF;
  IF EXISTS (
    SELECT 1 FROM registry_sender_domains s
    WHERE right(NEW.domain, length(s.domain) + 1) = '.' || s.domain
      OR ((s.domain = NEW.domain OR right(s.domain, length(NEW.domain) + 1) = '.' || NEW.domain)
        AND s.domain <> s.client || '.' || NEW.domain
        AND right(s.domain, length(s.client || '.' || NEW.domain) + 1) <> '.' || s.client || '.' || NEW.domain)
  ) THEN
    RAISE EXCEPTION 'a client has another sender domain under or over that domain';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER registry_product_domains_10_insert BEFORE INSERT ON registry_product_domains FOR EACH ROW EXECUTE FUNCTION registry_product_domains_insert();

CREATE OR REPLACE FUNCTION registry_product_domains_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a product''s domain is not renamed or given to another product: set the new one, then remove this one';
END;
$$;

CREATE OR REPLACE TRIGGER registry_product_domains_10_fixed BEFORE UPDATE OF domain, product ON registry_product_domains FOR EACH ROW WHEN (NEW.domain IS DISTINCT FROM OLD.domain OR NEW.product IS DISTINCT FROM OLD.product) EXECUTE FUNCTION registry_product_domains_fixed();

-- Removing one in use would take its protection from clients still on it.
CREATE OR REPLACE FUNCTION registry_product_domains_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM registry_product_domains_lock();
  IF EXISTS (SELECT 1 FROM registry_hostnames WHERE hostname = OLD.domain OR right(hostname, length(OLD.domain) + 1) = '.' || OLD.domain)
    OR EXISTS (SELECT 1 FROM registry_sender_domains WHERE domain = OLD.domain OR right(domain, length(OLD.domain) + 1) = '.' || OLD.domain) THEN
    RAISE EXCEPTION 'a product''s domain is not removed while a client has a hostname or sender domain under it';
  END IF;
  RETURN OLD;
END;
$$;

CREATE OR REPLACE TRIGGER registry_product_domains_10_delete BEFORE DELETE ON registry_product_domains FOR EACH ROW EXECUTE FUNCTION registry_product_domains_delete();
