-- The triggers of checklists: runs, ticks and notes,
-- ported by hand from the SQLite migrations (stage 67 step 3). Applied after baseline.sql and
-- views.sql. The conventions are in ../README.md: each function has its SQLite trigger's name, and
-- so does its trigger, but for the order prefix (<table>_<nn>_…) where two triggers on one table
-- and event can refuse one write with different codes. The number after each name is the
-- migration that made the trigger's final form.

-- core_checklist_run ------------------------------------------------------------------------------

-- core_checklist_run_insert (0815)
CREATE FUNCTION core_checklist_run_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state != 'open' OR NEW.closed_at IS NOT NULL OR NEW.closed_by IS NOT NULL
      OR NEW.missed_steps IS NOT NULL OR EXISTS (SELECT 1 FROM core_checklist_run r
      WHERE r.id = NEW.id OR (r.object_type = NEW.object_type AND r.record_id = NEW.record_id)) THEN
    RAISE EXCEPTION 'core_checklist_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_checklist_run_insert BEFORE INSERT ON core_checklist_run
  FOR EACH ROW
  EXECUTE FUNCTION core_checklist_run_insert();

-- core_checklist_run_update (0815): a step is required when its JSON says true (SQLite's json_extract read true as 1, so 1 counts too)
CREATE FUNCTION core_checklist_run_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.state <> 'open' THEN
    RAISE EXCEPTION 'core_checklist_closed';
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.object_type IS DISTINCT FROM OLD.object_type
      OR NEW.record_id IS DISTINCT FROM OLD.record_id
      OR NEW.checklist_id IS DISTINCT FROM OLD.checklist_id
      OR NEW.version IS DISTINCT FROM OLD.version OR NEW.name IS DISTINCT FROM OLD.name
      OR NEW.steps IS DISTINCT FROM OLD.steps OR NEW.made_at IS DISTINCT FROM OLD.made_at
      OR (NEW.state = 'open' AND (NEW.closed_at IS NOT NULL OR NEW.closed_by IS NOT NULL
        OR NEW.missed_steps IS NOT NULL))
      OR (NEW.state <> 'open' AND NEW.closed_at IS NULL) THEN
    RAISE EXCEPTION 'core_checklist_fixed';
  END IF;
  IF NEW.state = 'done' AND EXISTS (
      SELECT 1 FROM jsonb_array_elements(NEW.steps) WITH ORDINALITY AS s(value, n)
      WHERE s.value -> 'required' IN ('true'::jsonb, '1'::jsonb)
        AND coalesce((SELECT t.state FROM core_checklist_tick t
          WHERE t.run_id = NEW.id AND t.position = s.n - 1
          ORDER BY t.ticked_at DESC, t.id DESC LIMIT 1), 'cleared') = 'cleared') THEN
    RAISE EXCEPTION 'core_checklist_incomplete';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_checklist_run_12_update BEFORE UPDATE ON core_checklist_run
  FOR EACH ROW
  EXECUTE FUNCTION core_checklist_run_update();

-- core_checklist_run_delete (0815)
CREATE FUNCTION core_checklist_run_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.state != 'open' OR EXISTS (SELECT 1 FROM core_checklist_tick t
      WHERE t.run_id = OLD.id) THEN
    RAISE EXCEPTION 'core_checklist_closed';
  END IF;
  RETURN OLD;
END
$$;
CREATE TRIGGER core_checklist_run_delete BEFORE DELETE ON core_checklist_run
  FOR EACH ROW
  EXECUTE FUNCTION core_checklist_run_delete();

-- core_checklist_day_run_insert (0816)
CREATE FUNCTION core_checklist_day_run_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.object_type = 'checklist.day') != (NEW.doers_kind IS NOT NULL)
      OR (NEW.doers_kind = 'staff' AND NEW.doers_value IS NOT NULL)
      OR (NEW.doers_kind IN ('role', 'grant') AND NEW.doers_value IS NULL)
      OR (NEW.object_type != 'checklist.day' AND NEW.due_at IS NOT NULL)
      OR (NEW.object_type = 'checklist.day' AND NEW.account_id IS NOT NULL) THEN
    RAISE EXCEPTION 'core_checklist_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_checklist_day_run_insert BEFORE INSERT ON core_checklist_run
  FOR EACH ROW
  EXECUTE FUNCTION core_checklist_day_run_insert();

