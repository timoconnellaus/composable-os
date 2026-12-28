// Who each place on an order is for (stage 183, ADR 2433). An object that says `sellable.people` is
// booked by name: the buyer, their children, and other people they bring. The host writes a row for
// each place in the order's batch, counts the limits over them, asks the rules about each person it
// knows, and gives each place to whoever it is for once the order is paid.
//
// - The buyer names themselves (`{}`), a child linked to them (`personId`), or a guest (`name`, and an
//   address when they have one). Left out, the first is the buyer and the rest are guests with no
//   name, as an order with a quantity was before.
// - A guest is nobody the host knows until it is paid: their address is never looked up for the
//   buyer, who learns nothing about whose it is. Once paid they are a Person, found by the address or
//   made, so that they can sign for themselves.
// - The most one person, one family and one group may take is counted here for the words, and again by
//   the database as the row is written (migration 2630), so two orders at once cannot pass it.
import type { CoreDatabase, CoreOrderPersonTable } from "@composable-os/db";
import type { Kysely, Selectable } from "kysely";
import { asPersonCreator, personForAddress, usableAddress } from "../customers/address-person.ts";
import { NotFoundError, ValidationError } from "../errors.ts";
import { wouldHold } from "../family/held-by.ts";
import { hasWebAddress } from "../family/names.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { type MoveHook, onRecordMove } from "../records/move-hooks.ts";
import { pathReader, UNREADABLE } from "../records/windows.ts";
import { linkGuardStatement } from "../visibility/guardians.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { viewRow } from "./sellable.ts";

export type OrderPersonRow = Selectable<CoreOrderPersonTable>;

/** As a caller names one: `{}` is the buyer. */
export interface NamedPerson {
  personId?: string | undefined;
  name?: string | undefined;
  email?: string | undefined;
}

/** One place on a line, and who it is for. */
export interface LinePerson {
  kind: "self" | "child" | "guest";
  /** Null for a visitor, and for a guest. */
  personId: string | null;
  name: string | null;
  email: string | null;
}

/** What a person on the staff is shown, and may let someone past. */
export const PEOPLE_RULE = "people_limit";

const GUEST_NAME_MAX = 80;
/**
 * The most guests somebody who is not signed in may give an address for, whatever the event allows.
 * Each is sent an email, a free order costs nothing, and nobody has shown that their own address is
 * theirs.
 */
export const VISITOR_ADDRESSES = 5;
const NOBODY_NAMED: LinePerson = { kind: "guest", personId: null, name: null, email: null };

interface Buyer {
  /** The order's Person; null for a visitor, whoever their address matches. */
  personId: string | null;
  /** Who a line with nobody named is for: the child it is bought for, else the buyer. */
  holderId: string | null;
  email: string | null;
}

/**
 * Who a line's places are for, checked: each person named once, a child the buyer's own, a guest with
 * a name that can go in an email. Null when the line's object is not booked by name.
 */
export async function peopleOf(
  ctx: HandlerContext,
  line: {
    object: string;
    quantity: number;
    people?: readonly NamedPerson[] | undefined;
  },
  index: number,
  buyer: Buyer,
): Promise<LinePerson[] | null> {
  const refuse = (message: string, details: Record<string, unknown> = {}): never => {
    throw new ValidationError(message, { field: "people", line: index, ...details });
  };
  if (!getObject(line.object)?.sellable?.people) {
    if (line.people) refuse("This is not booked by name");
    return null;
  }
  const first: LinePerson = {
    kind: buyer.holderId !== buyer.personId ? "child" : "self",
    personId: buyer.holderId,
    name: null,
    email: null,
  };
  if (!line.people) {
    return Array.from({ length: line.quantity }, (_, unit) => (unit ? NOBODY_NAMED : first));
  }
  const seen = new Set<string>();
  const once = (key: string, words: string) => {
    if (seen.has(key)) refuse(words, { rule: "people_twice" });
    seen.add(key);
  };
  const out: LinePerson[] = [];
  for (const person of line.people) {
    if (person.name === undefined) {
      if (person.email !== undefined) refuse("Give the guest's name too");
      const personId =
        person.personId === undefined
          ? buyer.personId
          : await wouldHold(ctx, buyer.personId, person.personId, "personId");
      once(personId ?? "self", "Somebody is on it twice");
      out.push({
        kind: personId === buyer.personId ? "self" : "child",
        personId,
        name: null,
        email: null,
      });
      continue;
    }
    if (person.personId !== undefined) refuse("Name a guest, or a person here: not both");
    const name = person.name.trim();
    if (!name || name.length > GUEST_NAME_MAX) refuse("Give each guest's name");
    if (hasWebAddress(name)) {
      refuse("A guest's name can't have a web address in it.", { rule: "name_web_address" });
    }
    const email = person.email ? await usableAddress(ctx, person.email) : null;
    if (email) {
      once(
        email,
        "Two guests have the same address. Give each their own, or leave it out and send them the link",
      );
      if (email === buyer.email) {
        refuse("That is your own address. Leave it out, and send your guest the link", {
          rule: "people_own_address",
        });
      }
    }
    out.push({ kind: "guest", personId: null, name, email });
  }
  if (!out.length) refuse("Say who is coming");
  return out;
}

