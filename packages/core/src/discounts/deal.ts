// The deal (stage 34 step 4, ADR 0693): the one discount an order gets, worked out by the host
// when it prices the order (orders/orders.ts, `priceOrder`), from records of objects declaring the
// `discount` behaviour. A caller sends at most a code; every amount is read from the record.
//
// The rules (the spec's "rules at pricing"):
//   1. Every automatic discount the buyer qualifies for and the code, when one is given, are
//      worked out on the lines as priced; the one that takes most off applies (decision 9). On a
//      tie, an automatic one (it spends nobody's code). A staff adjustment comes after it.
//   2. Who: a guest never qualifies for anything but `anyone`, nor for a discount with a limit
//      per person, the same answer for every address. A signed-in customer and staff buying for
//      a Person do.
//   3. New customer: no paid order and no live subscription for any Person sharing a folded
//      address (ADR 0692).
//   4. A percentage is rounded down per line; an amount is spread over the lines it applies to in
//      proportion; a set price takes off the difference per unit, never below nothing.
//   5. A deal never makes the order free: one that would take every line but the delivery to
//      nothing does not apply (a code that would is not valid here); nor one that leaves less to
//      pay than the order setting `minCharge` (0.50 by default), which stands in for the
//      provider's minimum charge.
//   7. Limits are read here and held by the database in the order's batch (discounts/uses.ts).
//   8. A delivery is never discounted; its free postage is decided after the deal, on the goods'
//      net (orders/goods.ts).
//
// A code that does not apply gets one answer whatever the reason (unknown, not live, outside its
// dates, used up, not for this buyer, not for these lines): the reason is kept for staff only.

import type { CoreDatabase } from "@composable-os/db";
import { ageRange, codeHash, foldCode, type WhoCan, withinAges } from "@composable-os/sdk";
import { type Kysely, sql } from "kysely";
import { ageOn } from "../ages/dates.ts";
import { samePeople } from "../customers/accounts.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { DiscountDefinition, ObjectDefinition } from "../fields/types.ts";
import type { Guesses } from "../guesses.ts";
import { percentOff } from "../orders/adjustments.ts";
import { loadMinCharge, toMinorUnits } from "../orders/settings.ts";
import { splitInProportion } from "../orders/tax.ts";
import { viewColumnOf } from "../records/columns.ts";
import { loadGeneralSettings } from "../settings.ts";
import { addLocalDays, localDateStart, localDay, parseLocalDate } from "../time/local.ts";
import { type AnyRow, orgReader, visibleSource } from "../visibility/index.ts";
import { whoCanIn, whoFits } from "../who-can/enforce.ts";
import { childNumber, PersonFacts } from "../who-can/facts.ts";
import { possibleCode } from "./words.ts";

/** The longest code a caller may type (the SDK's, one for the host and packs). */
export { CODE_MAX_LENGTH } from "@composable-os/sdk";

/** How many automatic discounts of one object are weighed for one order, and codes matched. */
const CANDIDATES_PER_OBJECT = 25;
const CODES_MATCHED = 5;

/** Who is buying, as the order says: their Person (when proved) and how they came. */
export interface DealBuyer {
  personId: string | null;
  placedAs: "customer" | "public" | "staff";
  /**
   * Who will hold what is bought, when not the buyer (a parent buying for a child): who an offer is
   * for, and once each, are asked of them (ADR 2300). Left out: the buyer.
   */
  holderId?: string | null | undefined;
}

/** A line as the deal sees it. A delivery is never discounted. */
export interface DealLine {
  id: string;
  position: number;
  object: string;
  recordId: string;
  unitPrice: number;
  quantity: number;
  total: number;
  delivery?: boolean;
  /**
   * A plan paid once, upfront (ADR 2113): only a discount that names the plan takes from it, and
   * never from a price that is only for some people (ADR 2302). `"set"`: such a price.
   */
  plan?: boolean | "set";
}

export interface DealShare {
  lineId: string;
  amount: number;
}

/** What an offer gives instead of money off: a thing handed over, or a record the host grants. */
export interface DealGift {
  words: string;
  item: { object: string; id: string } | null;
  worth: number;
}

