// Lent and bought with a booking (stage 185, ADR 2454). A gear answer of "borrow" keeps one aside
// for the time of the class, and "buy" takes one off the shelf, in the batch that writes the booking.
// So the last pair is never promised twice, and somebody who can't come gives it back by cancelling.
//
//   booked or its answer changed   what is wanted now is kept, what is not is let go
//   cancelled, moved, called off   what was kept is free again (`bringOf.leave`), and what was bought
//                                  is back on the shelf
//   the class itself moves         what was kept moves with it, each its own where that is free then;
//                                  what doesn't fit at the new time is let go and the staff are told
//
// What went out already stays out until it is given back. Whether money goes back is the booking's.

import { jsonColumn } from "@composable-os/db";
import { gearChoicesOf } from "@composable-os/sdk";
import { type Kysely, sql } from "kysely";
import { businessName } from "../agreements/copy.ts";
import { ConflictError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { loadRecord } from "../operations/record-shape.ts";
import { pathReader } from "../records/windows.ts";
import { queueNotice } from "../staffing/rosterers.ts";
import { movementStatements, readStockNumbers, STOCK_PLACE } from "../stock/index.ts";
import { toldOf, watchLow } from "../stock/low.ts";
import { stockHeldAt } from "../stock/places.ts";
import { hostView } from "../visibility/host-view.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import {
  columnOn,
  dueBack,
  type FreeUnit,
  freeUnits,
  type Lender,
  lenderFor,
  noteGiven,
  noteLeft,
  type Values,
} from "./free.ts";
import { loadHire } from "./index.ts";

// biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema; names come from the registry.
type AnyDb = Kysely<any>;

const documentIn = (value: unknown): unknown =>
  typeof value === "string" && value ? jsonColumn(value) : (value ?? null);

const text = (value: unknown) => (typeof value === "string" && value ? value : null);

/** What a loan says it was made with. */
export const sourceOf = (object: ObjectDefinition, id: string) => `${object.name}:${id}`;

/** The gear objects of the pack whose things say what they lend or sell. */
const gearOf = (object: ObjectDefinition) =>
  listObjects().filter((o) => o.gear && o.extension === object.extension);

const relationOn = (object: ObjectDefinition, name: string | undefined) =>
  object.fields.find((f) => f.name === name && f.options?.to);

/** What one thing people need lends and sells: null where it does neither, or nobody counts it. */
export interface GearSource {
  lend: { lender: Lender; hire: string } | null;
  buy: { object: ObjectDefinition; id: string } | null;
}

export function gearSource(gear: ObjectDefinition, values: Values): GearSource {
  const lend = relationOn(gear, gear.gear?.lend);
  const hire = lend ? text(values[lend.name]) : null;
  const lender = hire ? lenderFor(lend?.options?.to) : null;
  const buy = relationOn(gear, gear.gear?.buy);
  const sold = buy ? getObject(buy.options?.to ?? "") : undefined;
  const id = buy ? text(values[buy.name]) : null;
  return {
    lend: lender && hire ? { lender, hire } : null,
    buy: sold?.stock && id ? { object: sold, id } : null,
  };
}

interface Kept {
  id: string;
  hire: string;
  unit: string;
  state: string;
  starts: unknown;
  ends: unknown;
}

/** The loans made with a booking that somebody still has, or will. */
async function keptWith(ctx: HandlerContext, lender: Lender, sources: string[]): Promise<Kept[]> {
  const { object, lends, occupies } = lender;
  const col = (name: string | undefined) => columnOn(object, name) as string;
  return (await (ctx.db as AnyDb)
    .selectFrom(visibleSource(orgReader(ctx.db), object))
    .select([
      "id",
      `${col(lends.of)} as hire`,
      `${col(occupies.thing)} as unit`,
      `${col(object.states?.field)} as state`,
      `${col(occupies.starts)} as starts`,
      `${col(occupies.ends)} as ends`,
    ])
    .where(col(lends.source), "in", sources)
    .where(col(object.states?.field), "in", [
      lends.states.booked,
      lends.states.out,
      lends.states.late,
    ])
    // Whoever booked first keeps theirs, when a class moves to a time with fewer free.
    .orderBy("created_at")
    .orderBy("id")
    .execute()) as Kept[];
}

