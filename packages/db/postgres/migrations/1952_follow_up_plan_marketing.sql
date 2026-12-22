-- Stage 103 (ADR 1370, amended 2026-12-22): what a step's follow-up texts are about.
-- `marketing` 1 (the default): every text after the one that answers the enquiry is an offer and
-- needs the person's yes to offers by text. 0: the texts are about the person's own enquiry,
-- quote or job ("did you get our quote?") and need no yes; a STOP still stops them. Only a person
-- sets it (`followUp.plan.save`).
ALTER TABLE core_follow_up_plan
  ADD COLUMN marketing bigint NOT NULL DEFAULT 1 CHECK (marketing IN (0, 1));