-- core_checklist_day_run_missed (0817): closes is whole seconds since 1970; SQLite's strftime('%s') of a time it could not read was NULL, which a timestamptz cannot be
CREATE FUNCTION core_checklist_day_run_missed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.closed_by IS NOT NULL OR NEW.account_id IS NOT NULL OR NEW.closed_why IS NOT NULL
      OR NEW.closed_at IS NULL
      OR floor(extract(epoch FROM NEW.closed_at)) < OLD.closes THEN
    RAISE EXCEPTION 'core_checklist_window';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_checklist_run_11_checklist_day_run_missed BEFORE UPDATE ON core_checklist_run
  FOR EACH ROW WHEN (OLD.object_type = 'checklist.day' AND OLD.state = 'open'
      AND NEW.state = 'missed')
  EXECUTE FUNCTION core_checklist_day_run_missed();

-- core_checklist_day_run_update (1550): granted_permissions is a JSON array of permission names; ? is SQLite's json_each … value =
CREATE FUNCTION core_checklist_day_run_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- A closed run never changes (as migration 0815's own trigger says, whichever fires first).
  IF OLD.state <> 'open' THEN
    RAISE EXCEPTION 'core_checklist_closed';
  END IF;
  IF NEW.doers_kind IS DISTINCT FROM OLD.doers_kind
      OR NEW.doers_value IS DISTINCT FROM OLD.doers_value
      OR NEW.due_at IS DISTINCT FROM OLD.due_at OR NEW.opens IS DISTINCT FROM OLD.opens
      OR NEW.closes IS DISTINCT FROM OLD.closes
      OR NEW.ended_at IS NOT NULL OR NEW.ended_by IS NOT NULL
      OR (NEW.state = 'open' AND NEW.account_id IS NOT NULL)
      OR NEW.state = 'cancelled' THEN
    RAISE EXCEPTION 'core_checklist_fixed';
  END IF;
  IF NEW.state = 'done' AND NOT (
    -- Someone who may do it, finishing it themselves.
    (NEW.account_id = NEW.closed_by AND NEW.closed_why IS NULL AND EXISTS (
      SELECT 1 FROM core_user u WHERE u.id = NEW.closed_by AND u.kind = 'human'
          AND u.deactivated_at IS NULL
        AND u.support_grant_id IS NULL
        AND (u.pack_role IS NOT NULL OR u.role <> 'viewer')
        AND (OLD.doers_kind = 'staff'
          OR (OLD.doers_kind = 'role' AND ((u.pack_role IS NOT NULL
              AND strpos(OLD.doers_value, '.') > 0
            AND substr(u.pack_role, strpos(u.pack_role, '.') + 1)
              = substr(OLD.doers_value, strpos(OLD.doers_value, '.') + 1))
            OR (u.pack_role IS NULL AND u.role = OLD.doers_value)))
          OR (OLD.doers_kind = 'grant' AND (jsonb_typeof(u.granted_permissions) = 'array'
              AND u.granted_permissions ? OLD.doers_value)))))
    -- Someone who manages checklists, for someone who may do it, with why.
    OR (NEW.account_id IS DISTINCT FROM NEW.closed_by AND NEW.closed_why IS NOT NULL
      AND EXISTS (SELECT 1 FROM core_user m WHERE m.id = NEW.closed_by AND m.kind = 'human'
          AND m.deactivated_at IS NULL AND m.pack_role IS NULL
        AND (m.role = 'admin' OR (jsonb_typeof(m.granted_permissions) = 'array'
            AND m.granted_permissions ? 'checklists:write')))
      AND EXISTS (SELECT 1 FROM core_user u WHERE u.id = NEW.account_id AND u.kind = 'human'
          AND u.deactivated_at IS NULL
        AND u.support_grant_id IS NULL
        AND (u.pack_role IS NOT NULL OR u.role <> 'viewer')
        AND (OLD.doers_kind = 'staff'
          OR (OLD.doers_kind = 'role' AND ((u.pack_role IS NOT NULL
              AND strpos(OLD.doers_value, '.') > 0
            AND substr(u.pack_role, strpos(u.pack_role, '.') + 1)
              = substr(OLD.doers_value, strpos(OLD.doers_value, '.') + 1))
            OR (u.pack_role IS NULL AND u.role = OLD.doers_value)))
          OR (OLD.doers_kind = 'grant' AND (jsonb_typeof(u.granted_permissions) = 'array'
              AND u.granted_permissions ? OLD.doers_value)))))
  ) THEN
    RAISE EXCEPTION 'core_checklist_not_allowed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_checklist_run_10_checklist_day_run_update BEFORE UPDATE ON core_checklist_run
  FOR EACH ROW WHEN (OLD.object_type = 'checklist.day')
  EXECUTE FUNCTION core_checklist_day_run_update();

-- core_checklist_tick -----------------------------------------------------------------------------

-- core_checklist_tick_insert (0815): a step's note is needed when its JSON says true (or 1, as SQLite read true)
CREATE FUNCTION core_checklist_tick_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM core_checklist_run r WHERE r.id = NEW.run_id
      AND r.state = 'open') THEN
    RAISE EXCEPTION 'core_checklist_closed';
  END IF;
  IF EXISTS (SELECT 1 FROM core_checklist_tick t WHERE t.id = NEW.id)
      OR NEW.position >= (SELECT jsonb_array_length(r.steps) FROM core_checklist_run r
        WHERE r.id = NEW.run_id) THEN
    RAISE EXCEPTION 'core_checklist_fixed';
  END IF;
  -- At most 50 ticks of one step of one run: the history every read carries stays bounded.
  IF (SELECT count(*) FROM core_checklist_tick t WHERE t.run_id = NEW.run_id
      AND t.position = NEW.position) >= 50 THEN
    RAISE EXCEPTION 'core_checklist_too_many_ticks';
  END IF;
  IF NEW.state = 'done' AND (NEW.note IS NULL OR trim(NEW.note) = '')
      AND (SELECT r.steps -> NEW.position::int -> 'note' FROM core_checklist_run r
        WHERE r.id = NEW.run_id) IN ('true'::jsonb, '1'::jsonb) THEN
    RAISE EXCEPTION 'core_checklist_note_needed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_checklist_tick_12_insert BEFORE INSERT ON core_checklist_tick
  FOR EACH ROW
  EXECUTE FUNCTION core_checklist_tick_insert();