/**
 * The lines, each knowing who its places are for. The buyer has one place at one thing: with two
 * kinds of ticket to an event and nobody named, the first is theirs and the rest are for others.
 */
export async function withPeople<
  L extends {
    object: string;
    id: string;
    quantity: number;
    people?: readonly NamedPerson[] | undefined;
  },
>(
  ctx: HandlerContext,
  lines: readonly L[],
  buyer: Buyer,
): Promise<(Omit<L, "people"> & { who?: LinePerson[] })[]> {
  const out: (Omit<L, "people"> & { who?: LinePerson[] })[] = [];
  const placed = new Set<string>();
  for (const [index, line] of lines.entries()) {
    const { people: _people, ...rest } = line;
    const who = await peopleOf(ctx, line, index, buyer);
    const object = getObject(line.object);
    if (who && object && lines.length > 1) {
      const { of } = await limitsOf(ctx.db, object, line.id);
      const at = `${of.object}\u0000${of.id}`;
      if (!line.people && placed.has(at)) who[0] = { ...NOBODY_NAMED };
      if (who.some((one) => one.kind !== "guest")) placed.add(at);
    }
    out.push(who ? { ...rest, who, quantity: who.length } : rest);
  }
  return out;
}

/**
 * Who is asked what an order's things need, and about which of them: each person the host knows,
 * then anybody it does not. A line that is not booked by name is `participant`'s.
 */
export function askedOf(
  lines: readonly { object: string; recordId: string; people?: readonly LinePerson[] }[],
  participant: string | null,
): { personId: string | null; known: boolean; items: { object: string; id: string }[] }[] {
  const by = new Map<
    string,
    { personId: string | null; known: boolean; items: { object: string; id: string }[] }
  >();
  const ask = (personId: string | null, known: boolean, item: { object: string; id: string }) => {
    const key = known ? `known:${personId ?? ""}` : "guest";
    const entry = by.get(key) ?? { personId, known, items: [] };
    if (!entry.items.some((had) => had.object === item.object && had.id === item.id)) {
      entry.items.push(item);
    }
    by.set(key, entry);
  };
  for (const line of lines) {
    const item = { object: line.object, id: line.recordId };
    if (!line.people) ask(participant, true, item);
    for (const person of line.people ?? []) ask(person.personId, person.kind !== "guest", item);
  }
  return [...by.values()].sort((a, b) => Number(b.known) - Number(a.known));
}

/** The limits a record puts on who books it, and what they count over. */
async function limitsOf(db: Kysely<CoreDatabase>, object: ObjectDefinition, recordId: string) {
  const spec = object.sellable?.people ?? {};
  const org = orgReader(db);
  const row = await viewRow(db, visibleSource(org, object), recordId);
  const values: Record<string, unknown> = {};
  for (const field of object.fields) {
    const column = viewColumnOf(field);
    if (column && row) values[field.name] = row[column] ?? null;
  }
  const reader = pathReader(org, object, values);
  const most = async (path: string | undefined) => {
    const value = path ? await reader.read(path) : null;
    if (value === UNREADABLE || value === null || value === "") return null;
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
  };
  const to = spec.of ? object.fields.find((f) => f.name === spec.of)?.options?.to : undefined;
  const id = spec.of ? values[spec.of] : null;
  return {
    of:
      to && typeof id === "string" && id
        ? { object: to, id }
        : { object: object.name, id: recordId },
    each: await most(spec.each),
    family: await most(spec.family),
    others: await most(spec.others),
  };
}

