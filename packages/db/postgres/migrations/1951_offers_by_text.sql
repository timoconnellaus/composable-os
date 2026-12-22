-- Offers by text (stage 103 step 6, ADR 1370): the consent register takes `terms` as a way a
-- choice was made. A yes from accepted terms is written only while the business's setting says
-- terms count, never over a no or a stop, and counts only while that setting is on.
-- The check is replaced by a wider one. Marked because a release before this one does not know
-- `terms`, so going back across it once such a row exists is not safe.
-- cos: breaking
ALTER TABLE core_contact_choice DROP CONSTRAINT core_contact_choice_how_check;
ALTER TABLE core_contact_choice ADD CONSTRAINT core_contact_choice_how_check CHECK (how IN ('member', 'staff_on_request', 'staff_from_paper', 'form', 'checkout', 'stop_link', 'stop_reply', 'start_reply', 'import', 'merge', 'terms'));