-- core_checklist_tick_update (0815)
CREATE FUNCTION core_checklist_tick_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_checklist_fixed';
END
$$;
CREATE TRIGGER core_checklist_tick_update BEFORE UPDATE ON core_checklist_tick
  FOR EACH ROW
  EXECUTE FUNCTION core_checklist_tick_update();

-- core_checklist_tick_delete (0815)
CREATE FUNCTION core_checklist_tick_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_checklist_fixed';
END
$$;
CREATE TRIGGER core_checklist_tick_delete BEFORE DELETE ON core_checklist_tick
  FOR EACH ROW
  EXECUTE FUNCTION core_checklist_tick_delete();

-- core_checklist_day_tick_window (0817): opens and closes are whole seconds since 1970 (WHEN, which reads a table, is in the function)
CREATE FUNCTION core_checklist_day_tick_window() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_checklist_run r WHERE r.id = NEW.run_id
      AND r.object_type = 'checklist.day' AND r.state = 'open') THEN
    IF NEW.ticked_at IS NULL OR EXISTS (
        SELECT 1 FROM core_checklist_run r WHERE r.id = NEW.run_id
          AND (floor(extract(epoch FROM NEW.ticked_at)) < r.opens
            OR floor(extract(epoch FROM NEW.ticked_at)) >= r.closes)) THEN
      RAISE EXCEPTION 'core_checklist_window';
    END IF;
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_checklist_tick_11_checklist_day_tick_window BEFORE INSERT ON core_checklist_tick
  FOR EACH ROW
  EXECUTE FUNCTION core_checklist_day_tick_window();

