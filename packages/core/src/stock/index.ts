// The stock behaviour (stage 37, ADR 0680): a record of an object that declares `stock` has a
// number on hand that nobody types. It changes only by a movement in the ledger
// (core_stock_movement, migration 0930), written in the batch of the write that makes it, and
// the count lives on capacity's counter (core_capacity, migration 0440) so a sale is refused by
// the database past what is available, as a place is:
//
//   places   every unit in, less every unit out by a movement other than a sale
//   taken    every unit sold (an order line's claim, confirmed when the order is paid)
//   held     what unpaid orders hold
//
//   on hand = places - taken          available = on hand - held
//
// A record nobody counts (ADR 2451) has no `places` and no counter it draws on: it is never sold
// out, its sales write no movement, and its ledger's sum stays 0. The first movement, or
// `stock.count`, starts its count.
//
// A movement other than a sale is three statements, with no read before them: the counter made if
// it is missing (a record made before its object had stock), its places moved by the signed
// quantity, then the ledger row. Taking places below what is held and sold is refused by
// migration 0440's trigger with the numbers, so a correction can never make held stock vanish. A
// sale is capacity's claim (orders/holds.ts) and writes its `sold` row in the paid batch, before
// the claim is confirmed (`soldStatements`).
//
// A movement is at the one default place (STOCK_PLACE), or at a place's record for a thing kept in
// several (ADR 1387). A thing sold may be counted as one of those (counted-as.ts, ADR 1930): its
// sales and its numbers are then that record's.
import {
  type CoreDatabase,
  type CrmDb,
  jsonList,
  jsonRows,
  type StockMovementKind,
  typed,
} from "@composable-os/db";
import { CompiledQuery, type Kysely, sql } from "kysely";
import { setStockLookup, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { newId } from "../ids.ts";
import { countedJoin } from "./counted-as.ts";
import { soldFromAt } from "./places.ts";

setStockLookup((object) => Boolean(getObject(object)?.stock));

/** The place of every movement of a thing kept in one place (ADR 0680). */
export const STOCK_PLACE = "default";

/** Statements per movement other than a sale: the counter made if missing, moved, the ledger row. */
export const MOVEMENT_STATEMENTS = 3;

/** What moved the stock: an order line, a record, or a person's own correction. */
export interface MovementSource {
  type: string;
  id: string;
}

/** One movement of a record's stock, other than a sale. */
export interface MovementInput {
  object: string;
  record: string;
  /** Signed: in is positive, out negative. Never 0. */
  quantity: number;
  kind: Exclude<StockMovementKind, "sold">;
  source: MovementSource;
  /** The staff account that made it; null for the host. */
  by: string | null;
  note?: string | null | undefined;
  /** Minor units, for what was received. */
  unitCost?: number | null | undefined;
  /** The movement's id, when the caller needs it (default a new stm_ id). */
  id?: string;
  /**
   * The place it is at (stage 105): a record's id of the object the stock object names as its
   * places. Left out, the one default place (`STOCK_PLACE`).
   */
  place?: string;
}

/**
 * The statements of one movement: the counter's places by the quantity, then the ledger row.
 * Queue them in the batch of the write that makes the movement. Too few on hand for what unpaid
 * orders hold fails the batch with the counter's refusal (errors.ts, `capacityRefusal`).
 */
export function movementStatements(
  input: MovementInput,
  now: string,
): { id: string; statements: CompiledQuery[] } {
  if (!Number.isInteger(input.quantity) || input.quantity === 0) {
    throw new ValidationError("A stock movement is a whole number, not 0", {
      rule: "stock",
      object: input.object,
      record: input.record,
      quantity: input.quantity,
    });
  }
  const id = input.id ?? newId("stockMovement");
  return {
    id,
    statements: [
      // Not an upsert of the quantity: migration 0440's insert trigger would judge a negative one
      // before the conflict made it an update.
      stockCounterInsert(input.object, input.record, now),
      CompiledQuery.raw(
        "UPDATE core_capacity SET places = coalesce(places, taken) + ?, updated_at = ? WHERE object_type = ? AND record_id = ?",
        [input.quantity, now, input.object, input.record],
      ),
      CompiledQuery.raw(
        "INSERT INTO core_stock_movement (id, object_type, record_id, place, quantity, kind, source_type, source_id, by_user, at, note, unit_cost) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
          id,
          input.object,
          input.record,
          input.place ?? STOCK_PLACE,
          input.quantity,
          input.kind,
          input.source.type,
          input.source.id,
          input.by,
          now,
          input.note ?? null,
          input.unitCost ?? null,
        ],
      ),
    ],
  };
}