/** The one discount on an order, and what it takes off each line. */
export interface Deal {
  kind: "code" | "automatic";
  discountObject: string;
  discountId: string;
  title: string;
  codeObject: string | null;
  codeId: string | null;
  /** Asked as a percentage, when it is one. */
  percent: number | null;
  amount: number;
  shares: DealShare[];
  /** Something given with it instead of money off; `worth` is what it costs, to compare deals. */
  gift: DealGift | null;
  limits: { maxUses: number | null; maxPerPerson: number | null; codeMaxUses: number | null };
}

/** Why a code did not apply. Never told to a caller outside the org: one answer for every one. */
export type CodeRefusal =
  | "unknown"
  | "not_live"
  | "dates"
  | "who"
  | "used_up"
  | "min_spend"
  | "nothing_here"
  | "free"
  | "min_charge";

export type CodeOutcome =
  | { given: false }
  | { given: true; valid: true; applied: boolean; deal: Deal }
  | { given: true; valid: false; reason: CodeRefusal };

export interface DealOutcome {
  deal: Deal | null;
  code: CodeOutcome;
}

/** The one answer a caller outside the org gets for a code that does not apply. */
export const CODE_NOT_VALID = "This code is not valid here";

/** A code as compared and kept (ADR 0940): `foldCode`, so non-ASCII letters match too. */
export function normaliseCode(code: string): string {
  return foldCode(code);
}

/** Every object declaring the discount behaviour. */
export function discountObjects(): (ObjectDefinition & { discount: DiscountDefinition })[] {
  return listObjects().filter(
    (o): o is ObjectDefinition & { discount: DiscountDefinition } => o.discount !== undefined,
  );
}

const column = (object: ObjectDefinition, name: string | undefined): string | null => {
  if (!name) return null;
  const field = object.fields.find((f) => f.name === name);
  return field ? viewColumnOf(field) : null;
};

function valuesOf(object: ObjectDefinition, row: AnyRow): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const field of object.fields) {
    const col = viewColumnOf(field);
    if (col && Object.hasOwn(row, col)) values[field.name] = row[col];
  }
  return values;
}

/** A multi-valued field's values (a JSON array), or a single one's. */
function many(value: unknown): string[] {
  if (value == null || value === "") return [];
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value.startsWith("[")) {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [String(value)];
}

const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;

/**
 * A date or datetime as a moment. A date is the business's day (ADR 1745): from its first
 * instant in the organisation's `zone`, or through its last, never UTC's.
 */
function moment(value: unknown, end: "start" | "end", zone: string): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseLocalDate(value) : null;
  const at = date
    ? new Date(
        end === "start"
          ? localDateStart(date, zone)
          : localDateStart(addLocalDays(date, 1), zone) - 1,
      )
    : new Date(value);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

// biome-ignore lint/suspicious/noExplicitAny: a registry-driven view, not a key of the typed schema.
const any = (db: Kysely<CoreDatabase>) => db as unknown as Kysely<any>;

/** A discount record as read, with what the deal needs from it. */
export interface DiscountRecord {
  object: ObjectDefinition & { discount: DiscountDefinition };
  id: string;
  values: Record<string, unknown>;
}

/** What the buyer is, read once per order and only as far as a discount asks. */
class BuyerFacts {
  private subscriptions?: Promise<{ plan_id: string }[]>;
  private row?: Promise<{ organisation_id: unknown; tags: unknown } | undefined>;
  private fresh?: Promise<boolean>;
  private holder?: PersonFacts | null;
  constructor(
    private readonly db: Kysely<CoreDatabase>,
    readonly buyer: DealBuyer,
    private readonly now: string,
  ) {}

  /** Who will hold it, when the buyer proved who they are: never a guest's. */
  get proved(): string | null {
    const { personId, holderId, placedAs } = this.buyer;
    return placedAs !== "public" && personId ? (holderId ?? personId) : null;
  }

  /** What the host knows of them, for who an offer is for (ADR 2300); null for a guest. */
  get person(): PersonFacts | null {
    if (this.holder === undefined) {
      this.holder = this.proved ? new PersonFacts(this.db, this.proved, this.now) : null;
    }
    return this.holder;
  }

  plans(personId: string) {
    this.subscriptions ??= this.db
      .selectFrom("core_subscription")
      .select("plan_id")
      .where("holder_person_id", "=", personId)
      .where("state", "in", ["trialing", "active", "past_due"])
      .execute();
    return this.subscriptions;
  }

  personRow(personId: string) {
    this.row ??= this.db
      .selectFrom(visibleSource(orgReader(this.db), "person"))
      .select(["organisation_id", "tags"])
      .where("id", "=", personId)
      .executeTakeFirst();
    return this.row;
  }

