// Who has joined, on what, and whether they were a member before (stage 189, ADR 2490). Read from the
// records a plan gives its holder (`planSources`), so a membership staff put on by hand counts too.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { foldAddress, samePeople } from "../customers/accounts.ts";
import { peopleTyped } from "../customers/same-person.ts";
import { type PlanSource, planKey, planSources } from "../door/settings.ts";
import type { HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import { coolingOffStatuses, coolOffOpen } from "../subscriptions/cooling-off.ts";
import type { SubscriptionRow } from "../subscriptions/events.ts";
import { peopleHoldingMobile } from "../texts/history.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { monthsBefore } from "../who-can/facts.ts";

type Db = Kysely<CoreDatabase>;

/** Someone who left this long ago is new again. */
export const NEW_AFTER_MONTHS = 24;

/** One plan or pass somebody holds, or held. */
export interface Holding {
  object: string;
  id: string;
  personId: string;
  /** Which plan it is (`planKey`). */
  plan: string;
  /** Paid for again and again. */
  recurring: boolean;
  live: boolean;
  /** When it began. */
  from: string;
  /** When it stopped; null while it has not. */
  until: string | null;
}

/** The held object's columns that say so; null for an object that doesn't say who has joined. */
export function columnsOf({ held, field }: PlanSource) {
  const column = (name: string | undefined) => {
    const found = name ? held.fields.find((f) => f.name === name) : undefined;
    return found ? viewColumnOf(found) : null;
  };
  const person = column(held.joined?.person);
  const plan = column(field);
  if (!held.joined || !person || !plan) return null;
  const allowance = held.allowance?.kind === "holder" ? held.allowance : null;
  return {
    person,
    plan,
    state: column(held.states?.field),
    until: column(held.joined.until),
    from: column(typeof allowance?.from === "string" ? allowance.from : undefined),
    unless: column(held.joined.unless),
  };
}

/** Every plan and pass these people hold or held, the first first. What was given free is not one. */
export async function holdingsOf(
  db: Db,
  people: readonly string[],
  now: string,
): Promise<Holding[]> {
  if (!people.length) return [];
  const out: Holding[] = [];
  for (const source of planSources()) {
    const c = columnsOf(source);
    if (!c) continue;
    const orNull = (name: string | null) => (name ? sql.ref(name) : sql`NULL`);
    // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
    let query = (db as Kysely<any>)
      .selectFrom(visibleSource(orgReader(db), source.held))
      .select([
        "id",
        "created_at",
        sql<string>`${sql.ref(c.person)}`.as("person"),
        sql<string | null>`${sql.ref(c.plan)}`.as("plan"),
        sql<string | null>`${orNull(c.state)}`.as("state"),
        sql<string | null>`${orNull(c.until)}`.as("until"),
        sql<string | null>`${orNull(c.from)}`.as("from"),
      ])
      .where(c.person, "in", jsonList([...people]));
    if (c.unless) query = query.where(sql<boolean>`${sql.ref(c.unless)} IS NOT TRUE`);
    const live = new Set(source.held.joined?.live ?? []);
    for (const row of (await query.execute()) as {
      id: string;
      created_at: string;
      person: string;
      plan: string | null;
      state: string | null;
      until: string | null;
      from: string | null;
    }[]) {
      if (!row.plan) continue;
      const over = row.until !== null && row.until <= now;
      const running = row.state !== null && live.has(row.state) && !over;
      out.push({
        object: source.held.name,
        id: row.id,
        personId: row.person,
        plan: planKey(source.plan.name, row.plan),
        recurring: source.recurring,
        live: running,
        from: row.from && row.from < row.created_at ? row.from : row.created_at,
        until: running ? null : (row.until ?? row.created_at),
      });
    }
  }
  return out.sort((a, b) => (a.from < b.from ? -1 : 1));
}

/** Everyone who is, by their details, one of these people. */
export async function alsoThem(db: Db, people: readonly string[]): Promise<string[]> {
  const all = new Set(people);
  for (const id of people) {
    for (const row of await samePeople(db, id).execute()) all.add(row.person_id);
  }
  return [...all];
}

/** Whether they held a membership at `at`, or in the two years before it. */
export function wasAMember(holdings: readonly Holding[], at: string): "now" | "before" | null {
  const since = monthsBefore(at, NEW_AFTER_MONTHS);
  const had = holdings.filter((h) => h.recurring && h.from < at);
  if (had.some((h) => h.until === null || h.until > at)) return "now";
  return had.some((h) => h.until !== null && h.until > since) ? "before" : null;
}

/** An address and a mobile as they are compared. */
export const emailKey = (email: string | null | undefined) =>
  email ? (foldAddress(email) ?? email.toLowerCase()) : null;
export const mobileKey = (mobile: string | null | undefined) => {
  const tail = (mobile ?? "").replace(/\D/g, "").slice(-9);
  return tail.length >= 8 ? tail : null;
};
const firstWord = (name: string | null) => (name ?? "").trim().split(/\s+/)[0]?.toLowerCase() ?? "";

/** Who on file typed these: whoever has the address, or the mobile with the same first name. */
export async function whoTyped(
  db: Db,
  typed: { email_key: string | null; mobile_key: string | null; first_name: string },
): Promise<string[]> {
  const people = new Set<string>();
  if (typed.email_key) {
    for (const id of await peopleTyped(db, { email: typed.email_key })) people.add(id);
  }
  if (typed.mobile_key) {
    const holding = [...(await peopleHoldingMobile(db, typed.mobile_key))];
    const rows = holding.length
      ? await db
          .selectFrom("core_person")
          .select(["id", "given_name", "display_name"])
          .where("id", "in", jsonList(holding))
          .where("deleted_at", "is", null)
          .execute()
      : [];
    for (const row of rows) {
      const first = firstWord(row.given_name) || firstWord(row.display_name);
      if (first && first === firstWord(typed.first_name)) people.add(row.id);
    }
  }
  return [...people];
}

export interface Standing {
  /** The day their time here is counted from; null while they are on a trial or it has not begun. */
  since: string | null;
  /** Payments made and not given back. */
  payments: number;
  /** What was paid was all given back. */
  paidBack: boolean;
  /** They may still leave for a full refund. */
  cooling: string | boolean;
  /** Nothing was paid for a plan that is paid for. */
  unpaid: boolean;
}

/** How somebody stands on what they joined on: what a reward for them waits for. */
export async function standingOf(
  ctx: Pick<HandlerContext, "db" | "now" | "principal">,
  held: Holding,
): Promise<Standing> {
  const { db } = ctx;
  const sub = (await db
    .selectFrom("core_subscription_grant as g")
    .innerJoin("core_subscription as s", "s.id", "g.subscription_id")
    .selectAll("s")
    .where("g.object_type", "=", held.object)
    .where("g.record_id", "=", held.id)
    .orderBy("s.created_at", "desc")
    .limit(1)
    .executeTakeFirst()) as SubscriptionRow | undefined;
  const orders = await (sub
    ? db
        .selectFrom("core_order")
        .select(["paid", "refunded", "period_start"])
        .where("subscription_id", "=", sub.id)
        .where("paid", ">", 0)
        .execute()
    : db
        .selectFrom("core_order_grant as g")
        .innerJoin("core_order as o", "o.id", "g.order_id")
        .select(["o.paid", "o.refunded", "o.period_start"])
        .where("g.object_type", "=", held.object)
        .where("g.record_id", "=", held.id)
        .where("o.paid", ">", 0)
        .execute());
  const kept = orders.filter((o) => Number(o.refunded) < Number(o.paid));
  const latest = (days: (string | null)[]) =>
    days.reduce<string>((a, b) => (b && b > a ? b : a), held.from);
  const status = sub ? (await coolingOffStatuses(ctx, [sub]))[0] : null;
  return {
    since:
      sub?.state === "trialing" ? null : latest([sub?.trial_end ?? null, sub?.starts_at ?? null]),
    payments: kept.length,
    paidBack: orders.length > 0 && kept.length === 0,
    cooling:
      (sub && (await coolOffOpen(db, sub.id, ctx.now))) ||
      (status?.offered && status.endsAt && status.endsAt > ctx.now ? status.endsAt : false),
    unpaid: !!sub && Number(sub.amount) > 0 && kept.length === 0,
  };
}
