-- Saved messages for texts (stage 98 step 4, ADR 1320 decision 15): a saved reply that fits the
-- `text` channel is a saved message, written in the message writer's `{detail}` form. Three
-- columns make a product's starter one of them:
--
-- - `starter_key`: the key the product ships it under (setup's `text.saved.starter`). A starter
--   can be reworded and never deleted.
-- - `starter_title`, `starter_body`: the product's own name and words, kept so "Put back the
--   original" has something to put back.
-- - `ready_when`: the moment a screen starts the box with this message ("visit.offer_times"),
--   optional.
ALTER TABLE core_saved_reply ADD COLUMN starter_key text COLLATE "C";
ALTER TABLE core_saved_reply ADD COLUMN starter_title text COLLATE "C";
ALTER TABLE core_saved_reply ADD COLUMN starter_body text COLLATE "C";
ALTER TABLE core_saved_reply ADD COLUMN ready_when text COLLATE "C"
  CHECK (ready_when IS NULL OR length(ready_when) BETWEEN 1 AND 60);
CREATE UNIQUE INDEX core_saved_reply_starter_idx ON core_saved_reply (starter_key)
  WHERE starter_key IS NOT NULL;