  /** No paid order and no subscription for anyone sharing a folded address (ADR 0692). */
  isNew(personId: string): Promise<boolean> {
    this.fresh ??= (async () => {
      const order = getObject("order");
      const people = samePeople(this.db, personId);
      const paid = order
        ? await any(this.db)
            .selectFrom(visibleSource(orgReader(this.db), order))
            .select("id")
            .where("person_id", "in", people)
            .where("paid_at", "is not", null)
            .limit(1)
            .executeTakeFirst()
        : undefined;
      if (paid) return false;
      const subscribed = await this.db
        .selectFrom("core_subscription")
        .select("id")
        .where((eb) =>
          eb.or([
            eb("holder_person_id", "in", samePeople(this.db, personId)),
            eb("payer_person_id", "in", samePeople(this.db, personId)),
          ]),
        )
        .where("state", "not in", ["incomplete", "expired"])
        .limit(1)
        .executeTakeFirst();
      return !subscribed;
    })();
    return this.fresh;
  }
}

/**
 * A use that counts: used, or held while its page can still be paid (a membership's hold ends by
 * itself). The database's triggers count the same (`core_discount_use_past`, migration 2500).
 */
export const TAKEN = sql<boolean>`(state = 'used' OR (state = 'held' AND (expires_at IS NULL OR expires_at > now())))`;

/** The buyer's own uses, which being priced again gives back: an order's, or a checkout's. */
interface OwnUses {
  excludeOrderId?: string | undefined;
  excludeSubscriptions?: readonly string[] | undefined;
}
const notOwn = ({ excludeOrderId, excludeSubscriptions }: OwnUses) =>
  sql<boolean>`${excludeOrderId ? sql`order_id IS DISTINCT FROM ${excludeOrderId}` : sql`TRUE`}${
    excludeSubscriptions?.length
      ? sql` AND (subscription_id IS NULL OR subscription_id NOT IN (${sql.join([...excludeSubscriptions])}))`
      : sql``
  }`;

/** Uses held or used, per discount and per code, leaving out one order's own (it is re-priced). */
async function usesOf(
  db: Kysely<CoreDatabase>,
  records: readonly DiscountRecord[],
  exclude: OwnUses,
): Promise<Map<string, number>> {
  const ids = records.filter((r) => r.object.discount.totalUses).map((r) => r.id);
  if (!ids.length) return new Map();
  let query = db
    .selectFrom("core_discount_use")
    .select(["discount_id", (eb) => eb.fn.countAll<number>().as("n")])
    .where("discount_id", "in", ids)
    .where(TAKEN)
    .groupBy("discount_id");
  query = query.where(notOwn(exclude));
  const rows = await query.execute();
  return new Map(rows.map((r) => [r.discount_id, Number(r.n)]));
}

async function personUsesOf(
  db: Kysely<CoreDatabase>,
  ids: readonly string[],
  personId: string,
  exclude: OwnUses,
): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  let query = db
    .selectFrom("core_discount_use")
    .select(["discount_id", (eb) => eb.fn.countAll<number>().as("n")])
    .where("discount_id", "in", ids)
    .where(TAKEN)
    .where("person_id", "in", samePeople(db, personId))
    .groupBy("discount_id");
  query = query.where(notOwn(exclude));
  const rows = await query.execute();
  return new Map(rows.map((r) => [r.discount_id, Number(r.n)]));
}

/** A discount's state is one it applies in. */
function isLive(record: DiscountRecord): boolean {
  const field = record.object.states?.field;
  return field ? record.object.discount.live.includes(String(record.values[field] ?? "")) : false;
}

/** The lines a discount applies to: every line but a delivery and a plan, narrowed by objects and
 * records. A plan paid once is one of them only for a discount that names it. */
function linesFor(record: DiscountRecord, lines: readonly DealLine[]): DealLine[] {
  const { objects, named } = targetsOf(record);
  return lines.filter((line) => {
    if (line.delivery || line.plan === "set" || line.total <= 0) return false;
    if (!objects.length && !named.length) return !line.plan;
    return objects.includes(line.object) || named.includes(line.recordId);
  });
}

/** What a discount says it is on: objects, and records by id. Neither: everything but a plan. */
export function targetsOf(record: DiscountRecord): { objects: string[]; named: string[] } {
  const declared = record.object.discount;
  return {
    objects: declared.objects ? many(record.values[declared.objects]) : [],
    named: (declared.records ?? []).flatMap((f) => many(record.values[f])),
  };
}

