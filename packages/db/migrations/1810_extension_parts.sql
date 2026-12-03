-- Migration 1810: declared parts (stage 78 step 5, ADR 1130). A manifest's `parts` are named
-- groups of fields, permissions, tools, views, screens, dashboards and automations that are on
-- only beside the packs they `need`, or when the product switches them on (`switchable`). The
-- host keeps, per installed extension:
--
-- - `declared`: the manifest as the extension declares it, parts and all (null when it declares
--   none: then `manifest` is the declaration). `manifest` stays what is live, the declaration
--   with the parts that are on merged in, so everything that reads it sees only those;
-- - `features`: the switchable parts the product turns on for it (stage 91's
--   `Product.features[packId]`), as the host passes them to the install;
-- - `parts_on`: the parts on at its last install or reconcile, so installing, disabling or
--   enabling a pack it needs finds what changes.
ALTER TABLE core_extensions ADD COLUMN declared TEXT CHECK (declared IS NULL OR json_valid(declared));
ALTER TABLE core_extensions ADD COLUMN features TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(features));
ALTER TABLE core_extensions ADD COLUMN parts_on TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(parts_on));
