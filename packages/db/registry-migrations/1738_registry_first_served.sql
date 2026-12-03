-- Registry migration 1738: when a client was first served (stage 87 step 11; ADR 0615, amended
-- 2026-12-03).
--
-- `cos client import` writes a client's extension workspace while the new client is paused and
-- has never been served. `imported` alone cannot say so: it is set for good when the client is
-- added, and an imported client that has been served can be paused again (`cos client pause`,
-- the update). `first_served_at` is written by the registry itself the first time the client's
-- status is `active` (on its insert or any later update) and never changed after, so a client
-- that has ever been served can never take an import of its workspace again.
ALTER TABLE registry_clients ADD COLUMN first_served_at TEXT;

-- Every client before this migration counts as served, except one part-way through its import
-- (an unfinished `import` run: it has never been active).
UPDATE registry_clients SET first_served_at = CURRENT_TIMESTAMP
WHERE NOT EXISTS (
  SELECT 1 FROM registry_operations o
  WHERE o.kind = 'import' AND o.client = registry_clients.id AND o.finished_at IS NULL
);

CREATE TRIGGER registry_clients_first_served_on_insert
AFTER INSERT ON registry_clients
WHEN NEW.status = 'active' AND NEW.first_served_at IS NULL
BEGIN
  UPDATE registry_clients SET first_served_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE TRIGGER registry_clients_first_served
AFTER UPDATE OF status ON registry_clients
WHEN NEW.status = 'active' AND NEW.first_served_at IS NULL
BEGIN
  UPDATE registry_clients SET first_served_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

CREATE TRIGGER registry_clients_first_served_fixed
BEFORE UPDATE OF first_served_at ON registry_clients
WHEN OLD.first_served_at IS NOT NULL
  AND (NEW.first_served_at IS NULL OR NEW.first_served_at <> OLD.first_served_at)
BEGIN
  SELECT RAISE(ABORT, 'when a client was first served is written once, never changed');
END;

-- Written with a value on insert is refused too: only the triggers above write it.
CREATE TRIGGER registry_clients_first_served_ours
BEFORE INSERT ON registry_clients
WHEN NEW.first_served_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'when a client was first served is written by the registry, never supplied');
END;