/** What a named place's limits count over: a ticket type's event. */
export const bookedAt = async (
  db: Kysely<CoreDatabase>,
  object: ObjectDefinition,
  recordId: string,
) => (await limitsOf(db, object, recordId)).of;

export const bookedBy = (buyer: { personId: string | null; email: string | null }) =>
  buyer.personId ?? `email:${buyer.email ?? ""}`;

interface NamedLine {
  id: string;
  object: string;
  recordId: string;
  people?: readonly LinePerson[];
}

/**
 * The rows for an order's named lines, and the refusal of one past a limit. Queued after the order,
 * whose id they name. `past`: a person on the staff let them past the limits.
 */
export async function bookPeople(
  ctx: HandlerContext,
  orderId: string,
  lines: readonly NamedLine[],
  buyer: { personId: string | null; email: string | null },
  past: boolean,
): Promise<void> {
  const by = bookedBy(buyer);
  const { principal } = ctx;
  if (principal.kind === "customer") {
    // A child unlinked a moment before cannot be booked (ADR 0540).
    const children = new Set(
      lines.flatMap(
        (l) => l.people?.flatMap((p) => (p.kind === "child" ? (p.personId ?? []) : [])) ?? [],
      ),
    );
    for (const child of children) ctx.write(linkGuardStatement(principal.personId, child));
  }
  let addresses = lines.reduce(
    (sum, line) => sum + (line.people?.filter((person) => person.email).length ?? 0),
    0,
  );
  /** On this order so far, by what the limits count over. */
  const asked = new Map<string, { guests: number; all: number; each: Map<string, number> }>();
  for (const line of lines) {
    const object = getObject(line.object);
    if (!line.people?.length || !object) continue;
    const limits = await limitsOf(ctx.db, object, line.recordId);
    const key = `${limits.of.object}\u0000${limits.of.id}`;
    let count = asked.get(key);
    if (!count) {
      const booked = await ctx.db
        .selectFrom("core_order_person")
        .select(["kind", "person_id", "booked_by", "email"])
        .where("of_object", "=", limits.of.object)
        .where("of_id", "=", limits.of.id)
        .where("state", "!=", "gone")
        .where((eb) =>
          eb.or([
            eb("booked_by", "=", by),
            eb(
              "person_id",
              "in",
              lines.flatMap((l) => l.people?.flatMap((p) => p.personId ?? []) ?? []).concat(""),
            ),
          ]),
        )
        .execute();
      count = { guests: 0, all: 0, each: new Map() };
      for (const row of booked) {
        if (row.booked_by === by) {
          count.all += 1;
          if (row.kind === "guest") count.guests += 1;
          if (row.email) addresses += 1;
        }
        if (row.kind !== "guest") {
          const who = row.person_id ?? row.booked_by;
          count.each.set(who, (count.each.get(who) ?? 0) + 1);
        }
      }
      asked.set(key, count);
      if (principal.kind === "public" && addresses > VISITOR_ADDRESSES) {
        throw new ValidationError(
          `You can give an email address for up to ${VISITOR_ADDRESSES} guests. Sign in to give ` +
            "more, or leave the others out",
          { rule: "people_addresses", max: VISITOR_ADDRESSES },
        );
      }
    }
    for (const [unit, person] of line.people.entries()) {
      const who = person.personId ?? by;
      count.all += 1;
      if (person.kind === "guest") count.guests += 1;
      else count.each.set(who, (count.each.get(who) ?? 0) + 1);
      if (!past) {
        if (person.kind !== "guest" && limits.each !== null) {
          if ((count.each.get(who) ?? 0) > limits.each) {
            throw await tooManyEach(ctx, person, limits.each);
          }
        }
        if (person.kind === "guest" && limits.others !== null && count.guests > limits.others) {
          throw tooMany("people_others", limits.others);
        }
        if (limits.family !== null && count.all > limits.family) {
          throw tooMany("people_family", limits.family);
        }
      }
      ctx.write(
        ctx.db.insertInto("core_order_person").values({
          id: newId("orderPerson"),
          order_id: orderId,
          line_id: line.id,
          unit,
          kind: person.kind,
          person_id: person.personId,
          name: person.name,
          email: person.email,
          booked_by: by,
          of_object: limits.of.object,
          of_id: limits.of.id,
          most_each: past ? null : limits.each,
          most_family: past ? null : limits.family,
          most_others: past ? null : limits.others,
          state: "held",
          created_at: ctx.now,
          updated_at: ctx.now,
        }),
      );
    }
  }
}

