-- Stage 78 (ADR 1940): two words of one kind of business, kept in the platform's own tables, in the
-- platform's words.
--
-- 1. A note's level `coaches` is `carers`: the staff who look after the one Person it is about
--    (`core_person_carer`), whoever they are in the business.
-- 2. An ask of a person nobody is linked to is made to the `business`, not to the `gym`.
--
-- Nobody reads more or less than before: only the stored word changes. The notes themselves are
-- rewritten, so each CHECK leaves first, then the notes, then their trigger and the kinds, then each
-- CHECK returns. It is marked breaking: the release before this one asks for `coaches` by name, so it
-- would show those notes to nobody but admins and would be refused writing one.
-- cos: breaking
ALTER TABLE core_activity DROP CONSTRAINT core_activity_level_check;
ALTER TABLE core_note_kind DROP CONSTRAINT core_note_kind_default_level_check;
ALTER TABLE core_note_kind DROP CONSTRAINT core_note_kind_lowest_level_check;
ALTER TABLE core_note_kind DROP CONSTRAINT core_note_kind_check;
ALTER TABLE core_agreement_ask DROP CONSTRAINT core_agreement_ask_kind_check;

-- The notes move while the notes' trigger still knows only the old words. It ranks a word it does not
-- know as the most private, so it passes every note, also one written before its kind's lowest level
-- was raised (ADR 0833 leaves those where they are). The new trigger would refuse that note.
UPDATE core_activity SET level = 'carers' WHERE level = 'coaches';

CREATE OR REPLACE FUNCTION core_activity_kind_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.type != 'note' THEN
    RAISE EXCEPTION 'core_activity_kind_not_note';
  ELSIF NOT EXISTS (SELECT 1 FROM core_note_kind k WHERE k.id = NEW.kind_id) THEN
    RAISE EXCEPTION 'core_activity_kind_unknown';
  ELSIF (CASE NEW.level WHEN 'staff' THEN 0 WHEN 'carers' THEN 1
      ELSE 2 END) < (SELECT CASE k.lowest_level WHEN 'staff' THEN 0 WHEN 'carers' THEN 1
      ELSE 2 END FROM core_note_kind k WHERE k.id = NEW.kind_id) THEN
    RAISE EXCEPTION 'core_note_below_kind';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION core_activity_kind_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.type != 'note' THEN
    RAISE EXCEPTION 'core_activity_kind_not_note';
  ELSIF NOT EXISTS (SELECT 1 FROM core_note_kind k WHERE k.id = NEW.kind_id) THEN
    RAISE EXCEPTION 'core_activity_kind_unknown';
  ELSIF (CASE NEW.level WHEN 'staff' THEN 0 WHEN 'carers' THEN 1
      ELSE 2 END) < (SELECT CASE k.lowest_level WHEN 'staff' THEN 0 WHEN 'carers' THEN 1
      ELSE 2 END FROM core_note_kind k WHERE k.id = NEW.kind_id) THEN
    RAISE EXCEPTION 'core_note_below_kind';
  END IF;
  RETURN NEW;
END
$$;

UPDATE core_note_kind SET
  default_level = CASE default_level WHEN 'coaches' THEN 'carers' ELSE default_level END,
  lowest_level = CASE lowest_level WHEN 'coaches' THEN 'carers' ELSE lowest_level END
WHERE default_level = 'coaches' OR lowest_level = 'coaches';
UPDATE core_agreement_ask SET kind = 'business' WHERE kind = 'gym';

ALTER TABLE core_activity ADD CONSTRAINT core_activity_level_check
  CHECK (level IN ('staff', 'carers', 'sensitive'));
ALTER TABLE core_note_kind ADD CONSTRAINT core_note_kind_default_level_check
  CHECK (default_level IN ('staff', 'carers', 'sensitive'));
ALTER TABLE core_note_kind ADD CONSTRAINT core_note_kind_lowest_level_check
  CHECK (lowest_level IN ('staff', 'carers', 'sensitive'));
ALTER TABLE core_note_kind ADD CONSTRAINT core_note_kind_check
  CHECK ((CASE default_level WHEN 'staff' THEN 0 WHEN 'carers' THEN 1 ELSE 2 END) >= (CASE lowest_level WHEN 'staff' THEN 0 WHEN 'carers' THEN 1 ELSE 2 END));
ALTER TABLE core_agreement_ask ADD CONSTRAINT core_agreement_ask_kind_check
  CHECK (kind IN ('guardian', 'business'));