/** The loans that are a booking's own (and the one it replaces), by id: never in its own way. */
export async function ownLoans(
  ctx: HandlerContext,
  lender: Lender,
  object: ObjectDefinition,
  ids: readonly (string | null | undefined)[],
): Promise<Set<string>> {
  const sources = ids.flatMap((id) => (id ? [sourceOf(object, id)] : []));
  if (!sources.length) return new Set();
  return new Set((await keptWith(ctx, lender, sources)).map((k) => k.id));
}

/** When a booking's things are out: from when it starts to when it ends, or as long as a hire says. */
export async function timeOf(ctx: HandlerContext, object: ObjectDefinition, values: Values) {
  const spec = object.bringOf;
  if (!spec?.at) return null;
  const paths = pathReader(orgReader(ctx.db), object, values);
  const starts = text(await paths.read(spec.at));
  if (!starts) return null;
  return {
    starts: new Date(starts).toISOString(),
    until: spec.until ? text(await paths.read(spec.until)) : null,
    location: await paths.location(),
    zone: (await businessName(ctx.db)).timezone,
  };
}

/** Whether one of a hire is free for a booking, leaving out what is its own already. */
export async function lendable(
  ctx: HandlerContext,
  object: ObjectDefinition,
  { lender, hire: id }: { lender: Lender; hire: string },
  time: Time,
  ids: readonly (string | null)[],
): Promise<boolean> {
  const hire = await loadHire(ctx, lender, id);
  if (!hire) return false;
  const units = await freeUnits(ctx, lender, {
    hire: id,
    from: time.starts,
    to: dueBack(lender, hire.values, time.starts, time.zone, time.until),
    location: time.location,
    not: await ownLoans(ctx, lender, object, ids),
  });
  return units.length > 0;
}

async function release(ctx: HandlerContext, lender: Lender, loan: Kept): Promise<void> {
  const { object, lends } = lender;
  const { updateRecord } = await import("../operations/record.ts");
  noteLeft(ctx, loan.id);
  await updateRecord(
    ctx,
    object,
    loan.id,
    { [object.states?.field as string]: lends.states.cancelled },
    { by: "host" },
  );
}

/**
 * Keeps what a booking borrows and takes what it buys, or lets them go, as it is written. `after` is
 * the booking as the write leaves it, its answers settled (bring/enforce.ts).
 */
