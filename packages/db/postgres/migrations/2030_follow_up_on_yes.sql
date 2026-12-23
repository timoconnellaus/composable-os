-- Stage 104 step 18 (ADR 1370, amended 2026-12-24): a follow-up text not sent only because nobody
-- had asked the person about offers by text goes once they say yes.
-- `on_yes` 1: not sent with `no_consent`, and its card is still on that step. A yes makes the
-- card's latest one due again; the card moving on or ending, a reply that stops the step's
-- follow-ups and a STOP each set it back to 0.
ALTER TABLE core_follow_up
  ADD COLUMN on_yes bigint NOT NULL DEFAULT 0 CHECK (on_yes IN (0, 1));

CREATE INDEX core_follow_up_on_yes_idx ON core_follow_up (person_id) WHERE on_yes = 1;
