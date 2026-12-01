-- Migration 1610: what a Person's measures read (stage 82 step 1, ADR 1020).
--
-- Measures are figures about a Person that shipped packs offer to a business's rules ("visits in
-- the last 2 weeks", "payments failed in a row", "Experience"). The host keeps what they need in
-- the batch of the write that makes it, never pack code and never a nightly recomputation:
--
--   * core_person_tally: for a signal a pack declares `counted` (`bookings.attended`), how many
--     times each Person had it on each of the business's days. One row per Person, signal and day
--     with something in it; a write adds to it in one upsert however many records it writes, and a
--     declared `leaves` (a tick taken back) takes one off. The day is the one the signal declares
--     it is about (a booking's class's day), else the write's clock's; a take-off with no declared
--     day comes off the latest day with a count. `bulk` is how
--     many of `n` came from bulk writes (an import, a change to many records). Read by
--     `(signal, day)` for a rule over everyone and by the primary key for one Person. Kept 26 weeks.
--   * core_person_answer: a Person's latest answer to each choice question a form marks a fact
--     (Forms), written in the submission's batch: the question's key, the option chosen, the form
--     and when. A later answer replaces it; an answer from an address the host could not confirm
--     only fills one that is missing, as it fills only a Person's empty fields.
--   * core_subscription.failed_in_row: failed payment attempts since the last paid invoice, one
--     more per failed attempt's event and back to 0 on a paid one (ADR 1020's `figure`).
--
-- Like signals, tallies and answers are in no `rec_*` view, export or dashboard; erase deletes a
-- Person's rows and merge adds the tallies and keeps the later answer.
CREATE TABLE core_person_tally (
  person_id TEXT NOT NULL,
  signal TEXT NOT NULL,
  -- YYYY-MM-DD in the business's time zone when it was written.
  day TEXT NOT NULL,
  -- Never below 0: the host's upsert clamps it. No CHECK, because a take-off's row carries a
  -- negative count that only ever meets the existing day it takes from, and SQLite checks a row
  -- before it finds the conflict.
  n INTEGER NOT NULL DEFAULT 0,
  bulk INTEGER NOT NULL DEFAULT 0 CHECK (bulk >= 0),
  PRIMARY KEY (person_id, signal, day)
) WITHOUT ROWID;

CREATE INDEX core_person_tally_day_idx ON core_person_tally (signal, day);

CREATE TABLE core_person_answer (
  person_id TEXT NOT NULL,
  question_key TEXT NOT NULL,
  value TEXT NOT NULL,
  -- The form's object and record (`forms.form`, its id).
  form_object TEXT NOT NULL,
  form_id TEXT NOT NULL,
  at TEXT NOT NULL,
  PRIMARY KEY (person_id, question_key)
) WITHOUT ROWID;

CREATE INDEX core_person_answer_key_idx ON core_person_answer (question_key, value);

ALTER TABLE core_subscription ADD COLUMN failed_in_row INTEGER NOT NULL DEFAULT 0
  CHECK (failed_in_row >= 0);