/** Statements a paid order's sale adds, whatever the number of lines: the counters locked, the rows. */
export const SOLD_STATEMENTS = 2;

/**
 * The statements that write a paid order's `sold` movements, sourced to its order lines, with no
 * read before them. Queue them before the order's claims are confirmed, in the paid batch; a claim
 * already confirmed writes nothing again. `objects` are those of the order's stock lines: none, no
 * statement.
 *
 * A held claim on a stock record writes one row named after it (stm_ + its ULID), at the one
 * default place. A claim on a record counted as another (ADR 1930) is written on that one: off the
 * place its sales come off first (one at the order's location, ADR 2452), then off those with most left once every line of the order has
 * had its own, a row for each place it takes. The first statement locks those counters, which every movement of the record moves first, so what the
 * places hold cannot change between the read here and the rows. The records sold are locked before
 * what they are counted as, as a claim locks them. A sale of a thing nobody counts writes no row.
 */
export function soldStatements(
  db: Kysely<CoreDatabase>,
  orderId: string,
  objects: readonly string[],
  now: string,
): CompiledQuery[] {
  const stocked = [...new Set(objects)];
  if (!stocked.length) return [];
  const held = sql`c.for_type = 'order' AND c.for_id = ${orderId} AND c.state = 'held' AND c.object_type IN ${jsonList(stocked)}`;
  return [
    sql`SELECT 1 FROM core_capacity k WHERE (k.object_type, k.record_id) IN (SELECT c.object_type, c.record_id FROM core_capacity_claim c WHERE ${held} UNION SELECT c.pool_object_type, c.pool_record_id FROM core_capacity_claim c WHERE ${held} AND c.pool_record_id IS NOT NULL) ORDER BY k.sold_from IS NULL, k.object_type, k.record_id FOR UPDATE`.compile(
      db,
    ),
    // `due`: what each claim takes. `own`: what of it comes off the place its sales come off first,
    // the claims on one place taking turns. `rest`: what that place could not give, and where it
    // stands among the claims on the same record. `kept`: what each place then has left, in the
    // order they give it; the last has no end, and is all a record with its own count has. A claim's
    // rest takes from a place where the two overlap.
    sql`WITH due AS (
      SELECT c.id, l.id AS line, c.quantity, ${soldFromAt(orderId)} AS sold_from,
        coalesce(c.pool_object_type, c.object_type) AS object_type,
        coalesce(c.pool_record_id, c.record_id) AS record_id
      FROM core_capacity_claim c
      JOIN core_order_line l ON l.order_id = c.for_id AND l.object_type = c.object_type AND l.record_id = c.record_id
      JOIN core_capacity s ON s.object_type = c.object_type AND s.record_id = c.record_id
      WHERE ${held} AND (s.places IS NOT NULL OR s.pool_record_id IS NOT NULL)
    ), levels AS (
      SELECT v.object_type, v.record_id, v.place, v.on_hand FROM core_stock_level v
      WHERE v.on_hand > 0 AND (v.object_type, v.record_id) IN (SELECT d.object_type, d.record_id FROM due d WHERE d.sold_from IS NOT NULL)
    ), own AS (
      SELECT d.id, v.object_type, v.record_id, v.place,
        least(d.quantity, greatest(v.on_hand + d.quantity - sum(d.quantity) OVER (PARTITION BY d.object_type, d.record_id, d.sold_from ORDER BY d.id), 0)) AS quantity
      FROM due d
      JOIN levels v ON v.object_type = d.object_type AND v.record_id = d.record_id AND v.place = d.sold_from
    ), rest AS (
      SELECT r.id, r.object_type, r.record_id, r.quantity,
        sum(r.quantity) OVER (PARTITION BY r.object_type, r.record_id ORDER BY r.id) AS upto
      FROM (SELECT d.id, d.object_type, d.record_id, d.quantity - coalesce(o.quantity, 0) AS quantity FROM due d LEFT JOIN own o ON o.id = d.id) r
      WHERE r.quantity > 0
    ), places AS (
      SELECT p.object_type, p.record_id, p.place, p.on_hand,
        sum(p.on_hand) OVER (PARTITION BY p.object_type, p.record_id ORDER BY p.on_hand DESC, p.place) AS upto
      FROM (SELECT v.object_type, v.record_id, v.place, v.on_hand - coalesce((SELECT sum(o.quantity) FROM own o WHERE o.object_type = v.object_type AND o.record_id = v.record_id AND o.place = v.place), 0) AS on_hand FROM levels v) p
      WHERE p.on_hand > 0
    ), kept AS (
      SELECT object_type, record_id, place, upto - on_hand AS since, upto FROM places
      UNION ALL
      SELECT r.object_type, r.record_id, CAST(${STOCK_PLACE} AS text), coalesce((SELECT sum(p.on_hand) FROM places p WHERE p.object_type = r.object_type AND p.record_id = r.record_id), 0), NULL
      FROM (SELECT DISTINCT object_type, record_id FROM rest) r
    ), pieces AS (
      SELECT o.id, o.object_type, o.record_id, o.place, o.quantity, -1 AS since FROM own o WHERE o.quantity > 0
      UNION ALL
      SELECT r.id, r.object_type, r.record_id, k.place,
        least(r.upto, k.upto) - greatest(r.upto - r.quantity, k.since), k.since
      FROM rest r
      JOIN kept k ON k.object_type = r.object_type AND k.record_id = r.record_id
        AND k.since < r.upto AND (k.upto IS NULL OR k.upto > r.upto - r.quantity)
    ), taken AS (
      SELECT p.id, d.line, p.object_type, p.record_id, p.place, p.quantity,
        row_number() OVER (PARTITION BY p.id ORDER BY p.since) AS piece
      FROM pieces p JOIN due d ON d.id = p.id
    )
    INSERT INTO core_stock_movement (id, object_type, record_id, place, quantity, kind, source_type, source_id, by_user, at, note, unit_cost)
    SELECT 'stm_' || CASE WHEN t.piece = 1 THEN substr(t.id, 5) ELSE substr(t.id, 5, 10) || upper(substr(md5(t.id || ' ' || t.piece), 1, 16)) END,
      t.object_type, t.record_id, t.place, -t.quantity, 'sold', 'order_line', t.line, NULL, ${typed(db, now, "timestamptz")}, NULL, NULL
    FROM taken t`.compile(db),
  ];
}