/** What the discount takes off `lines`, per line, or null when it takes nothing. */
function sharesOf(
  record: DiscountRecord,
  lines: readonly DealLine[],
  currency: string,
  /** The percentage worked out for a family's child, in place of the record's own. */
  step?: number,
): { shares: DealShare[]; percent: number | null } | null {
  const declared = record.object.discount;
  const kind = step === undefined ? String(record.values[declared.kind] ?? "") : "percent";
  if (kind === "percent") {
    const percent = step ?? (declared.percent ? record.values[declared.percent] : null);
    if (typeof percent !== "number" || !(percent > 0) || percent > 100) return null;
    const shares = lines.map((line) => ({
      lineId: line.id,
      amount: percentOff([line.total], percent),
    }));
    return { shares, percent };
  }
  const money = declared.amount ? toMinorUnits(record.values[declared.amount], currency) : null;
  if (money === null) return null;
  if (kind === "amount") {
    if (money <= 0) return null;
    const room = lines.reduce((sum, line) => sum + line.total, 0);
    const split = splitInProportion(
      Math.min(money, room),
      lines.map((line) => line.total),
    );
    return {
      shares: lines.map((line, i) => ({
        lineId: line.id,
        amount: Math.min(split[i] ?? 0, line.total),
      })),
      percent: null,
    };
  }
  if (kind === "price") {
    return {
      shares: lines.map((line) => ({
        lineId: line.id,
        amount: Math.min(Math.max(line.unitPrice - money, 0) * line.quantity, line.total),
      })),
      percent: null,
    };
  }
  return null;
}

interface Weighed<T> {
  ok: true;
  deal: T;
}
interface Refused {
  ok: false;
  reason: CodeRefusal;
}

/** What every offer is weighed with: who is asking, when, and the uses read. */
export interface Weighing {
  facts: BuyerFacts;
  now: string;
  zone: string;
  currency: string;
  uses: Map<string, number>;
  personUses: Map<string, number>;
  minCharge: number;
}

export type CodeRef = { object: string; id: string; maxUses: number | null };

/**
 * Whether `record` is this buyer's to have now, whatever it is on: its state, its dates, who it is
 * for and its limits as read (the database holds the last one).
 */
export async function mayHave(
  record: DiscountRecord,
  code: CodeRef | null,
  { facts, now, zone, uses, personUses }: Weighing,
): Promise<{ ok: true; limits: Deal["limits"]; by: WhoCan[] } | Refused> {
  const declared = record.object.discount;
  const v = record.values;
  if (!isLive(record)) return { ok: false, reason: "not_live" };
  const from = declared.from ? moment(v[declared.from], "start", zone) : null;
  const until = declared.until ? moment(v[declared.until], "end", zone) : null;
  if ((from && now < from) || (until && now > until)) return { ok: false, reason: "dates" };

  // Who.
  const who = declared.who ? String(v[declared.who] ?? "anyone") || "anyone" : "anyone";
  const maxPerPerson = declared.perPerson ? count(v[declared.perPerson]) : null;
  const personId = facts.proved;
  if (who !== "anyone" || maxPerPerson !== null) {
    if (!personId) return { ok: false, reason: "who" };
  }
  if (personId) {
    if (who === "members") {
      const plans = declared.plans ? many(v[declared.plans]) : [];
      const held = await facts.plans(personId);
      if (!held.some((s) => !plans.length || plans.includes(s.plan_id))) {
        return { ok: false, reason: "who" };
      }
    } else if (who === "new_customers") {
      if (!(await facts.isNew(personId))) return { ok: false, reason: "who" };
    } else if (who === "organisation") {
      const orgs = declared.organisations ? many(v[declared.organisations]) : [];
      const row = await facts.personRow(personId);
      if (!row?.organisation_id || !orgs.includes(String(row.organisation_id))) {
        return { ok: false, reason: "who" };
      }
    } else if (who === "tag") {
      const tag = declared.tag
        ? String(v[declared.tag] ?? "")
            .trim()
            .toLowerCase()
        : "";
      const row = await facts.personRow(personId);
      const tags = many(row?.tags).map((t) => t.trim().toLowerCase());
      if (!tag || !tags.includes(tag)) return { ok: false, reason: "who" };
    } else if (who !== "anyone" && who !== "signed_in") {
      return { ok: false, reason: "who" };
    }
  }

  // Who can have it, and its ages (ADRs 2300 and 2041): the person who will hold it.
  let by: WhoCan[] = [];
  if (record.object.whoCan) {
    const answer = await whoFits(whoCanIn(record.object, v), facts.person);
    if (!answer.fits) return { ok: false, reason: "who" };
    by = answer.by;
  }
  if (record.object.ages) {
    const { from: youngest, to: oldest, in: unit } = record.object.ages;
    const range = ageRange(v[youngest], v[oldest], v[unit]);
    if (range) {
      const birthDate = await facts.person?.birthDate();
      const today = await facts.person?.today();
      if (!birthDate || !today || !withinAges(range, ageOn(birthDate, today, range.in))) {
        return { ok: false, reason: "who" };
      }
    }
  }

  // Limits, as read.
  const maxUses = declared.totalUses ? count(v[declared.totalUses]) : null;
  if (maxUses !== null && (uses.get(record.id) ?? 0) >= maxUses) {
    return { ok: false, reason: "used_up" };
  }
  if (maxPerPerson !== null && (personUses.get(record.id) ?? 0) >= maxPerPerson) {
    return { ok: false, reason: "used_up" };
  }
  if (code?.maxUses != null && (uses.get(`code:${code.id}`) ?? 0) >= code.maxUses) {
    return { ok: false, reason: "used_up" };
  }

  return { ok: true, limits: { maxUses, maxPerPerson, codeMaxUses: code?.maxUses ?? null }, by };
}

