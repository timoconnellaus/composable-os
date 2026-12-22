-- Stock in several places (stage 105 step 1, stage 37 step 14): how many of a record each place
-- holds. The ledger already names a place on every row ('default' until now); this is its sum for
-- each record at each place, kept by the database on every ledger insert, so no writer of the
-- ledger changes. The total on hand stays capacity's counter, which guards what unpaid orders
-- hold. A named place never goes below nothing; 'default' is left to the total's guard, as before.
CREATE TABLE core_stock_level (
  object_type text COLLATE "C" NOT NULL,
  record_id text COLLATE "C" NOT NULL,
  place text COLLATE "C" NOT NULL,
  on_hand bigint NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (object_type, record_id, place)
);
CREATE INDEX core_stock_level_place_idx ON core_stock_level (object_type, place);

INSERT INTO core_stock_level (object_type, record_id, place, on_hand, updated_at)
  SELECT object_type, record_id, place, sum(quantity), max(at)
  FROM core_stock_movement GROUP BY object_type, record_id, place;

CREATE FUNCTION core_stock_level_move() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  now_on_hand bigint;
BEGIN
  INSERT INTO core_stock_level (object_type, record_id, place, on_hand, updated_at)
    VALUES (NEW.object_type, NEW.record_id, NEW.place, NEW.quantity, NEW.at)
    ON CONFLICT (object_type, record_id, place) DO UPDATE
      SET on_hand = core_stock_level.on_hand + EXCLUDED.on_hand, updated_at = EXCLUDED.updated_at
    RETURNING on_hand INTO now_on_hand;
  IF NEW.place <> 'default' AND now_on_hand < 0 THEN
    RAISE EXCEPTION 'core_stock_place_short';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER core_stock_movement_20_level AFTER INSERT ON core_stock_movement
  FOR EACH ROW
  EXECUTE FUNCTION core_stock_level_move();

-- A level is the ledger's sum: nothing else writes one.
CREATE FUNCTION core_stock_level_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'core_stock_level_derived';
  END IF;
  RETURN COALESCE(NEW, OLD);
END
$$;
CREATE TRIGGER core_stock_level_guard BEFORE INSERT OR UPDATE OR DELETE ON core_stock_level
  FOR EACH ROW
  EXECUTE FUNCTION core_stock_level_guard();

-- Opening stock is recorded once for a record at each place (it was once for a record, when
-- there was one place).
CREATE OR REPLACE FUNCTION core_stock_opening_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.kind = 'opening' AND EXISTS (SELECT 1 FROM core_stock_movement m
      WHERE m.object_type = NEW.object_type AND m.record_id = NEW.record_id
      AND m.place = NEW.place AND m.kind = 'opening') THEN
    RAISE EXCEPTION 'core_stock_opening_exists';
  END IF;
  RETURN NEW;
END
$$;