export async function keepForBooking(
  outer: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Values | null,
  after: Values,
): Promise<void> {
  const spec = object.bringOf;
  if (!spec?.at) return;
  const stateField = object.states?.field ?? "";
  const state = text(after[stateField]) ?? object.states?.initial ?? "";
  const holds = spec.enter.includes(state);
  const leaves = spec.leave?.includes(state) ?? false;
  if (!holds && !(leaves && before)) return;
  const sameList = (name: string) =>
    before !== null &&
    JSON.stringify(gearChoicesOf(documentIn(before[name]))) ===
      JSON.stringify(gearChoicesOf(documentIn(after[name])));
  const local = [spec.person, stateField, spec.at.split(".")[0], (spec.until ?? "").split(".")[0]];
  if (
    before !== null &&
    sameList(spec.choices) &&
    local.every((name) => !name || (before[name] ?? null) === (after[name] ?? null))
  ) {
    return;
  }
  const choices = gearChoicesOf(documentIn(after[spec.choices]));
  const old = before ? gearChoicesOf(documentIn(before[spec.choices])) : [];
  if (![...choices, ...old].some((c) => c.way === "borrow" || c.way === "buy")) return;
  const things = gearOf(object);
  if (!things.length) return;
  const ctx = hostView(outer);
  const reader = orgReader(ctx.db);
  const borrows: { lender: Lender; hire: string; price: number }[] = [];
  const buys: { object: ObjectDefinition; id: string }[] = [];
  // Every lender the booking may have something from already, wanted now or not.
  const from = new Map<string, Lender>();
  const sold = new Map<string, { object: ObjectDefinition; id: string }>();
  for (const choice of [
    ...old.map((c) => ({ ...c, now: false })),
    ...choices.map((c) => ({ ...c, now: true })),
  ]) {
    if (choice.way !== "borrow" && choice.way !== "buy") continue;
    for (const gear of things) {
      const item = await loadRecord(reader, gear, choice.item);
      if (!item) continue;
      const { lend, buy } = gearSource(gear, item.values);
      if (choice.way === "borrow" && lend) {
        from.set(lend.lender.object.name, lend.lender);
        if (choice.now && holds) borrows.push({ ...lend, price: choice.price });
      }
      if (choice.way === "buy" && buy) {
        sold.set(`${buy.object.name} ${buy.id}`, buy);
        if (choice.now && holds) buys.push(buy);
      }
    }
  }
  const source = sourceOf(object, id);
  const moved =
    object.allowance?.kind === "spender" ? object.allowance.movedFrom?.field : undefined;
  // A move is one booking made and one left: what the old one kept is let go first, so the last
  // pair can go with them.
  const oldId = before === null && moved ? text(after[moved]) : null;
  const time = holds ? await timeOf(ctx, object, after) : null;
  const { createRecord } = await import("../operations/record.ts");
  for (const lender of from.values()) {
    const { lends, occupies, object: loans } = lender;
    if (oldId) {
      for (const loan of await keptWith(ctx, lender, [sourceOf(object, oldId)])) {
        if (loan.state === lends.states.booked) await release(ctx, lender, loan);
      }
    }
    const kept = before ? await keptWith(ctx, lender, [source]) : [];
    const wanted = borrows.filter((b) => b.lender.object.name === loans.name);
    const staying: Kept[] = [];
    for (const loan of kept) {
      const i = wanted.findIndex((w) => w.hire === loan.hire);
      if (i >= 0) {
        wanted.splice(i, 1);
        if (loan.state === lends.states.booked) staying.push(loan);
      } else if (loan.state === lends.states.booked) await release(ctx, lender, loan);
    }
    const lost = time ? await moveLoans(ctx, lender, staying, time) : 0;
    if (lost) await tellLost(ctx, lender, object, id, after, lost);
    for (const want of wanted) {
      if (!time) break;
      const hire = await loadHire(ctx, lender, want.hire);
      if (!hire) continue;
      const ends = dueBack(lender, hire.values, time.starts, time.zone, time.until);
      const [unit] = await freeUnits(ctx, lender, {
        hire: want.hire,
        from: time.starts,
        to: ends,
        location: time.location,
      });
      // Offered a moment ago (bring/gear.ts): none now means somebody took the last meanwhile.
      if (!unit) {
        throw new ConflictError(
          `Somebody just took the last ${hire.title}. Choose another way to have it.`,
          { rule: "gear", changed: true },
        );
      }
      noteGiven(ctx, unit.id, time.starts, ends);
      await createRecord(
        ctx,
        loans,
        {
          ...(loans.titleField ? { [loans.titleField]: unit.title } : {}),
          [lends.of]: want.hire,
          [occupies.thing]: unit.id,
          [lends.person]: after[spec.person],
          [occupies.starts]: time.starts,
          [occupies.ends]: ends,
          [lends.each]: "once",
          [lends.price]: want.price,
          [lends.source]: source,
          [lends.given]: true,
          [lends.pooled]: unit.pooled ? true : null,
          ...(loans.states ? { [loans.states.field]: lends.states.booked } : {}),
        },
        // Its person may be made in this same batch; the unit was read a moment ago.
        { by: "host", checkReferences: false },
      );
    }
  }
  for (const thing of sold.values()) {
    await takeOff(ctx, source, thing, buys.filter((b) => b.id === thing.id).length, time?.location);
    if (oldId) await takeOff(ctx, sourceOf(object, oldId), thing, 0, null);
  }
}