/**
 * The statement that gives a new record of a stock object its counter, with nothing on hand, or
 * not counted yet (`stock.startsOff`, ADR 2451).
 */
export function stockCounterInsert(
  object: string,
  record: string,
  now: string,
  startsOff = false,
): CompiledQuery {
  return CompiledQuery.raw(
    `INSERT INTO core_capacity (object_type, record_id, places, updated_at) VALUES (?, ?, ${startsOff ? "NULL" : "0"}, ?) ON CONFLICT (object_type, record_id) DO NOTHING`,
    [object, record, now],
  );
}

/**
 * The statement that gives every record a JSON list names (`[{ "r": <id> }, …]`) a counter with
 * nothing on hand where it has none: the first statement of a record's stockMoves (moves.ts).
 */
export function stockCounterInsertMany(
  db: Kysely<CoreDatabase>,
  object: string,
  json: string,
  now: string,
): CompiledQuery {
  return sql`INSERT INTO core_capacity (object_type, record_id, places, updated_at) SELECT DISTINCT CAST(${object} AS text), j.value ->> 'r', 0, ${typed(db, now, "timestamptz")} FROM ${jsonRows(db, json)} WHERE true ON CONFLICT (object_type, record_id) DO NOTHING`.compile(
    db,
  );
}

/** A counter with nothing on hand for an object's records that have none (an object gaining stock). */
export function backfillStockCounters(input: {
  object: string;
  table: string;
  now: string;
  /** The object's records start uncounted (`stock.startsOff`). */
  startsOff?: boolean;
  /** The handle the statement runs on: on Postgres the time is cast (an INSERT … SELECT's bound value is text there). */
  db?: CrmDb | Kysely<CoreDatabase>;
  /** Or, where the caller has no handle (the reconciler's plan), whether it is Postgres. */
  pg?: boolean;
}): CompiledQuery {
  const at = "CAST(? AS timestamptz)";
  return CompiledQuery.raw(
    `INSERT INTO core_capacity (object_type, record_id, places, updated_at) SELECT CAST(? AS text), t.id, ${input.startsOff ? "CAST(NULL AS integer)" : "0"}, ${at} FROM ${input.table} t WHERE true ON CONFLICT (object_type, record_id) DO NOTHING`,
    [input.object, input.now],
  );
}

