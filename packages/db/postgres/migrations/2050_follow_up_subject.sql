-- Stage 104 step 18 (ADR 1471, amended 2026-12-24): the record a follow-up's words are about, so a
-- text a step sends can name it ("your {type of service} is due"). It is the record that moved the
-- card (a service come due, a quote sent); the host fills the pack's declared blanks from it when
-- the text is due, and only when the record is the person's own.
-- Both or neither: `startFollowUps` writes them together, from a host-checked reference.
-- Not `record_object`/`record_id`, which are the card itself, nor `about`, the pipeline's name.
ALTER TABLE core_follow_up
  ADD COLUMN subject_object text COLLATE "C",
  ADD COLUMN subject_id text COLLATE "C";
