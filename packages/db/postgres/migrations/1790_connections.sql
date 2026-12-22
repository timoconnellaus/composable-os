-- The connections process's state (stage 73 step 2, ADR 1310 decision 17): what one Durable
-- Object per connection (the integration host) and each gatekeeper's own Durable Objects kept, as
-- rows in the client's schema. core_integration_connection stays the mirror the UI reads.
--
-- - core_connection_state: a connection's plain state, by part and key: its meta, a connect flow
--   waiting for its ticket, the gatekeeper's account record, each bound resource (part
--   `resource`), hooks, sync cursors, a gatekeeper's per-resource keys. Never a credential.
-- - core_connection_secret: a connection's credentials (OAuth tokens, a client's provider keys,
--   webhook signing secrets), sealed with the connections process's key (AES-GCM, bound to the
--   schema, the connection and the name), opened only in that process.
-- - core_connection_action: the action journal: each outbound action a gatekeeper submitted, its
--   content and where it stands (pending, applied, rejected), in order per resource.
-- - core_connection_event: inbound events a gatekeeper verified, stored with their id in the same
--   statement that queues their delivery. The id is the key, so a provider's retry is
--   acknowledged and not stored or delivered again; `delivered_at` marks the delivery done.
CREATE TABLE core_connection_state (
  connection_id text COLLATE "C" NOT NULL,
  part text COLLATE "C" NOT NULL,
  key text COLLATE "C" NOT NULL,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (connection_id, part, key)
);

CREATE INDEX core_connection_state_url ON core_connection_state ((value ->> 'url'))
  WHERE part = 'resource';

CREATE TABLE core_connection_secret (
  connection_id text COLLATE "C" NOT NULL,
  name text COLLATE "C" NOT NULL,
  sealed text COLLATE "C" NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (connection_id, name)
);

CREATE TABLE core_connection_action (
  connection_id text COLLATE "C" NOT NULL,
  resource_key text COLLATE "C" NOT NULL,
  action bigint NOT NULL,
  status text COLLATE "C" NOT NULL CHECK (status IN ('pending', 'applied', 'rejected')),
  body jsonb NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (connection_id, resource_key, action)
);

CREATE TABLE core_connection_event (
  connection_id text COLLATE "C" NOT NULL,
  event_id text COLLATE "C" NOT NULL,
  resource_key text COLLATE "C" NOT NULL,
  vendor text COLLATE "C" NOT NULL,
  type text COLLATE "C" NOT NULL,
  payload jsonb NOT NULL,
  received_at timestamptz NOT NULL,
  delivered_at timestamptz,
  PRIMARY KEY (connection_id, event_id)
);

CREATE INDEX core_connection_event_undelivered ON core_connection_event (received_at)
  WHERE delivered_at IS NULL;
CREATE INDEX core_connection_event_recent ON core_connection_event (connection_id, resource_key, received_at);
