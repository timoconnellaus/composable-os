-- Migration 1737: the builder's draft and its preview copy (stage 87 step 2, ADR 1091). The copy
-- is filled from live and each change is applied to it as it is made; Undo, Refresh and Publish
-- fill it again and replay the changes. A record a change makes on the copy has the copy's id, so
-- the draft keeps which id each change's recorded answer stands for on the copy (`copy_ids`), and
-- the sample rows the builder made there (`samples`), which are replayed on every new copy and
-- never on live.
ALTER TABLE core_build_draft ADD COLUMN copy_ids TEXT NOT NULL DEFAULT '{}';
ALTER TABLE core_build_draft ADD COLUMN samples TEXT NOT NULL DEFAULT '[]';