/** What an offer of the kind `free` gives, or null when it names nothing that is on sale. */
export async function giftOf(
  db: Kysely<CoreDatabase>,
  record: DiscountRecord,
  currency: string,
): Promise<DealGift | null> {
  const { gift, giftRecord } = record.object.discount;
  const words = gift ? String(record.values[gift] ?? "").trim() : "";
  const id = giftRecord ? many(record.values[giftRecord])[0] : undefined;
  const to = record.object.fields.find((f) => f.name === giftRecord)?.options?.to;
  const item = to ? getObject(to) : undefined;
  if (id && item) {
    const row = (await any(db)
      .selectFrom(visibleSource(orgReader(db), item))
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirst()) as AnyRow | undefined;
    if (row) {
      const values = valuesOf(item, row);
      const title = item.titleField ? values[item.titleField] : null;
      const price = item.sellable?.price ? toMinorUnits(values[item.sellable.price], currency) : 0;
      return {
        words: words || String(title ?? item.label),
        item: { object: item.name, id },
        worth: price ?? 0,
      };
    }
  }
  return words ? { words, item: null, worth: 0 } : null;
}

export const discountTitle = (record: DiscountRecord): string => {
  const title = record.object.titleField ? record.values[record.object.titleField] : null;
  return title == null || title === "" ? record.object.label : String(title);
};

/** A family's percentages, by which child: the fourth's is every later one's. */
export interface FamilySteps {
  second: number;
  third: number;
  later: number;
}

export function stepFor(steps: FamilySteps, child: number): number {
  if (child < 2) return 0;
  return child === 2 ? steps.second : child === 3 ? steps.third : steps.later;
}

