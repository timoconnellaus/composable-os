-- Stage 153 (ADR 2131): limits on how much one Person books (the most at once, the most in a day,
-- two at the same time, two in a row). A write that takes a place counts the Person's others in
-- its own batch, once whatever committed before it is there to count, and fails past the limit.
-- Nothing is kept here: a row is only ever refused or dropped, as in core_client_guard.
--
-- Adds a table, a function and a trigger only; a release before this one runs on this schema.
CREATE TABLE core_limit_guard (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  rule text COLLATE "C" NOT NULL,
  most bigint NOT NULL,
  others bigint NOT NULL
);

CREATE FUNCTION core_limit_guard_check() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.others >= NEW.most THEN
    IF NEW.rule = 'overlap' THEN
      RAISE EXCEPTION 'core_limit_overlap';
    ELSIF NEW.rule = 'in_row' THEN
      RAISE EXCEPTION 'core_limit_in_row';
    ELSIF NEW.rule = 'in_day' THEN
      RAISE EXCEPTION 'core_limit_in_day';
    ELSE
      RAISE EXCEPTION 'core_limit_at_once';
    END IF;
  END IF;
  RETURN NULL;
END
$$;

CREATE TRIGGER core_limit_guard_check BEFORE INSERT ON core_limit_guard
  FOR EACH ROW
  EXECUTE FUNCTION core_limit_guard_check();