/**
 * Makes what a booking has taken off the shelf `wanted` in all: the ledger says what it took
 * already, so asking twice takes one. Nothing for a thing nobody counts.
 */
async function takeOff(
  ctx: HandlerContext,
  source: string,
  thing: { object: ObjectDefinition; id: string },
  wanted: number,
  location: string | null | undefined,
): Promise<void> {
  const rows = await ctx.db
    .selectFrom("core_stock_movement")
    .select(["object_type", "record_id", "place", "quantity"])
    .where("source_type", "=", "booking_gear")
    .where("source_id", "=", `${source}:${thing.id}`)
    .orderBy("id", "desc")
    .execute();
  const taken = -rows.reduce((n, r) => n + Number(r.quantity), 0);
  const change = taken - wanted;
  if (!change) return;
  const last = rows[0];
  const at =
    change > 0 && last
      ? { object: last.object_type, record: last.record_id, place: last.place }
      : await stockHeldAt(ctx.db, thing.object.name, thing.id, location ?? null);
  if (!at) return;
  ctx.write(
    ...movementStatements(
      {
        object: at.object,
        record: at.record,
        quantity: change,
        kind: change > 0 ? "returned" : "used",
        source: { type: "booking_gear", id: `${source}:${thing.id}` },
        by: null,
        note: change > 0 ? "Not wanted with a booking any more" : "Bought with a booking",
        place: at.place ?? STOCK_PLACE,
      },
      ctx.now,
    ).statements,
  );
  watchLow(ctx, at.object, [at.record]);
}

/** Whether a thing sold is there to buy: true for one nobody counts. */
export async function onShelf(
  ctx: HandlerContext,
  thing: { object: ObjectDefinition; id: string },
) {
  return (await readStockNumbers(ctx.db, thing.object.name, thing.id)).available > 0;
}

type Time = NonNullable<Awaited<ReturnType<typeof timeOf>>>;

/** Tells the staff that something moved and what was kept for it is not free then. */
async function tellLost(
  ctx: HandlerContext,
  lender: Lender,
  object: ObjectDefinition,
  id: string,
  after: Values,
  lost: number,
): Promise<void> {
  const title = text(after[object.titleField ?? ""]) ?? object.label;
  await queueNotice(ctx, {
    to: await toldOf(ctx.db, lender.object, lender.lends.notify),
    title: `${lost} borrowed ${lost === 1 ? "thing is" : "things are"} not free at the new time`,
    body: `${title} moved, and somebody else has ${lost === 1 ? "it" : "them"} then. Ask whoever borrowed to bring their own.`,
    link: { kind: "record", object: object.name, id },
  });
}

/**
 * Moves loans kept aside to their bookings' new time, all in this one batch, and says how many are
 * not free then and were let go. Each keeps its own one where that is free; only then do the others
 * take what is left, so nobody is given one that somebody else is keeping.
 */
