// Needs your attention (stage 48 step 4, ADR 0711): what a signed-in customer, or a child they act
// for, has to do now, worked out by the host from core records and behaviours only (agreements,
// orders, subscriptions and the `allowance` behaviour). No pack code runs and no client names a
// pack: a pack's records reach this list only through the behaviours it declares.
//
// The kinds are a fixed vocabulary in core (decision 2 of the stage's interview):
//
//   agree_soon       a signature that runs out within two weeks (as me.agreements.due's soon)
//   agree            a document to agree to, for them or a live dependant (as me.agreements.due)
//   card_failing     a subscription they pay in past_due or unpaid, or with failing_since: what is
//                    owed on it, the page to pay it on, and whether it stops their bookings
//   to_pay           an amount owed with nothing paid yet: an order past its date (ADR 2201)
//   confirm_payment  a subscription they pay in incomplete: their bank waits for them
//   balance_due      an order of theirs part paid, with the balance's due date
//   finish_paying    an order of theirs pending, holding places, with an expiry
//   pass_expiring    a pass (a holder of N uses in all) ending within `account.attentionDays`
//                    with uses left: theirs, or a dependant's where the object opens to guardians
//   pass_used_up     the same kind of holder with no uses left while still valid
//   trial_ending     a subscription they pay whose free trial ends within the days
//   form_to_fill     a live personal link (ADR 0723) for them or a live dependant: a form to
//                    answer, about a class they came to, until it is answered or expires
//
// A subscription is the payer's (ADR 0487); a pass is its holder's and their live guardians'. A
// membership's per-period limit used up renews by itself and is never `pass_used_up`. A
// subscription set to end (cancelled by them) is not listed for its ending.
//
// Cost: a fixed number of statements, whatever the packs installed, the size of the family or the
// number of documents: the setting, the family, the agreements (two for the documents, one for
// the caller's facts, one for the family's acceptances, one for the versions due, checked
// intact), one for subscriptions, three for orders through the seam (the open ones, their held
// places, their first lines), one for allowance holders and one through the seam for the passes
// listed, every holder object in the same statement; four for what is owed (owing/owed.ts), and
// whether it stops bookings only while something is. No statement binds a list of the family or
// of the documents; the orders and passes read at most 50 ids each. Personal links: one statement
// for the family's live links (soonest to expire, at most ten), then their forms together.