async function tooManyEach(ctx: HandlerContext, person: LinePerson, max: number) {
  const row = person.personId
    ? await ctx.db
        .selectFrom("core_person")
        .select(["given_name", "display_name"])
        .where("id", "=", person.personId)
        .executeTakeFirst()
    : undefined;
  const name = person.kind === "child" ? row?.given_name?.trim() || row?.display_name : null;
  const has = name ? `${name} has` : "You have";
  return new ValidationError(
    max === 0
      ? "Nobody can book this for themselves"
      : max === 1
        ? `${has} a place already`
        : `${has} ${max} places already, the most for one person`,
    { rule: PEOPLE_RULE, limit: "people_each", max, personId: person.personId },
  );
}

const tooMany = (limit: "people_family" | "people_others", max: number) =>
  new ValidationError(
    limit === "people_others"
      ? max === 0
        ? "You can't bring guests to this"
        : `You can bring up to ${max} ${max === 1 ? "guest" : "guests"}. For more, message us`
      : `For more than ${max}, message us`,
    { rule: PEOPLE_RULE, limit, max },
  );

// --- What follows the order ----------------------------------------------------------------------

/** The rows of an order's line, in the order of its units. */
export const peopleOnLine = (db: Kysely<CoreDatabase>, lineId: string) =>
  db
    .selectFrom("core_order_person")
    .selectAll()
    .where("line_id", "=", lineId)
    .orderBy("unit")
    .execute();

/**
 * The Person a paid place is for, made when they are a guest nobody here is. Never fails the
 * payment's batch: a guest who cannot be made a Person has none.
 */
export async function personOfPlace(
  ctx: HandlerContext,
  row: OrderPersonRow,
  /** Those found or made in this batch, by address. */
  made: Map<string, string | null>,
): Promise<string | null> {
  if (row.person_id || row.kind !== "guest" || !row.name) return row.person_id;
  try {
    if (row.email) {
      const before = made.get(row.email);
      if (before !== undefined) return before;
      const found = await personForAddress(ctx, row.email, {
        create: { displayName: row.name },
        several: {
          title: "A guest was booked in with an address several people have",
          body: (count, email) =>
            `${count} people have ${email}. The guest's ticket has no holder until you choose one.`,
          dedupeKey: `order.guest_several:${row.id}`,
        },
      });
      made.set(row.email, found.personId);
      return found.personId;
    }
    const { personCreate } = await import("../operations/person.ts");
    const input = personCreate.input.parse({ displayName: row.name });
    const person = (await personCreate.handler(input, await asPersonCreator(ctx, null))) as {
      id: string;
    };
    return person.id;
  } catch (error) {
    console.error("a guest was not made a person", error instanceof Error ? error.name : "error");
    return null;
  }
}

const orderPeople: MoveHook = async (ctx, move) => {
  const to = move.to.id;
  const state =
    to === "paid" || to === "part_paid"
      ? ("going" as const)
      : to === "cancelled" || to === "expired" || to === "refunded"
        ? ("gone" as const)
        : null;
  if (!state) return;
  const from = move.from?.id ?? null;
  // Paid in full after a deposit: those who pulled out since stay out.
  if (state === "going" && from !== "pending" && from !== "expired") return;
  ctx.write(
    ctx.db
      .updateTable("core_order_person")
      .set({ state, updated_at: ctx.now, token_hash: null, token_until: null })
      .where("order_id", "=", move.id)
      .where("state", "!=", state),
  );
};
onRecordMove("order", orderPeople);

/** One row the caller may see, or not found. */
export async function orderPerson(ctx: HandlerContext, id: string): Promise<OrderPersonRow> {
  const row = await ctx.db
    .selectFrom("core_order_person")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("booked person", id);
  return row;
}
