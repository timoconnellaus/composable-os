// What a paid line grants (stage 27, the sellable behaviour, ADR 0435): a hook on the order's
// moves, in the batch of the write that makes the move (ADR 0426). No extension code runs here:
// the grant is the sellable object's declaration, read from the field registry.
//
//   to `paid` or `part_paid` from `pending`   for each line whose object grants something, one
//   or `expired` (the first payment, or a     record of the granted object per unit, created by
//   late one staff honour)                    the host with its fields set from the line, the
//                                             item and the order, and a core_order_grant row
//                                             for each, with its code when the grant has one
//   to `refunded` or `cancelled`              what the order granted moves to the declared void
//                                             state, as the host
//
// `part_paid` → `paid` grants nothing more: the place was the buyer's from the first payment.
// A paid batch is the payment's own: if a grant fails, the payment is not applied and is tried
// again, so the declaration's checks (packages/sdk/src/sellable.ts) keep a grant from failing.

import { moveOrigins } from "@composable-os/sdk";
import { lastMoment } from "../allowance/starts.ts";
import { samePeople } from "../customers/accounts.ts";
import { NotFoundError, ValidationError } from "../errors.ts";
import { FIELD_TYPE_REGISTRY, formulaFromStorage } from "../fields/field-types.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { GrantDefinition, ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import type { HandlerContext } from "../operation.ts";
import { createRecord, updateRecord } from "../operations/record.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import { type MoveHook, onRecordMove } from "../records/move-hooks.ts";
import type { MarkSource } from "../routine-mail/marks.ts";
import { loadGeneralSettings } from "../settings.ts";
import { addLocalLength } from "../subscriptions/terms.ts";
import {
  addLocalDays,
  localDateStart,
  localDay,
  localParts,
  parseLocalDate,
  wallClockToIso,
} from "../time/local.ts";
import { type AnyRow, orgReader, visibleSource } from "../visibility/index.ts";
import { countGuestLink, mailGuestLink } from "./guest-links.ts";
import { hadOnce, onceEveryOf, releaseOver } from "./had-once.ts";
import { peopleOnLine, personOfPlace } from "./people.ts";
import { viewRow } from "./sellable.ts";
import { currencyDecimals } from "./settings.ts";
import { endedValues, grantUpfront, planGrantFor } from "./upfront.ts";

/** Crockford's base32: no I, L, O or U, so a code read aloud or typed is not misread. */
const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
/** 26 characters of 5 random bits: 130 bits, not guessable. */
export const GRANT_CODE_LENGTH = 26;

/** A new unguessable code for a granted record (a ticket's). */
export function newGrantCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(GRANT_CODE_LENGTH));
  // 256 is a multiple of 32, so the low five bits of a random byte are uniform.
  return Array.from(bytes, (b) => CODE_ALPHABET[b & 31]).join("");
}

interface LineRow {
  id: string;
  object_type: string;
  record_id: string;
  title: string;
  quantity: number;
  unit_price: number;
  /** The first day its buyer picked (ADR 2420). */
  first_day?: string | null;
}

/** A field's value as a record holds it, read from a row of the object's view. */
export function grantFieldValue(
  object: ObjectDefinition,
  row: AnyRow | undefined,
  name: string,
): unknown {
  const field = object.fields.find((f) => f.name === name);
  const column = field ? viewColumnOf(field) : null;
  if (!field || !column || !row) return null;
  const raw = row[column] ?? null;
  if (field.fieldType === "formula") return formulaFromStorage(field.options?.resultType, raw);
  const type = field.fieldType as keyof typeof FIELD_TYPE_REGISTRY | undefined;
  return type && FIELD_TYPE_REGISTRY[type] ? FIELD_TYPE_REGISTRY[type].fromStorage(raw) : raw;
}

/** An order's grant rows' record ids, by object. */
function idsByObject(rows: readonly { object_type: string; record_id: string }[]) {
  const out = new Map<string, string[]>();
  for (const row of rows) {
    const ids = out.get(row.object_type);
    if (ids) ids.push(row.record_id);
    else out.set(row.object_type, [row.record_id]);
  }
  return out;
}

