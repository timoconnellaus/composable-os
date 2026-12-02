-- Migration 1750: every tick is yours (stage 86 step 1, the owner's review of 2026-12-02).
-- Someone who manages checklists (an admin, or a holder of `checklists:write`) ticks a day's
-- checklist as themselves, and finishes it as themselves, when they are not in the group that
-- may do it. Migration 1550's two triggers refused that: a tick had to be for someone who may
-- do it. They are made again with that one case added. Nothing else in them changes, and no
-- stored row changes.

DROP TRIGGER IF EXISTS core_checklist_day_run_update;
DROP TRIGGER IF EXISTS core_checklist_day_tick_insert;

CREATE TRIGGER core_checklist_day_run_update
BEFORE UPDATE ON core_checklist_run
WHEN OLD.object_type = 'checklist.day'
BEGIN
  -- A closed run never changes (as migration 0815's own trigger says, whichever fires first).
  SELECT RAISE(ABORT, 'core_checklist_closed') WHERE OLD.state != 'open';
  SELECT RAISE(ABORT, 'core_checklist_fixed')
  WHERE NEW.doers_kind IS NOT OLD.doers_kind OR NEW.doers_value IS NOT OLD.doers_value
    OR NEW.due_at IS NOT OLD.due_at OR NEW.opens IS NOT OLD.opens OR NEW.closes IS NOT OLD.closes
    OR NEW.ended_at IS NOT NULL OR NEW.ended_by IS NOT NULL
    OR (NEW.state = 'open' AND NEW.account_id IS NOT NULL)
    OR NEW.state = 'cancelled';
  SELECT RAISE(ABORT, 'core_checklist_not_allowed')
  WHERE NEW.state = 'done' AND NOT (
    -- Someone who may do it, finishing it themselves.
    (NEW.account_id = NEW.closed_by AND NEW.closed_why IS NULL AND EXISTS (
      SELECT 1 FROM core_user u WHERE u.id = NEW.closed_by AND u.kind = 'human'
        AND u.deactivated_at IS NULL AND u.support_grant_id IS NULL
        AND (u.pack_role IS NOT NULL OR u.role != 'viewer')
        AND (OLD.doers_kind = 'staff'
          OR (OLD.doers_kind = 'role' AND ((u.pack_role IS NOT NULL AND instr(OLD.doers_value, '.') > 0
            AND substr(u.pack_role, instr(u.pack_role, '.') + 1) = substr(OLD.doers_value, instr(OLD.doers_value, '.') + 1))
            OR (u.pack_role IS NULL AND u.role = OLD.doers_value)))
          OR (OLD.doers_kind = 'grant' AND json_valid(u.granted_permissions) AND EXISTS (
            SELECT 1 FROM json_each(u.granted_permissions) g WHERE g.value = OLD.doers_value)))))
    -- Someone who manages checklists, finishing it as themselves (migration 1750).
    OR (NEW.account_id = NEW.closed_by AND NEW.closed_why IS NULL
      AND EXISTS (SELECT 1 FROM core_user m WHERE m.id = NEW.closed_by AND m.kind = 'human'
        AND m.deactivated_at IS NULL AND m.pack_role IS NULL
        AND (m.role = 'admin' OR (json_valid(m.granted_permissions) AND EXISTS (
          SELECT 1 FROM json_each(m.granted_permissions) g WHERE g.value = 'checklists:write')))))
    -- Someone who manages checklists, for someone who may do it, with why.
    OR (NEW.account_id IS NOT NEW.closed_by AND NEW.closed_why IS NOT NULL
      AND EXISTS (SELECT 1 FROM core_user m WHERE m.id = NEW.closed_by AND m.kind = 'human'
        AND m.deactivated_at IS NULL AND m.pack_role IS NULL
        AND (m.role = 'admin' OR (json_valid(m.granted_permissions) AND EXISTS (
          SELECT 1 FROM json_each(m.granted_permissions) g WHERE g.value = 'checklists:write'))))
      AND EXISTS (SELECT 1 FROM core_user u WHERE u.id = NEW.account_id AND u.kind = 'human'
        AND u.deactivated_at IS NULL AND u.support_grant_id IS NULL
        AND (u.pack_role IS NOT NULL OR u.role != 'viewer')
        AND (OLD.doers_kind = 'staff'
          OR (OLD.doers_kind = 'role' AND ((u.pack_role IS NOT NULL AND instr(OLD.doers_value, '.') > 0
            AND substr(u.pack_role, instr(u.pack_role, '.') + 1) = substr(OLD.doers_value, instr(OLD.doers_value, '.') + 1))
            OR (u.pack_role IS NULL AND u.role = OLD.doers_value)))
          OR (OLD.doers_kind = 'grant' AND json_valid(u.granted_permissions) AND EXISTS (
            SELECT 1 FROM json_each(u.granted_permissions) g WHERE g.value = OLD.doers_value)))))
  );
END;

-- A day run's tick is for someone who may do it, made by them, or for them by someone who
-- manages checklists, or it is the own tick of someone who manages checklists.
CREATE TRIGGER core_checklist_day_tick_insert
BEFORE INSERT ON core_checklist_tick
WHEN EXISTS (SELECT 1 FROM core_checklist_run r WHERE r.id = NEW.run_id
  AND r.object_type = 'checklist.day')
BEGIN
  SELECT RAISE(ABORT, 'core_checklist_not_allowed')
  WHERE NOT EXISTS (
    SELECT 1 FROM core_checklist_run r JOIN core_user u ON u.id = NEW.ticked_for
    WHERE r.id = NEW.run_id AND u.kind = 'human' AND u.deactivated_at IS NULL
      AND u.support_grant_id IS NULL AND (u.pack_role IS NOT NULL OR u.role != 'viewer')
      AND (r.doers_kind = 'staff'
        OR (r.doers_kind = 'role' AND ((u.pack_role IS NOT NULL AND instr(r.doers_value, '.') > 0
            AND substr(u.pack_role, instr(u.pack_role, '.') + 1) = substr(r.doers_value, instr(r.doers_value, '.') + 1))
          OR (u.pack_role IS NULL AND u.role = r.doers_value)))
        OR (r.doers_kind = 'grant' AND json_valid(u.granted_permissions) AND EXISTS (
          SELECT 1 FROM json_each(u.granted_permissions) g WHERE g.value = r.doers_value))))
    -- Unless it is their own tick and they manage checklists (migration 1750).
    AND NOT (NEW.ticked_for = NEW.ticked_by AND NEW.on_behalf = 0
      AND EXISTS (SELECT 1 FROM core_user m WHERE m.id = NEW.ticked_by AND m.kind = 'human'
        AND m.deactivated_at IS NULL AND m.pack_role IS NULL
        AND (m.role = 'admin' OR (json_valid(m.granted_permissions) AND EXISTS (
          SELECT 1 FROM json_each(m.granted_permissions) g WHERE g.value = 'checklists:write')))))
    OR (NEW.on_behalf = 1 AND NOT EXISTS (
      SELECT 1 FROM core_user m WHERE m.id = NEW.ticked_by AND m.kind = 'human'
        AND m.deactivated_at IS NULL AND m.pack_role IS NULL
        AND (m.role = 'admin' OR (json_valid(m.granted_permissions) AND EXISTS (
          SELECT 1 FROM json_each(m.granted_permissions) g WHERE g.value = 'checklists:write')))));
END;
