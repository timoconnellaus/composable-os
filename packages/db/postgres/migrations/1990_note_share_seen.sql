-- Sharing a note with the client (stage 56 step 5, ADR 1730). `core_activity.shared_at` and
-- `shared_by` (migration 1230) say a note is shared; this table only remembers which customer
-- account has opened a shared note, so "Something new shared with you" goes once they have.
--
-- - One row per note and customer account, written when that account opens the note in its
--   Documents. It holds no text. It goes with its note (the Trash purge, erase), and
--   `note.unshare` deletes a note's rows, so a note shared again is new again.
-- - core_activity_shared_idx: the notes shared now are few beside all activities.
CREATE TABLE core_note_share_seen (
  activity_id text COLLATE "C" NOT NULL REFERENCES core_activity (id) ON DELETE CASCADE,
  customer_id text COLLATE "C" NOT NULL,
  seen_at timestamptz NOT NULL,
  PRIMARY KEY (activity_id, customer_id)
);

CREATE INDEX core_note_share_seen_customer_idx ON core_note_share_seen (customer_id);

CREATE INDEX core_activity_shared_idx ON core_activity (shared_at) WHERE shared_at IS NOT NULL;