-- core_checklist_day_tick_insert (1550): its WHEN reads a table, so it is in the function
CREATE FUNCTION core_checklist_day_tick_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_checklist_run r WHERE r.id = NEW.run_id
      AND r.object_type = 'checklist.day') THEN
    IF NOT EXISTS (
        SELECT 1 FROM core_checklist_run r JOIN core_user u ON u.id = NEW.ticked_for
        WHERE r.id = NEW.run_id AND u.kind = 'human' AND u.deactivated_at IS NULL
          AND u.support_grant_id IS NULL
          AND (u.pack_role IS NOT NULL OR u.role <> 'viewer')
          AND (r.doers_kind = 'staff'
            OR (r.doers_kind = 'role' AND ((u.pack_role IS NOT NULL
                AND strpos(r.doers_value, '.') > 0
              AND substr(u.pack_role, strpos(u.pack_role, '.') + 1)
                = substr(r.doers_value, strpos(r.doers_value, '.') + 1))
              OR (u.pack_role IS NULL AND u.role = r.doers_value)))
            OR (r.doers_kind = 'grant' AND (jsonb_typeof(u.granted_permissions) = 'array'
                AND u.granted_permissions ? r.doers_value))))
      OR (NEW.on_behalf AND NOT EXISTS (
        SELECT 1 FROM core_user m WHERE m.id = NEW.ticked_by AND m.kind = 'human'
            AND m.deactivated_at IS NULL AND m.pack_role IS NULL
          AND (m.role = 'admin' OR (jsonb_typeof(m.granted_permissions) = 'array'
              AND m.granted_permissions ? 'checklists:write')))) THEN
      RAISE EXCEPTION 'core_checklist_not_allowed';
    END IF;
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_checklist_tick_10_checklist_day_tick_insert BEFORE INSERT ON core_checklist_tick
  FOR EACH ROW
  EXECUTE FUNCTION core_checklist_day_tick_insert();

-- core_checklist_note -----------------------------------------------------------------------------

-- core_checklist_note_insert (0815)
CREATE FUNCTION core_checklist_note_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM core_checklist_note n WHERE n.id = NEW.id)
      OR NOT EXISTS (SELECT 1 FROM core_checklist_run r WHERE r.id = NEW.run_id
      AND r.state != 'open') THEN
    RAISE EXCEPTION 'core_checklist_fixed';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_checklist_note_insert BEFORE INSERT ON core_checklist_note
  FOR EACH ROW
  EXECUTE FUNCTION core_checklist_note_insert();

-- core_checklist_note_update (0815)
CREATE FUNCTION core_checklist_note_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_checklist_fixed';
END
$$;
CREATE TRIGGER core_checklist_note_update BEFORE UPDATE ON core_checklist_note
  FOR EACH ROW
  EXECUTE FUNCTION core_checklist_note_update();

-- core_checklist_note_delete (0815)
CREATE FUNCTION core_checklist_note_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'core_checklist_fixed';
END
$$;
CREATE TRIGGER core_checklist_note_delete BEFORE DELETE ON core_checklist_note
  FOR EACH ROW
  EXECUTE FUNCTION core_checklist_note_delete();