async function moveLoans(
  ctx: HandlerContext,
  lender: Lender,
  loans: readonly Kept[],
  time: Time,
): Promise<number> {
  const { object, lends, occupies, hire: hires } = lender;
  const { updateRecord } = await import("../operations/record.ts");
  const same = (a: unknown, b: string) => typeof a === "string" && Date.parse(a) === Date.parse(b);
  let lost = 0;
  for (const hireId of new Set(loans.map((l) => l.hire))) {
    const hire = await loadRecord(orgReader(ctx.db), hires, hireId);
    if (!hire) continue;
    const ends = dueBack(lender, hire.values, time.starts, time.zone, time.until);
    const moving = loans.filter(
      (l) => l.hire === hireId && !(same(l.starts, time.starts) && same(l.ends, ends)),
    );
    if (!moving.length) continue;
    for (const loan of moving) noteLeft(ctx, loan.id);
    const free = await freeUnits(ctx, lender, {
      hire: hireId,
      from: time.starts,
      to: ends,
      location: time.location,
    });
    const taking = new Map<string, FreeUnit>();
    const take = (loan: Kept, unit: FreeUnit | undefined) => {
      if (!unit) return;
      unit.left -= 1;
      taking.set(loan.id, unit);
    };
    for (const loan of moving) {
      take(
        loan,
        free.find((u) => u.id === loan.unit && u.left > 0),
      );
    }
    for (const loan of moving) {
      if (!taking.has(loan.id)) {
        take(
          loan,
          free.find((u) => u.left > 0),
        );
      }
    }
    // Let go first, then those that keep their own: nothing is claimed before it is free.
    for (const loan of moving) {
      if (taking.has(loan.id)) continue;
      await release(ctx, lender, loan);
      lost += 1;
    }
    const keeps = (loan: Kept) => Number(taking.get(loan.id)?.id !== loan.unit);
    for (const loan of [...moving].sort((a, b) => keeps(a) - keeps(b))) {
      const unit = taking.get(loan.id);
      if (!unit) continue;
      noteGiven(ctx, unit.id, time.starts, ends);
      await updateRecord(
        ctx,
        object,
        loan.id,
        {
          [occupies.thing]: unit.id,
          [occupies.starts]: time.starts,
          [occupies.ends]: ends,
          ...(object.titleField ? { [object.titleField]: unit.title } : {}),
          [lends.pooled]: unit.pooled ? true : null,
        },
        { by: "host" },
      );
    }
  }
  return lost;
}

/**
 * A record others are booked on moved (a class is at another time): what was kept for each booking
 * goes with it. One not free at the new time is let go, and the staff are told which.
 */
export async function moveKept(
  outer: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Values,
  after: Values,
): Promise<void> {
  for (const bookings of listObjects()) {
    const spec = bookings.bringOf;
    const [relation, field] = (spec?.at ?? "").split(".");
    const [, until] = (spec?.until ?? "").split(".");
    if (!spec || !field) continue;
    const link = bookings.fields.find((f) => f.name === relation);
    if (link?.options?.to !== object.name) continue;
    if (![field, until].some((f) => f && (before[f] ?? null) !== (after[f] ?? null))) continue;
    const things = gearOf(bookings);
    const from = new Map<string, Lender>();
    for (const gear of things) {
      const lender = lenderFor(relationOn(gear, gear.gear?.lend)?.options?.to);
      if (lender) from.set(lender.object.name, lender);
    }
    const [linkColumn, stateColumn] = [
      columnOn(bookings, relation),
      columnOn(bookings, bookings.states?.field),
    ];
    if (!from.size || !linkColumn || !stateColumn) continue;
    const ctx = hostView(outer);
    const starts = text(after[field]);
    if (!starts) continue;
    const { rows } = await sql<{ id: string }>`
      SELECT b.id FROM ${sql.table(bookings.source)} b
      WHERE b.${sql.id(linkColumn)} = ${id} AND b.${sql.id(stateColumn)} IN (${sql.join([...spec.enter])})
      ORDER BY b.created_at, b.id`.execute(ctx.db);
    if (!rows.length) continue;
    const first = rows[0] as { id: string };
    const booking = await loadRecord(orgReader(ctx.db), bookings, first.id);
    const time = booking ? await timeOf(ctx, bookings, booking.values) : null;
    if (!time) continue;
    const at: Time = {
      ...time,
      starts: new Date(starts).toISOString(),
      until: until ? text(after[until]) : null,
    };
    const sources = rows.map((r) => sourceOf(bookings, r.id));
    for (const lender of from.values()) {
      const kept = (await keptWith(ctx, lender, sources)).filter(
        (loan) => loan.state === lender.lends.states.booked,
      );
      const lost = await moveLoans(ctx, lender, kept, at);
      if (lost) await tellLost(ctx, lender, object, id, after, lost);
    }
  }
}