/** One place's stock of a record: how many it holds (the ledger's sum there, migration 1960). */
export interface StockLevel {
  place: string;
  onHand: number;
}

/** How many of a record each place holds, places that hold none left out, by place. */
export async function readStockLevels(
  db: Kysely<CoreDatabase>,
  object: string,
  record: string,
): Promise<StockLevel[]> {
  const rows = await db
    .selectFrom("core_stock_level")
    .select(["place", "on_hand"])
    .where("object_type", "=", object)
    .where("record_id", "=", record)
    .where("on_hand", "<>", 0)
    .orderBy("place")
    .execute();
  return rows.map((row) => ({ place: row.place, onHand: Number(row.on_hand) }));
}

/** What a thing nobody counts has available: more than any order asks for. */
const UNCOUNTED = Number.MAX_SAFE_INTEGER;

/** A record's numbers, read from its counter: on hand, held and available. */
export interface StockNumbers {
  onHand: number;
  held: number;
  available: number;
  /** Nobody counts it (ADR 2451): it always has one, and the numbers mean nothing. */
  uncounted?: boolean;
}

/** A record's numbers, and the counter they are on: two records counted as one have the same. */
export interface CountedNumbers extends StockNumbers {
  counter: string;
}

/**
 * The numbers of an object's records, by id: each from the counter its stock is on, its own or
 * that of the record it is counted as (ADR 1930). A record with no counter has none of anything.
 */
export async function readStockNumbersOf(
  db: Kysely<CoreDatabase>,
  records: readonly { object: string; id: string }[],
): Promise<(object: string, id: string) => CountedNumbers> {
  const { rows } = records.length
    ? await sql<{
        o: string;
        r: string;
        counter: string;
        places: unknown;
        tied: boolean;
        held: unknown;
        taken: unknown;
      }>`
        SELECT own.object_type AS o, own.record_id AS r, c.object_type || ' ' || c.record_id AS counter, c.places, own.pool_record_id IS NOT NULL AS tied, c.held, c.taken
        FROM core_capacity own ${sql.raw(countedJoin("own", "c"))}
        WHERE (own.object_type, own.record_id) IN (${sql.join(
          records.map((record) => sql`(${record.object}, ${record.id})`),
        )})`.execute(db)
    : { rows: [] };
  return (object, id) => {
    const row = rows.find((r) => r.o === object && r.r === id);
    const onHand = Number(row?.places ?? 0) - Number(row?.taken ?? 0);
    const held = Number(row?.held ?? 0);
    const counter = row?.counter ?? `${object} ${id}`;
    if (row && row.places === null && !row.tied) {
      return { onHand: 0, held, available: UNCOUNTED, counter, uncounted: true };
    }
    return { onHand, held, available: Math.max(onHand - held, 0), counter };
  };
}

export async function readStockNumbers(
  db: Kysely<CoreDatabase>,
  object: string,
  record: string,
): Promise<StockNumbers> {
  const numbers = (await readStockNumbersOf(db, [{ object, id: record }]))(object, record);
  const { counter: _, ...rest } = numbers;
  return rest;
}
