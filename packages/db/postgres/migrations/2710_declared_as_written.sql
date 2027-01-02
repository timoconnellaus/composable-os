-- Stage 191 (ADR 2510): a pack's declaration kept as it was written. `declared` is jsonb, which
-- reorders an object's keys, the shortest first. A pack with a part that turns on with another is
-- made again from it, so its forms, lists and menus came out in that order: a coach's short bio
-- before their name. Adds only: an older release reads `declared` as before.
ALTER TABLE core_extensions ADD COLUMN declared_as_written json;