import { flag, jsonColumn } from "@composable-os/db";
import { sql } from "kysely";
import { versionIntact } from "../agreements/documents.ts";
import {
  acceptanceKey,
  appliesTo,
  attachedDocuments,
  countingAcceptance,
  familyAcceptances,
  isMinor,
  NO_PERSON,
  peopleFacts,
} from "../agreements/due.ts";
import { dayAfter, ENDS_SOON_DAYS } from "../agreements/rules.ts";
import { boundOf } from "../allowance/periods.ts";
import { holderOf } from "../allowance/records.ts";
import { OperationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { type OpenForm, openForms } from "../intake/forms.ts";
import type { HandlerContext } from "../operation.ts";
import { ORDER_CLAIM_TYPE } from "../orders/holds.ts";
import { type Debt, debts, totals } from "../owing/owed.ts";
import { personMay } from "../person-stops/may.ts";
import { viewColumnOf } from "../records/columns.ts";
import { dependantsSql } from "../visibility/guardians.ts";
import { visibleSource } from "../visibility/index.ts";
import { loadAttentionDays } from "./settings.ts";

export const ATTENTION_KINDS = [
  "agree",
  "agree_soon",
  "card_failing",
  "to_pay",
  "confirm_payment",
  "balance_due",
  "finish_paying",
  "pass_expiring",
  "pass_used_up",
  "trial_ending",
  "form_to_fill",
] as const;
export type AttentionKind = (typeof ATTENTION_KINDS)[number];

export interface AttentionItem {
  /** Stable for the same cause: kind, record and Person. */
  key: string;
  kind: AttentionKind;
  /** Whose it is: the caller, or a live dependant by name. */
  person: { id: string; name: string; self: boolean };
  /** The record it is about. `object` is a core name (agreement, subscription, order) or a pack's. */
  record: { object: string; id: string; title: string };
  /**
   * The moment it is about: when the document's version took effect, the last day a signature
   * counts (YYYY-MM-DD), when the card first
   * failed, when the payment was started, when the balance is due, when the held order expires,
   * when the pass ends, when the trial ends.
   */
  at: string | null;
  /** Money, in the currency's minor unit, where there is some: what is due or what is charged. */
  amount: number | null;
  currency: string | null;
  /** A pass's uses left (pass_expiring and pass_used_up). */
  usesLeft: number | null;
  /**
   * The personal link to answer it by (form_to_fill): its id, which the app sends back as
   * `linkId` with the answers. Not a token: it works only for the signed-in customer it is shown
   * to. Null for other kinds.
   */
  link: string | null;
  /** The provider's page to pay it on (card_failing), when it gave one. */
  payUrl: string | null;
  /** What is owed keeps them from booking until it is paid (card_failing and to_pay). */
  stopsBookings: boolean;
}

const DAY_MS = 86_400_000;

/** The most passes read back through the seam: each id is a bound variable. */
const PASSES_READ = 50;

/** The most holder objects read in one statement, and the most bound variables in it (100). */
const PASS_COLUMNS = 40;
const PASS_PARAMETERS = 90;

/** The most open orders read (soonest made first): each id is a bound variable later. */
const ORDERS_READ = 50;

/** The most personal links listed: each reads its form. */
const LINKS_READ = 10;

/**
 * Whether a holder object's passes may be listed to a customer, and the view column of its title
 * they may read: its customer is the holder's Person, and they may read its uses and its end (so
 * an item tells them nothing their own record hides). Null when not.
 */
function listablePass(object: ObjectDefinition): { titleColumn: string | null } | null {
  const holder = holderOf(object);
  const customer = object.customer;
  if (!holder || !customer || customer.field !== holder.person) return null;
  const read = new Set(customer.read);
  const readable = (field: string) => !field.includes(".") && read.has(field);
  if (!readable(holder.uses)) return null;
  if (holder.until !== undefined && !readable(holder.until)) return null;
  const titleField =
    object.titleField && read.has(object.titleField)
      ? object.fields.find((f) => f.name === object.titleField)
      : undefined;
  return { titleColumn: titleField ? viewColumnOf(titleField) : null };
}

/** What needs the signed-in customer's attention, soonest first. */
export async function attentionOf(
  ctx: HandlerContext,
): Promise<{ days: number; items: AttentionItem[] }> {
  if (ctx.principal.kind !== "customer") {
    throw new OperationError("internal", `${ctx.operation} is for a customer's call`);
  }
  const me = ctx.principal.personId;
  const now = ctx.now;
  const days = await loadAttentionDays(ctx.db);
  const horizon = new Date(new Date(now).getTime() + days * DAY_MS).toISOString();

  const family = await ctx.records.family();
  const people = new Map<string, { id: string; name: string; self: boolean }>([
    [me, { id: me, name: family.self?.name ?? "", self: true }],
  ]);
  for (const d of family.dependants) {
    if (!people.has(d.personId)) {
      people.set(d.personId, { id: d.personId, name: d.name, self: false });
    }
  }
  const self = people.get(me) as { id: string; name: string; self: boolean };

  const items: AttentionItem[] = [];
  const add = (
    item: Omit<AttentionItem, "key" | "usesLeft" | "link" | "payUrl" | "stopsBookings"> &
      Partial<Pick<AttentionItem, "usesLeft" | "link" | "payUrl" | "stopsBookings">>,
  ) =>
    items.push({
      ...item,
      usesLeft: item.usesLeft ?? null,
      link: item.link ?? null,
      payUrl: item.payUrl ?? null,
      stopsBookings: item.stopsBookings ?? false,
      // One item per link: a member may have two classes' feedback waiting on one form.
      key: `${item.kind}:${item.record.object}:${item.record.id}:${item.person.id}${item.link ? `:${item.link}` : ""}`,
    });

  // --- agree: what me.agreements.due answers, for the caller and each live dependant ----------
  const docs = await attachedDocuments(ctx.db, null);
  if (docs.length) {
    const accepted = await familyAcceptances(ctx.db, me);
    const facts = await peopleFacts(ctx.db, [...people.keys()], ctx.now);
    const due: { person: typeof self; doc: (typeof docs)[number]; endsOn?: string }[] = [];
    for (const person of people.values()) {
      const theirs = facts.get(person.id) ?? NO_PERSON;
      // A dependant old enough by their date of birth agrees for themselves (ADR 2040).
      if (!person.self && !isMinor(theirs)) continue;
      for (const doc of docs) {
        // What they signed runs out wherever it was for; what is still to sign is their home's.
        if (!appliesTo(doc, theirs, theirs, { anywhere: true })) continue;
        const { acceptance } = countingAcceptance(
          doc,
          theirs,
          accepted.get(acceptanceKey(person.id, doc.id)) ?? [],
          now,
        );
        // The same two weeks as me.agreements.due and the email.
        const soon = theirs.today ? dayAfter(theirs.today, ENDS_SOON_DAYS) : "";
        if (!acceptance) {
          if (appliesTo(doc, theirs)) due.push({ person, doc });
        } else if (acceptance.endsOn && acceptance.endsOn <= soon) {
          due.push({ person, doc, endsOn: acceptance.endsOn });
        }
      }
    }
    if (due.length) {
      // As me.agreements.due: a version whose stored text does not match its hash is never
      // shown to agree to. The versions in effect of live documents, with no ids bound.
      const versions = await ctx.db
        .selectFrom("core_agreement_version as v")
        .innerJoin("core_agreement_document as d", "d.current_version_id", "v.id")
        .selectAll("v")
        .select("d.kind")
        .where("d.state", "=", "live")
        .execute();
      const intact = new Set<string>();
      for (const v of versions) if (await versionIntact(v, v.kind)) intact.add(v.id);
      for (const { person, doc, endsOn } of due) {
        // Extra words are signed with their document, so that one item says it.
        if (due.some((d) => d.person === person && d.doc.id === doc.partOf)) continue;
        if (!intact.has(doc.current.id)) continue;
        add({
          kind: endsOn ? "agree_soon" : "agree",
          person,
          record: { object: "agreement", id: doc.id, title: doc.title },
          at: endsOn ?? doc.current.effectiveFrom,
          amount: null,
          currency: null,
        });
      }
    }
  }

  // --- what the caller owes, and whether it stops their bookings -------------------------------
  const owed = await debts(ctx.db, now, [me]);
  const stopsBookings =
    owed.length > 0 &&
    (await personMay(ctx.db, me, now)).reasons.some(
      (reason) => reason.kind === "owing" && reason.covers !== "door",
    );
  const owedOn = (subscriptionId: string): Debt[] =>
    owed.filter((debt) => debt.subscriptionId === subscriptionId);

  // --- subscriptions the caller pays -----------------------------------------------------------
  const subscriptions = await sql<{
    id: string;
    plan_title: string;
    amount: number;
    currency: string;
    state: string;
    trial_end: string | null;
    cancel_at_period_end: number;
    cancel_at: string | null;
    failing_since: string | null;
    current_period_end: string | null;
    created_at: string;
  }>`SELECT id, plan_title, amount, currency, state, trial_end, cancel_at_period_end, cancel_at,
      failing_since, current_period_end, created_at
    FROM core_subscription
    WHERE payer_person_id = ${me} AND state NOT IN ('ended', 'expired')
      AND (state IN ('incomplete', 'past_due', 'unpaid', 'trialing') OR failing_since IS NOT NULL)
    ORDER BY created_at, id`.execute(ctx.db);
  for (const row of subscriptions.rows) {
    const record = { object: "subscription", id: row.id, title: row.plan_title };
    const money = { amount: row.amount, currency: row.currency };
    if (row.state === "incomplete") {
      add({ kind: "confirm_payment", person: self, record, at: row.created_at, ...money });
      continue;
    }
    if (row.state === "past_due" || row.state === "unpaid" || row.failing_since !== null) {
      add({
        kind: "card_failing",
        person: self,
        record,
        at: row.failing_since ?? row.current_period_end,
        ...money,
        // What is owed on it, once a payment of it failed: more than the plan's price when an
        // amount was on the same payment.
        ...totals(owedOn(row.id))[0],
        payUrl: owedOn(row.id).find((debt) => debt.payUrl)?.payUrl ?? null,
        stopsBookings,
      });
    }
    // A trial they chose to cancel ends as they asked: not listed (decision 2).
    const cancelled = flag(row.cancel_at_period_end) || row.cancel_at !== null;
    if (
      row.state === "trialing" &&
      !cancelled &&
      row.trial_end !== null &&
      row.trial_end > now &&
      row.trial_end <= horizon
    ) {
      add({ kind: "trial_ending", person: self, record, at: row.trial_end, ...money });
    }
  }

  // --- the caller's own orders, through the seam (a child's orders stay the child's) -----------
  const { items: orders } = await ctx.records.list("order", {
    filter: {
      or: [
        {
          and: [
            { field: "state", op: "eq", value: "part_paid" },
            { field: "balanceDueAt", op: "is_not_null" },
          ],
        },
        {
          and: [
            { field: "state", op: "eq", value: "pending" },
            { field: "expiresAt", op: "gt", value: now },
          ],
        },
      ],
    },
    sort: { field: "createdAt", direction: "asc" },
    limit: ORDERS_READ,
  });
  if (orders.length) {
    const orderIds = orders.map((o) => o.id);
    // An unpaid order counts only while it holds places (a class they started paying for).
    const holding = new Set(
      (
        await ctx.db
          .selectFrom("core_capacity_claim")
          .select("for_id")
          .where("for_type", "=", ORDER_CLAIM_TYPE)
          .where("for_id", "in", orderIds)
          .where("state", "=", "held")
          .execute()
      ).map((row) => row.for_id),
    );
    // Each order's first line names it.
    const { items: firstLines } = await ctx.records.list("orderLine", {
      filter: {
        and: [
          { field: "orderId", op: "in", value: orderIds },
          { field: "position", op: "eq", value: 0 },
        ],
      },
      limit: ORDERS_READ,
    });
    const titles = new Map(
      firstLines.map((line) => [String(line.values.orderId), String(line.values.title ?? "")]),
    );
    for (const order of orders) {
      const v = order.values;
      const partPaid = v.state === "part_paid";
      if (!partPaid && !holding.has(order.id)) continue;
      const total = Number(v.total ?? 0);
      const paid = Number(v.paid ?? 0);
      add({
        kind: partPaid ? "balance_due" : "finish_paying",
        person: self,
        record: { object: "order", id: order.id, title: titles.get(order.id) || "Order" },
        at: String((partPaid ? v.balanceDueAt : v.expiresAt) ?? "") || null,
        amount: Math.max(total - paid, 0),
        currency: typeof v.currency === "string" ? v.currency : null,
      });
    }
  }

  // An amount with nothing paid yet and no payment to join: not among the orders above.
  for (const debt of owed) {
    if (debt.kind !== "order" || orders.some((order) => order.id === debt.id)) continue;
    add({
      kind: "to_pay",
      person: self,
      record: { object: "order", id: debt.id, title: debt.title || "Order" },
      at: debt.since,
      amount: debt.amount,
      currency: debt.currency,
      stopsBookings,
    });
  }

  // --- passes: holders of N uses in all, the caller's and their live dependants' ---------------
  // The keying in force now (a change of period applies from `applies_from`, ADR 0494).
  const holders = await sql<{
    object_type: string;
    record_id: string;
    person_id: string;
    uses: number;
    zone: string;
    valid_until: string | null;
    until_date: string | null;
    used: number;
  }>`SELECT a.object_type, a.record_id, a.person_id, a.uses, a.zone, a.valid_until, a.until_date,
      coalesce((SELECT p.used FROM core_allowance_period p
        WHERE p.object_type = a.object_type AND p.record_id = a.record_id AND p.period = 'total'
          AND p.zone = CASE WHEN a.applies_from IS NOT NULL AND a.applies_from > ${now}
            THEN a.prev_zone ELSE a.zone END), 0) AS used
    FROM core_allowance a
    WHERE (a.person_id = ${me} OR a.person_id IN (${dependantsSql(me)}))
      AND a.live AND NOT a.trashed AND a.uses IS NOT NULL
      AND (CASE WHEN a.applies_from IS NOT NULL AND a.applies_from > ${now}
        THEN a.prev_per ELSE a.per END) = 'total'
    ORDER BY a.object_type, a.record_id`.execute(ctx.db);
  const passes = holders.rows
    .map((row) => {
      const ends = row.valid_until ?? boundOf(row.until_date, "until", "date", row.zone);
      return { ...row, ends, left: Math.max(row.uses - Number(row.used), 0) };
    })
    // Still valid now: a pass that has lapsed needs nothing.
    .filter((pass) => pass.ends === null || pass.ends > now);
  const listed = passes.filter(
    (pass) => pass.left === 0 || (pass.ends !== null && pass.ends <= horizon && pass.left > 0),
  );
  // Through the seam: what the caller may see (their own, a child's only where the object opens
  // to guardians) and the title they may read. Each holder object is a column of one row (its
  // visible rows as a JSON array), not a term of a compound SELECT, which SQLite limited to five: one
  // statement for every object in practice, another only past PASS_COLUMNS columns or
  // PASS_PARAMETERS bound variables (100 of each).
  const visible = new Map<string, string>();
  const columns: { object: string; query: ReturnType<typeof sql>; parameters: number }[] = [];
  let budget = PASSES_READ;
  for (const object of [...new Set(listed.map((p) => p.object_type))]) {
    const definition = getObject(object);
    const listable = definition ? listablePass(definition) : null;
    if (!definition || !listable || budget <= 0) continue;
    const ids = listed
      .filter((p) => p.object_type === object)
      .map((p) => p.record_id)
      .slice(0, budget);
    budget -= ids.length;
    const title = listable.titleColumn ? sql.ref(listable.titleColumn) : sql`NULL`;
    const rowsOf = sql`coalesce(jsonb_agg(jsonb_build_array(id, ${title})), CAST('[]' AS jsonb))`;
    const query = sql`SELECT ${rowsOf}
        FROM ${visibleSource(ctx, definition)} WHERE id IN (${sql.join(ids)})`;
    columns.push({ object, query, parameters: query.compile(ctx.db).parameters.length });
  }
  const statements: (typeof columns)[] = [];
  let parameters = 0;
  for (const column of columns) {
    const last = statements.at(-1);
    if (!last || last.length >= PASS_COLUMNS || parameters + column.parameters > PASS_PARAMETERS) {
      statements.push([column]);
      parameters = column.parameters;
    } else {
      last.push(column);
      parameters += column.parameters;
    }
  }
  for (const chunk of statements) {
    const result = await sql<Record<string, unknown>>`SELECT ${sql.join(
      chunk.map((column, n) => sql`(${column.query}) AS ${sql.ref(`c${n}`)}`),
    )}`.execute(ctx.db);
    const row = result.rows[0] ?? {};
    for (const [n, column] of chunk.entries()) {
      const label = getObject(column.object)?.label ?? column.object;
      const found = jsonColumn<[string, unknown][]>(row[`c${n}`] ?? "[]");
      for (const [id, title] of found) {
        visible.set(
          `${column.object}\u0000${id}`,
          typeof title === "string" && title ? title : label,
        );
      }
    }
  }
  for (const pass of listed) {
    const title = visible.get(`${pass.object_type}\u0000${pass.record_id}`);
    const person = people.get(pass.person_id);
    if (title === undefined || !person) continue;
    // A pass used up is shown until it lapses or a newer holder of the same object takes over:
    // one made after it (ids sort by when they were made, ADR 0015), valid with uses left. A pass
    // expiring is shown until it lapses, is used up or its own end moves (renewed).
    const replaced =
      pass.left === 0 &&
      passes.some(
        (other) =>
          other.object_type === pass.object_type &&
          other.person_id === pass.person_id &&
          other.record_id > pass.record_id &&
          other.left > 0,
      );
    if (replaced) continue;
    add({
      kind: pass.left === 0 ? "pass_used_up" : "pass_expiring",
      person,
      record: { object: pass.object_type, id: pass.record_id, title },
      at: pass.ends,
      amount: null,
      currency: null,
      usesLeft: pass.left,
    });
  }

  // --- form_to_fill: live personal links of the caller's and their live dependants' (ADR 0723) --
  // A link is the member's (a child's is their guardian's to answer); it goes once answered by
  // either way, or once it expires, or once its form no longer takes answers by link.
  const links = await sql<{
    id: string;
    person_id: string;
    form_object: string;
    form_id: string;
    expires_at: string;
  }>`SELECT id, person_id, form_object, form_id, expires_at FROM core_intake_link
    WHERE (person_id = ${me} OR person_id IN (${dependantsSql(me)}))
      AND used_at IS NULL AND expires_at > ${now} AND form_id IS NOT NULL
    ORDER BY expires_at, id LIMIT ${LINKS_READ}`.execute(ctx.db);
  // Their forms, read together: two statements for each form object the links name (in practice
  // one, Forms'), whatever the number of links.
  const forms = new Map<string, Map<string, OpenForm>>();
  for (const object of [...new Set(links.rows.map((l) => l.form_object))]) {
    if (!getObject(object)) continue;
    const ids = links.rows.filter((l) => l.form_object === object).map((l) => l.form_id);
    forms.set(object, await openForms(ctx, object, ids, "customer", { byLink: true }));
  }
  for (const link of links.rows) {
    const person = people.get(link.person_id);
    const form = forms.get(link.form_object)?.get(link.form_id);
    if (!person || !form) continue;
    const titleField = form.object.titleField;
    const title = titleField ? form.content[titleField] : null;
    add({
      kind: "form_to_fill",
      person,
      record: {
        object: link.form_object,
        id: link.form_id,
        title: typeof title === "string" && title ? title : form.object.label,
      },
      at: link.expires_at,
      amount: null,
      currency: null,
      link: link.id,
    });
  }

  // Soonest first; an item with no moment last; then a fixed order.
  items.sort((a, b) => {
    if (a.at !== b.at) {
      if (a.at === null) return 1;
      if (b.at === null) return -1;
      return a.at < b.at ? -1 : 1;
    }
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  });
  return { days, items };
}