/** The bought record's row, read org-wide as the host (its price was read the same way). */
export async function readGrantItem(
  ctx: HandlerContext,
  item: ObjectDefinition,
  id: string,
): Promise<AnyRow | undefined> {
  return viewRow(ctx.db, visibleSource(orgReader(ctx.db), item), id);
}

/**
 * The `from` and `until` values of what is granted now (ADR 0511): `from` is now; `until` is now
 * plus the item's days, as local days in the organisation's zone (a datetime: the same time of
 * day; a date: the day before, since a date includes its whole day). No days: no `until`.
 */
export async function validFrom(
  ctx: HandlerContext,
  granted: ObjectDefinition,
  valid: NonNullable<GrantDefinition["valid"]>,
  itemValue: (field: string) => unknown,
  /** The first day its buyer, or staff giving it by hand, picked (`YYYY-MM-DD`). */
  firstDay: string | null = null,
): Promise<Record<string, unknown>> {
  const zone = (await loadGeneralSettings(ctx.db)).timezone || "UTC";
  const typeOf = (field: string) => granted.fields.find((f) => f.name === field)?.fieldType;
  const local = localParts(ctx.now, zone);
  const out: Record<string, unknown> = {};
  if (valid.from) out[valid.from] = typeOf(valid.from) === "date" ? local.date : ctx.now;
  const whole = (source: string | undefined) => {
    const raw = source ? itemValue(source.slice("item.".length)) : null;
    return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : null;
  };
  const days = whole(valid.days);
  const starts = valid.starts ? itemValue(valid.starts.slice("item.".length)) : null;
  if (firstDay || (typeof starts === "string" && starts)) {
    return wholeDays({ firstDay, starts, days, startWithin: whole(valid.startWithin) });
  }
  if (valid.until && days) {
    if (typeOf(valid.until) === "date") {
      const d = addLocalDays(local, days - 1);
      out[valid.until] =
        `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
    } else {
      out[valid.until] = wallClockToIso(
        {
          ...addLocalDays(local, days),
          hour: local.hour,
          minute: local.minute,
          second: local.second,
        },
        zone,
      );
    }
  }
  return out;

  /** Counted in whole days, ending at midnight (stage 182, ADR 2420). */
  function wholeDays(of: {
    firstDay: string | null;
    starts: unknown;
    days: number | null;
    startWithin: number | null;
  }): Record<string, unknown> {
    const date = (field: string) => typeOf(field) === "date";
    // Not started: `until` is the last moment it can be. With no days there is nothing to count.
    if (!of.firstDay && of.days && of.starts !== "bought") {
      const last = of.startWithin
        ? localDay(addLocalMonths(ctx.now, of.startWithin, zone), zone)
        : null;
      return {
        ...(valid.from ? { [valid.from]: null } : {}),
        ...(valid.until
          ? { [valid.until]: last ? (date(valid.until) ? last.date : lastMoment(last.to)) : null }
          : {}),
      };
    }
    // A day picked before it was paid for that has gone by since: from today.
    const first = of.firstDay && of.firstDay > local.date ? of.firstDay : local.date;
    const start = localDateStart(parseLocalDate(first) ?? local, zone);
    const end = of.days ? localDay(start, zone, of.days - 1) : null;
    return {
      ...(valid.from
        ? { [valid.from]: date(valid.from) ? first : new Date(start).toISOString() }
        : {}),
      ...(valid.until && end
        ? { [valid.until]: date(valid.until) ? end.date : lastMoment(end.to) }
        : {}),
    };
  }
}

/** The same local time `months` later, or the last day of a shorter month. */
function addLocalMonths(at: string, months: number, zone: string): string {
  return addLocalLength(at, { unit: "months", count: months }, null, zone);
}

/**
 * What a paid line would grant, given by hand by a person's tool (a pass, ADR 0513): the record
 * bought is named by the grant's `item` field; its dates are the host's (`grants.valid`, from now
 * for the item's days, whatever the tool sent); and when the item is sold once per Person (an
 * intro offer) the Person's one is used now, with who gave it, or the write is refused when they
 * have had theirs. Returns the values to create the record with.
 */
export async function handGrantValues(
  ctx: HandlerContext,
  granted: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const item = listObjects().find((o) => o.sellable?.grants?.object === granted.name);
  const grants = item?.sellable?.grants;
  if (!item || !grants) return values;
  const sourceField = (source: string) =>
    Object.entries(grants.set).find(([, s]) => s === source)?.[0];
  const itemField = sourceField("item");
  const itemId = itemField ? values[itemField] : undefined;
  if (typeof itemId !== "string" || !itemId) {
    throw new ValidationError(`${granted.label} given by hand names its ${item.label}`, {
      field: itemField ?? null,
    });
  }
  const itemRow = await readGrantItem(ctx, item, itemId);
  if (!itemRow) throw new NotFoundError(item.name, itemId);
  const out = { ...values };
  if (grants.valid) {
    // Staff may say its first day (a pass that follows another): what they send is a moment on it.
    const asked = grants.valid.from ? values[grants.valid.from] : undefined;
    const { timezone } = await loadGeneralSettings(ctx.db);
    const firstDay =
      typeof asked === "string" && asked ? localParts(asked, timezone || "UTC").date : null;
    const valid = await validFrom(
      ctx,
      granted,
      grants.valid,
      (field) => grantFieldValue(item, itemRow, field),
      firstDay,
    );
    for (const key of [grants.valid.from, grants.valid.until]) {
      if (key) out[key] = valid[key] ?? null;
    }
  }
  const once = item.sellable?.onePerPerson;
  if (once && grantFieldValue(item, itemRow, once) === true) {
    const personField = sourceField("order.person");
    const personId = personField ? out[personField] : undefined;
    if (typeof personId !== "string" || !personId) {
      throw new ValidationError("This is one per person: name the person it is given to", {
        rule: "once_per_person",
        reason: "no_person",
      });
    }
    const every = onceEveryOf(item, (field) => grantFieldValue(item, itemRow, field));
    const { had, over } = await hadOnce(ctx, [personId], item.name, every);
    if (had) {
      throw new ValidationError(
        had.state === "used"
          ? had.again
            ? `This is once every ${every} months, and this person can have the next from ${had.again}`
            : "This is one per person, and this person has had theirs"
          : "This is one per person, and an order for this person's is waiting to be paid",
        { rule: "once_per_person", reason: had.state },
      );
    }
    releaseOver(ctx, over);
    // Refused by the unique index if another write took it a moment before. Checked for this
    // Person only, not for those sharing a folded address (ADR 0692): giving one by hand is a
    // person's deliberate act (a family sharing one mailbox), and it still counts for the others.
    ctx.write(
      ctx.db.insertInto("core_sellable_once").values({
        id: newId("sellableOnce"),
        person_id: personId,
        object_type: item.name,
        record_id: itemId,
        order_id: null,
        state: "used",
        source: "by_hand",
        // The person who called the tool, or the staff caller when platform code gives it.
        given_by:
          ctx.extension?.tool?.startedBy ??
          (ctx.principal.kind === "staff" ? ctx.principal.userId : null),
        created_at: ctx.now,
        updated_at: ctx.now,
      }),
    );
  }
  return out;
}

/**
 * Makes what `line` gives, one record a unit, as the host: for a paid line, and for something given
 * free with an offer (stage 170), which has no line and may have no order.
 */
async function makeGranted(
  ctx: HandlerContext,
  item: ObjectDefinition,
  grants: GrantDefinition,
  granted: ObjectDefinition,
  line: Omit<LineRow, "id"> & { id: string | null },
  order: {
    id: string | null;
    personId: unknown;
    email: unknown;
    currency: string;
    free?: boolean | undefined;
  },
  /** Who holds each unit, where the line says who each is for (ADR 2433). Null: nobody. */
  holders: readonly (string | null | undefined)[] = [],
): Promise<{ id: string; code: string | null }[]> {
  const sources = Object.values(grants.set);
  const itemRow =
    sources.some((s) => s.startsWith("item.")) || grants.valid?.days
      ? await readGrantItem(ctx, item, line.record_id)
      : undefined;
  // When it is valid (ADR 0511): from now, for the item's days, in the organisation's zone.
  const valid = grants.valid
    ? await validFrom(
        ctx,
        granted,
        grants.valid,
        (field) => grantFieldValue(item, itemRow, field),
        line.first_day ?? null,
      )
    : {};
  const from = (source: string, unit: number): unknown => {
    if (source === "item") return line.record_id;
    if (source.startsWith("item.")) return grantFieldValue(item, itemRow, source.slice(5));
    if (source === "order") return order.id;
    if (source === "order.person") {
      return holders[unit] === undefined ? order.personId : holders[unit];
    }
    if (source === "order.email") return order.email;
    if (source === "line") return line.id;
    if (source === "free") return order.free === true;
    if (source === "line.title") return line.title;
    if (source === "line.unitPrice")
      return line.unit_price / 10 ** currencyDecimals(order.currency);
    return null;
  };
  const made: { id: string; code: string | null }[] = [];
  for (let unit = 0; unit < line.quantity; unit += 1) {
    let code: string | null = null;
    const values: Record<string, unknown> = { ...valid };
    for (const [target, source] of Object.entries(grants.set)) {
      if (source === "code") {
        code = newGrantCode();
        values[target] = code;
      } else {
        values[target] = from(source, unit);
      }
    }
    // Who stands behind the granted record's values (ADR 0590): what it copies from the item
    // carries the item's marks; the code is the host's own unguessable value, not anyone's words.
    const copied: Record<string, MarkSource[]> = {};
    const generated: string[] = [];
    for (const [target, source] of Object.entries(grants.set)) {
      if (source === "code") generated.push(target);
      else if (source.startsWith("item.")) {
        const field = source.slice(5);
        copied[target] = [
          { object: line.object_type, id: line.record_id, field, value: values[target] },
        ];
      } else if (source === "line.title" && item.titleField) {
        copied[target] = [
          {
            object: line.object_type,
            id: line.record_id,
            field: item.titleField,
            value: line.title,
          },
        ];
      }
    }
    // As the host: it may set the read-only code, and the values are the host's own, so
    // their references were checked when the item and the order were written.
    const id = await createRecord(ctx, granted, values, {
      by: "host",
      checkReferences: false,
      copied,
      generated,
    });
    made.push({ id, code });
  }
  return made;
}

/**
 * Gives one of `item` free (an offer's gift: a pass, a one to one), as buying it would have, and
 * returns the record's id. Null when the item gives nothing the host can make: staff hand it over.
 */
export async function grantItem(
  ctx: HandlerContext,
  gift: { object: string; id: string; title: string; firstDay?: string | undefined },
  to: {
    personId: string | null;
    email: string | null;
    orderId?: string | null | undefined;
    /** Taken free, or given with a plan: said on it where its grant asks (`free`). */
    free?: boolean;
  },
): Promise<string | null> {
  const item = getObject(gift.object);
  const grants = item?.sellable?.grants;
  const granted = grants ? getObject(grants.object) : undefined;
  if (!item || !grants || !granted?.states || item.sellable?.delivery) return null;
  if (!(await readGrantItem(ctx, item, gift.id))) return null;
  const [made] = await makeGranted(
    ctx,
    item,
    grants,
    granted,
    {
      id: null,
      object_type: item.name,
      record_id: gift.id,
      title: gift.title,
      quantity: 1,
      unit_price: 0,
      ...(gift.firstDay ? { first_day: gift.firstDay } : {}),
    },
    { id: to.orderId ?? null, personId: to.personId, email: to.email, currency: "", free: to.free },
  );
  return made?.id ?? null;
}

/**
 * When each of `ids` was last given to any of `people`, however they came by it: paid for, by hand
 * or with a plan. What came with a plan is in no row of `core_sellable_once`, so what is each once
 * a person asks here too (`giveAlso`, and `free.ts`).
 */
export async function givenBefore(
  db: HandlerContext["db"],
  item: ObjectDefinition,
  ids: readonly string[],
  people: ReturnType<typeof samePeople> | string[],
): Promise<Map<string, string>> {
  const grants = item.sellable?.grants;
  const granted = grants ? getObject(grants.object) : undefined;
  const column = (source: string) => {
    const name = Object.entries(grants?.set ?? {}).find(([, s]) => s === source)?.[0];
    const found = granted?.fields.find((f) => f.name === name);
    return found ? viewColumnOf(found) : null;
  };
  const [person, of] = [column("order.person"), column("item")];
  if (!granted || !person || !of || !ids.length) return new Map();
  // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view, not a key of the typed schema.
  const rows = (await (db as any)
    .selectFrom(visibleSource(orgReader(db), granted))
    .select([of, "created_at"])
    .where(person, "in", people)
    .where(of, "in", [...ids])
    .orderBy("created_at", "asc")
    .execute()) as AnyRow[];
  return new Map(rows.map((row) => [String(row[of]), String(row.created_at)]));
}

/**
 * Gives what comes free with a plan (`grants.also`, ADR 2474), in the batch that makes the plan's
 * own grant. Each once a person: one of the same thing they hold or held already is not given
 * again, so leaving and joining gives no second.
 */
export async function giveAlso(
  ctx: HandlerContext,
  plan: ObjectDefinition,
  planRow: AnyRow | undefined,
  personId: string | null,
): Promise<void> {
  const also = plan.sellable?.recurring?.grants?.also;
  const field = also ? plan.fields.find((f) => f.name === also) : undefined;
  const item = field?.options?.to ? getObject(field.options.to) : undefined;
  if (!also || !item?.sellable?.grants || !personId) return;
  const ids = grantFieldValue(plan, planRow, also);
  if (!Array.isArray(ids) || !ids.length) return;
  const had = await givenBefore(ctx.db, item, ids.map(String), samePeople(ctx.db, personId));
  for (const id of new Set(ids.map(String))) {
    if (had.has(id)) continue;
    const row = await readGrantItem(ctx, item, id);
    if (!row) continue;
    const title = item.titleField ? grantFieldValue(item, row, item.titleField) : null;
    await grantItem(
      ctx,
      { object: item.name, id, title: typeof title === "string" && title ? title : item.label },
      { personId, email: null, free: true },
    );
  }
}

async function grant(
  ctx: HandlerContext,
  orderId: string,
  order: Record<string, unknown>,
  from: string | null,
) {
  // Lines sold once per Person whose hold a person merge gave up (orders/merge.ts): the survivor
  // already had theirs, so the line grants nothing and staff are told to refund it.
  const onceRows = await ctx.db
    .selectFrom("core_sellable_once")
    .select(["object_type", "state"])
    .where("order_id", "=", orderId)
    .execute();
  const lostOnce = (object: string) =>
    from === "pending" &&
    onceRows.some((r) => r.object_type === object && r.state === "released") &&
    !onceRows.some((r) => r.object_type === object && r.state !== "released");
  const lines = (await ctx.db
    .selectFrom("core_order_line")
    .select(["id", "object_type", "record_id", "title", "quantity", "unit_price", "first_day"])
    .where("order_id", "=", orderId)
    .orderBy("position")
    .execute()) as LineRow[];
  const currency = typeof order.currency === "string" ? order.currency : "";
  // Plans paid once, upfront (ADR 2113): what a subscription to them gives, until a date.
  const payer = typeof order.personId === "string" ? order.personId : null;
  // Who holds what it grants: the child a parent bought it for (ADR 2231), else who bought it.
  const holder = typeof order.forPersonId === "string" ? order.forPersonId : payer;
  await grantUpfront(ctx, orderId, { payer, holder });
  /** Guests made a Person in this batch, by address: one on two lines is one person. */
  const guests = new Map<string, string | null>();
  for (const line of lines) {
    const item = getObject(line.object_type);
    const grants = item?.sellable?.grants;
    if (!item || !grants) continue;
    if (lostOnce(item.name)) {
      await tellStaffOnce(ctx, orderId, line.title);
      continue;
    }
    const granted = getObject(grants.object);
    if (!granted?.states) {
      // The contract check refuses this; a registry out of step grants nothing rather than
      // refusing the payment.
      console.error(`sellable ${item.name}: granted object ${grants.object} has no states`);
      continue;
    }
    // A delivery taken now, in person, has nothing to pack (ADR 0682): only post and collect
    // grant what staff send or hand over (a shipment). The kind is the order's, as it started.
    if (item.sellable?.delivery) {
      const delivery = await ctx.db
        .selectFrom("core_order_delivery")
        .select("kind")
        .where("line_id", "=", line.id)
        .executeTakeFirst();
      if (!delivery || delivery.kind === "here") continue;
    }
    const people = await peopleOnLine(ctx.db, line.id);
    const holders: (string | null | undefined)[] = [];
    for (const person of people) {
      const who = await personOfPlace(ctx, person, guests);
      // An address that leads to nobody here gives a ticket with no holder. The buyer's own would
      // tell them so.
      holders[person.unit] = who ?? (person.kind === "guest" && person.email ? null : undefined);
    }
    const made = await makeGranted(
      ctx,
      item,
      grants,
      granted,
      line,
      { id: orderId, personId: holder, email: order.email ?? null, currency },
      holders,
    );
    for (const [unit, { id, code }] of made.entries()) {
      const place = people.find((person) => person.unit === unit);
      if (place) {
        ctx.write(
          ctx.db
            .updateTable("core_order_person")
            .set({ person_id: holders[unit] ?? null, object_type: granted.name, record_id: id })
            .where("id", "=", place.id),
        );
        // A guest with an address is sent their own link, to sign for themselves.
        const guest = place.kind === "guest" && place.email ? holders[unit] : null;
        if (guest) await mailGuestLink(ctx, place, guest);
        else if (place.kind === "guest" && place.email) countGuestLink(ctx, place);
      }
      ctx.write(
        ctx.db.insertInto("core_order_grant").values({
          object_type: granted.name,
          record_id: id,
          order_id: orderId,
          line_id: line.id,
          code,
          created_at: ctx.now,
        }),
      );
    }
  }
}

/** The grant declaration whose granted object is `object`, for its void state. */
function grantFor(object: string): GrantDefinition | undefined {
  for (const candidate of listObjects()) {
    const grants = candidate.sellable?.grants;
    if (grants?.object === object) return grants;
  }
  return undefined;
}

async function voidGrants(ctx: HandlerContext, orderId: string) {
  const rows = await ctx.db
    .selectFrom("core_order_grant")
    .select(["object_type", "record_id"])
    .where("order_id", "=", orderId)
    .execute();
  if (!rows.length) return;
  const byObject = idsByObject(rows);
  for (const [name, ids] of byObject) {
    const object = getObject(name);
    // A plan paid upfront, refunded in full: what it gave ends now (ADR 2113).
    const plan = grantFor(name) ? undefined : planGrantFor(name);
    if (object && plan) {
      for (const id of ids) {
        const row = await viewRow(ctx.db, visibleSource(orgReader(ctx.db), object), id);
        const change = row ? endedValues(object, plan, row, ctx.now) : null;
        if (change) await updateRecord(ctx, object, id, change, { by: "host" });
      }
      ctx.write(
        ctx.db
          .updateTable("core_order_grant")
          .set({ ends_at: null })
          .where("order_id", "=", orderId)
          .where("object_type", "=", name),
      );
      continue;
    }
    await voidGranted(ctx, name, ids);
  }
}

/** Moves records an order granted, or gave free, to the state that says they no longer count. */
export async function voidGranted(
  ctx: HandlerContext,
  name: string,
  ids: readonly string[],
): Promise<void> {
  const object = getObject(name);
  const states = object?.states;
  const voidState = grantFor(name)?.void;
  const field = states ? object.fields.find((f) => f.name === states.field) : undefined;
  const column = field ? viewColumnOf(field) : null;
  if (!object || !states || !voidState || !column) return;
  const finals = new Set(states.moves.filter((m) => m.final).map((m) => m.to));
  // One read for the object's records: their state now. One in the Trash is left alone.
  const current = await ctx.db
    .selectFrom(visibleSource(orgReader(ctx.db), object))
    .select(["id", column])
    .where("id", "in", jsonList(ids))
    .execute();
  for (const row of current) {
    const state = row[column];
    if (typeof state !== "string" || state === voidState || finals.has(state)) continue;
    const allowed = states.moves.some(
      (m) => m.to === voidState && moveOrigins(m).includes(state) && m.by.includes("host"),
    );
    if (!allowed) continue;
    await updateRecord(ctx, object, String(row.id), { [states.field]: voidState }, { by: "host" });
  }
}

/**
 * An order that belonged to no one has its Person now (`order.setPerson`): what it granted with a
 * field set from `order.person` (a ticket's holder) is theirs too. Queued as the host, in the
 * calling operation's batch. A record in the Trash is left alone.
 */
export async function grantsFollowPerson(
  ctx: HandlerContext,
  orderId: string,
  personId: string,
): Promise<void> {
  const rows = await ctx.db
    .selectFrom("core_order_grant")
    .select(["object_type", "record_id"])
    .where("order_id", "=", orderId)
    .execute();
  const byObject = idsByObject(rows);
  for (const [name, ids] of byObject) {
    const object = getObject(name);
    const set = grantFor(name)?.set ?? {};
    const fields = Object.keys(set).filter((field) => set[field] === "order.person");
    if (!object || !fields.length) continue;
    const live = await ctx.db
      .selectFrom(visibleSource(orgReader(ctx.db), object))
      .select("id")
      .where("id", "in", jsonList(ids))
      .execute();
    const values = Object.fromEntries(fields.map((field) => [field, personId]));
    for (const { id } of live) await updateRecord(ctx, object, String(id), values, { by: "host" });
  }
}

/** Staff are told a paid line sold once per Person granted nothing: refund it (ADR 0512). */
async function tellStaffOnce(ctx: HandlerContext, orderId: string, title: string): Promise<void> {
  const plan = await notifyStatements(
    ctx.db,
    {
      to: [{ role: "admin" }],
      type: "system.message",
      title: "A one-per-person purchase granted nothing",
      body:
        `Order ${orderId} was paid for "${title}", which is one per person, and its person (merged ` +
        "with another since it was started) has had theirs. Nothing was granted for it: refund it.",
      link: { kind: "record", object: "order", id: orderId },
      dedupeKey: `order.once_lost:${orderId}`,
      source: { actor: "system" },
    },
    ctx.now,
  );
  ctx.write(...plan.statements);
}

const orderGrants: MoveHook = async (ctx, move) => {
  const from = move.from?.id ?? null;
  const to = move.to.id;
  if ((to === "paid" || to === "part_paid") && (from === "pending" || from === "expired")) {
    // An invoice's order paid again after its payments were reversed (ADR 0733) granted at its
    // first payment, and what it granted stayed: it grants once.
    if (from === "pending" && move.after.invoiceId) {
      const before = await ctx.db
        .selectFrom("core_order_grant")
        .select("order_id")
        .where("order_id", "=", move.id)
        .limit(1)
        .executeTakeFirst();
      if (before) return;
    }
    await grant(ctx, move.id, move.after, from);
    return;
  }
  if (to === "refunded" || to === "cancelled") await voidGrants(ctx, move.id);
};

onRecordMove("order", orderGrants);