export const positive = (value: unknown): number | null => {
  const n = value === null || value === undefined || value === "" ? Number.NaN : Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** A family's steps as the record says; an empty one is the one before it. Null: it has none. */
export function stepsOf(record: DiscountRecord): FamilySteps | null {
  const { steps } = record.object.discount;
  if (!steps) return null;
  const read = [steps.second, steps.third, steps.later].map((f) => positive(record.values[f]));
  if (read.every((v) => v === null)) return null;
  const [second, third, later] = read;
  return {
    second: second ?? 0,
    third: third ?? second ?? 0,
    later: later ?? third ?? second ?? 0,
  };
}

/** The percentage a family offer takes off for whoever will hold it: 0 for a first child. */
async function stepPercent(
  db: Kysely<CoreDatabase>,
  record: DiscountRecord,
  { facts, now }: Weighing,
): Promise<number> {
  const steps = stepsOf(record);
  if (!steps || !facts.proved) return 0;
  const { named } = targetsOf(record);
  return stepFor(steps, await childNumber(db, facts.proved, named, now, now));
}

/** Whether `record` applies to these lines for this buyer now, and what it takes off. */
async function weigh(
  db: Kysely<CoreDatabase>,
  record: DiscountRecord,
  kind: "code" | "automatic",
  code: CodeRef | null,
  lines: readonly DealLine[],
  weighing: Weighing,
): Promise<Weighed<Deal> | Refused> {
  const { currency, minCharge } = weighing;
  const may = await mayHave(record, code, weighing);
  if (!may.ok) return may;
  const declared = record.object.discount;
  const v = record.values;

  // On what, and how much.
  const eligible = linesFor(record, lines);
  if (!eligible.length) return { ok: false, reason: "nothing_here" };
  const minSpend = declared.minSpend ? toMinorUnits(v[declared.minSpend], currency) : null;
  const spend = eligible.reduce((sum, line) => sum + line.total, 0);
  if (minSpend !== null && spend < minSpend) return { ok: false, reason: "min_spend" };
  const found = {
    kind,
    discountObject: record.object.name,
    discountId: record.id,
    title: discountTitle(record),
    codeObject: code?.object ?? null,
    codeId: code?.id ?? null,
    limits: may.limits,
  };
  if (String(v[declared.kind] ?? "") === "free") {
    const gift = await giftOf(db, record, currency);
    if (!gift) return { ok: false, reason: "nothing_here" };
    return { ok: true, deal: { ...found, percent: null, amount: 0, shares: [], gift } };
  }
  // A family's steps are for class plans, and which child it is: nothing else in the basket.
  const steps = stepsOf(record) !== null;
  if (steps && !eligible.every((line) => line.plan)) return { ok: false, reason: "nothing_here" };
  const off = sharesOf(
    record,
    eligible,
    currency,
    steps ? await stepPercent(db, record, weighing) : undefined,
  );
  const shares = (off?.shares ?? []).filter((s) => s.amount > 0);
  const amount = shares.reduce((sum, s) => sum + s.amount, 0);
  if (!off || amount <= 0) return { ok: false, reason: "nothing_here" };
  const goods = lines.filter((line) => !line.delivery).reduce((sum, line) => sum + line.total, 0);
  if (amount >= goods) return { ok: false, reason: "free" };
  // Something left to pay, but less than can be charged (the spec's rule 5, the order setting
  // standing in for the provider's minimum): not applied.
  const owed = lines.reduce((sum, line) => sum + line.total, 0) - amount;
  if (owed < minCharge) return { ok: false, reason: "min_charge" };
  return { ok: true, deal: { ...found, percent: off.percent, amount, shares, gift: null } };
}

/**
 * Live automatic discounts of every discount object that could apply now: in their dates, and
 * for a guest only those for anyone with no per-person limit. Filtered before the cap, newest
 * first, so discounts out of date never crowd out one that applies (the review of PR #454). At
 * most CANDIDATES_PER_OBJECT each; `weigh` judges every rule again.
 */
async function automaticOnes(
  db: Kysely<CoreDatabase>,
  now: string,
  zone: string,
  guest: boolean,
): Promise<DiscountRecord[]> {
  const found: DiscountRecord[] = [];
  // The business's today (ADR 1745): a date field is compared with it, never with UTC's date.
  const today = localDay(now, zone).date;
  const isDate = (col: string) => sql<boolean>`length(CAST(${sql.ref(col)} AS text)) = 10`;
  // A date or datetime field is a typed column on Postgres: compared to '' as text.
  const empty = (col: string) =>
    sql<boolean>`(${sql.ref(col)} IS NULL OR CAST(${sql.ref(col)} AS text) = '')`;
  for (const object of discountObjects()) {
    const declared = object.discount;
    const auto = column(object, declared.automatic);
    const state = column(object, object.states?.field);
    if (!auto || !state) continue;
    const from = column(object, declared.from);
    const until = column(object, declared.until);
    const who = column(object, declared.who);
    const perPerson = column(object, declared.perPerson);
    let query = any(db)
      .selectFrom(visibleSource(orgReader(db), object))
      .selectAll()
      .where(auto, "=", 1)
      .where(state, "in", [...declared.live]);
    // A date is from the start of its day (`<=` today); a datetime is a moment.
    if (from) {
      query = query.where(
        sql<boolean>`(${empty(from)} OR (${isDate(from)} AND ${sql.ref(from)} <= ${today}) OR (NOT ${isDate(from)} AND ${sql.ref(from)} <= ${now}))`,
      );
    }
    // A date runs through its day (`>=` today); a datetime until its moment.
    if (until) {
      query = query.where(
        sql<boolean>`(${empty(until)} OR (${isDate(until)} AND ${sql.ref(until)} >= ${today}) OR (NOT ${isDate(until)} AND ${sql.ref(until)} >= ${now}))`,
      );
    }
    if (guest) {
      if (who) query = query.where(sql<boolean>`(${empty(who)} OR ${sql.ref(who)} = 'anyone')`);
      if (perPerson) query = query.where(sql<boolean>`${sql.ref(perPerson)} IS NULL`);
    }
    const rows = (await query
      .orderBy("created_at", "desc")
      .orderBy("id")
      .limit(CANDIDATES_PER_OBJECT)
      .execute()) as AnyRow[];
    for (const row of rows) {
      found.push({ object, id: String(row.id), values: valuesOf(object, row) });
    }
  }
  return found;
}

interface CodeMatch {
  record: DiscountRecord;
  code: { object: string; id: string; maxUses: number | null } | null;
}

/** The discounts a typed code names: a discount's own word, or a code record's. */
async function codeMatches(db: Kysely<CoreDatabase>, typed: string): Promise<CodeMatch[]> {
  const word = normaliseCode(typed);
  // Words are kept folded and at least CODE_MIN_LENGTH long (words.ts): nothing else is one.
  if (!possibleCode(word)) return [];
  const matches: CodeMatch[] = [];
  for (const object of discountObjects()) {
    const declared = object.discount;
    const own = column(object, declared.code);
    if (own) {
      const rows = (await any(db)
        .selectFrom(visibleSource(orgReader(db), object))
        .selectAll()
        // By the reconciler's unique index on the live records' folded words: no scan.
        .where(own, "=", word)
        .orderBy("id")
        .limit(CODES_MATCHED)
        .execute()) as AnyRow[];
      for (const row of rows) {
        matches.push({
          record: { object, id: String(row.id), values: valuesOf(object, row) },
          code: null,
        });
      }
    }
    const codes = declared.codes;
    const codeObject = codes ? getObject(codes.object) : undefined;
    if (!codes || !codeObject) continue;
    const wordCol = column(codeObject, codes.word);
    const discountCol = column(codeObject, codes.discount);
    if (!wordCol || !discountCol) continue;
    // Codes kept as their hash (stage 34 step 5): the typed word is hashed the same way.
    const rows = (await any(db)
      .selectFrom(visibleSource(orgReader(db), codeObject))
      .selectAll()
      .where(wordCol, "=", codes.hashed ? await codeHash(word) : word)
      .orderBy("id")
      .limit(CODES_MATCHED)
      .execute()) as AnyRow[];
    for (const row of rows) {
      const values = valuesOf(codeObject, row);
      if (codes.active && !(values[codes.active] === 1 || values[codes.active] === true)) continue;
      const discountId = values[codes.discount];
      if (typeof discountId !== "string" || !discountId) continue;
      const discount = (await any(db)
        .selectFrom(visibleSource(orgReader(db), object))
        .selectAll()
        .where("id", "=", discountId)
        .executeTakeFirst()) as AnyRow | undefined;
      if (!discount) continue;
      matches.push({
        record: { object, id: discountId, values: valuesOf(object, discount) },
        code: {
          object: codeObject.name,
          id: String(row.id),
          maxUses: codes.uses ? count(values[codes.uses]) : null,
        },
      });
    }
  }
  return matches;
}

/**
 * Works out an order's one deal (rules 1 to 5): the automatic discounts the buyer qualifies for
 * and the code, when one is given; the one that takes most off. Reads only: the use is held by
 * the caller's batch (discounts/uses.ts). `excludeOrderId` leaves out an order's own use, when a
 * pending order's code is changed.
 */
export async function workOutDeal(
  db: Kysely<CoreDatabase>,
  lines: readonly DealLine[],
  buyer: DealBuyer,
  code: string | undefined,
  now: string,
  currency: string,
  options: {
    excludeOrderId?: string | undefined;
    /**
     * On a call from outside the org (ADR 0940): checked (and the guess reserved) before a code
     * is looked at, so the right code is refused too once this caller gave too many wrong ones.
     */
    guesses?: Guesses | undefined;
  } = {},
): Promise<DealOutcome> {
  if (code !== undefined) await options.guesses?.check();
  const outcome = await dealFor(db, lines, buyer, code, now, currency, options);
  if (outcome.code.given) {
    // The guess was reserved by check(): a right code gives it back, a wrong one keeps it.
    await (outcome.code.valid ? options.guesses?.right() : options.guesses?.wrong());
  }
  return outcome;
}

/** Money off and a gift are compared by what they are worth to the buyer. */
const worth = (deal: Deal) => deal.gift?.worth ?? deal.amount;

export type Gathered = Awaited<ReturnType<typeof gather>>;

/** The best of the offers that apply by themselves to these lines. */
export async function bestByItself(
  db: Kysely<CoreDatabase>,
  { automatic, weighing }: Pick<Gathered, "automatic" | "weighing">,
  lines: readonly DealLine[],
): Promise<Deal | null> {
  let best: Deal | null = null;
  for (const record of automatic) {
    const weighed = await weigh(db, record, "automatic", null, lines, weighing);
    if (weighed.ok && (!best || worth(weighed.deal) > worth(best))) best = weighed.deal;
  }
  return best;
}

async function dealFor(
  db: Kysely<CoreDatabase>,
  lines: readonly DealLine[],
  buyer: DealBuyer,
  code: string | undefined,
  now: string,
  currency: string,
  options: { excludeOrderId?: string | undefined },
): Promise<DealOutcome> {
  if (!discountObjects().length) {
    return {
      deal: null,
      code:
        code === undefined ? { given: false } : { given: true, valid: false, reason: "unknown" },
    };
  }
  const offers = await gather(db, buyer, code, now, currency, options);
  const { matches, weighing } = offers;
  const best = await bestByItself(db, offers, lines);
  const better = (deal: Deal) => !best || worth(deal) > worth(best);
  if (code === undefined) return { deal: best, code: { given: false } };

  // The code: the best of what it names (one word may name a discount and a code record).
  let codeDeal: Deal | null = null;
  let refusal: CodeRefusal = "unknown";
  for (const match of matches) {
    const weighed = await weigh(db, match.record, "code", match.code, lines, weighing);
    if (weighed.ok) {
      if (!codeDeal || worth(weighed.deal) > worth(codeDeal)) codeDeal = weighed.deal;
    } else if (refusal === "unknown") {
      refusal = weighed.reason;
    }
  }
  if (!codeDeal) return { deal: best, code: { given: true, valid: false, reason: refusal } };
  // The better for the buyer; on a tie, the automatic one (no code spent).
  const applied = better(codeDeal);
  return {
    deal: applied ? codeDeal : best,
    code: { given: true, valid: true, applied, deal: codeDeal },
  };
}

/** The offers to weigh for this buyer now, with their uses as read. */
export async function gather(
  db: Kysely<CoreDatabase>,
  buyer: DealBuyer,
  code: string | undefined,
  now: string,
  currency: string,
  options: OwnUses,
): Promise<{ automatic: DiscountRecord[]; matches: CodeMatch[]; weighing: Weighing }> {
  const facts = new BuyerFacts(db, buyer, now);
  const minCharge = await loadMinCharge(db);
  // The organisation's zone, read once: a discount's first and last days are its days.
  const zone = (await loadGeneralSettings(db)).timezone || "UTC";
  const automatic = await automaticOnes(db, now, zone, !facts.proved);
  const matches = code === undefined ? [] : await codeMatches(db, code);
  const records = [...automatic, ...matches.map((m) => m.record)];
  const uses = await usesOf(db, records, options);
  const codeIds = matches.flatMap((m) => (m.code?.maxUses != null ? [m.code] : []));
  if (codeIds.length) {
    let query = db
      .selectFrom("core_discount_use")
      .select(["code_id", (eb) => eb.fn.countAll<number>().as("n")])
      .where(
        "code_id",
        "in",
        codeIds.map((c) => c.id),
      )
      .where(TAKEN)
      .groupBy("code_id");
    query = query.where(notOwn(options));
    for (const row of await query.execute()) uses.set(`code:${row.code_id}`, Number(row.n));
  }
  const perPerson = records.filter((r) => r.object.discount.perPerson).map((r) => r.id);
  const personUses =
    facts.proved && perPerson.length
      ? await personUsesOf(db, [...new Set(perPerson)], facts.proved, options)
      : new Map<string, number>();

  return {
    automatic,
    matches,
    weighing: { facts, now, zone, currency, uses, personUses, minCharge },
  };
}
