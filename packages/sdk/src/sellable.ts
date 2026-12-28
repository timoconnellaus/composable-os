// The `sellable` behaviour (stage 27, ADR 0435): an object's records can be put on an order. The
// host reads the price from the record, refuses a line outside the sale window or over the most
// one order may hold, and, when the order is first paid, creates what a paid line grants (a
// ticket per place) in the batch that marks it paid. Its declaration, its manifest schema and its
// contract checks live here; the host's side is packages/core/src/orders/ (sellable.ts, grants.ts).
import { z } from "zod";
import { customerWritable, spendsOnList } from "./allowance.ts";
import {
  buyingManifestShape,
  checkBuyingRules,
  type MemberPriceSpec,
  type PayWhatYouLikeSpec,
  type PeopleSpec,
  type PullOutSpec,
} from "./buying.ts";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";
import { moveOrigins, resolveFieldPath } from "./states.ts";

/**
 * Where a granted record's field gets its value, when the host creates it:
 *
 * - `item`: the record that was bought (a relation to this sellable object);
 * - `item.<field>`: a field of the record that was bought (its event, its name);
 * - `order`: the order's id (a text field);
 * - `order.person`: the buyer, a relation to a person (empty when the order belongs to no one
 *   yet, so the field cannot be required);
 * - `order.email`: the address the order was placed with;
 * - `line`: the order line's id (a text field);
 * - `line.title`: what the line was called when it was bought;
 * - `line.unitPrice`: what one cost, in the currency's major unit;
 * - `free`: true when nobody paid for it because its holder took it free, or it came with a plan
 *   (a true or false field, ADR 2471); false when it was bought;
 * - `code`: a long, random, unguessable code the host makes (a ticket's). A read-only text field;
 *   at most one per grant. The host keeps it unique across every granted record.
 */
export type GrantSource =
  | "item"
  | `item.${string}`
  | "order"
  | "order.person"
  | "order.email"
  | "line"
  | "line.title"
  | "line.unitPrice"
  | "free"
  | "code";

/**
 * What a paid line grants: one record of `object` for each unit bought (two tickets for a line
 * of two), created by the host, as the host, when the order is first paid (the move to `paid`,
 * or to `part_paid` for a deposit), in the same batch. No extension code runs.
 *
 * - `object` is another of this extension's objects. It declares `states`; its records start in
 *   the initial state.
 * - `set` names, for each field of the granted record the host fills, where its value comes from
 *   (see GrantSource). Every required field of the granted object must be set from a source that
 *   always has a value.
 * - `void` is the state the host moves what was granted to when the order is refunded in full, or
 *   cancelled after a deposit. Every state but `void` and the final ones needs a `host` move into
 *   it. A record already there, or in a final state, is left alone.
 */
export interface GrantSpec {
  object: string;
  set: Readonly<Record<string, GrantSource>>;
  void: string;
  /**
   * When what was granted is valid (stage 32b, ADR 0511): the host writes `from` (the moment it
   * is granted) and `until` (that moment plus `days` local days in the organisation's zone; for a
   * date field, the day before that, since a date includes its whole day), each a date or
   * datetime field of the granted object. `days` is `item.<number field>` of the record bought (a
   * class pack's "valid for 30 days"); empty there, `until` is left empty. A pass's expiry.
   *
   * `starts` (stage 182, ADR 2420) is `item.<select field>` with the options of HOLDER_STARTS, when
   * the days begin. Set, days are whole ones, the first counted, ending at midnight. `bought`: the
   * day it is granted, or the one its buyer picked, when `firstDay` (`item.<number field>`) says how
   * many days ahead they may. Any other leaves `from` empty: the granted object's
   * `allowance.holds.starts` starts it, and `until` is `startWithin` (`item.<number field>`) months
   * from now, the last moment it can start; empty there, whenever they like. Empty `starts`: from
   * the moment it is granted, to the same time of day `days` later.
   */
  valid?: {
    from?: string;
    until?: string;
    days?: `item.${string}`;
    starts?: `item.${string}`;
    startWithin?: `item.${string}`;
    firstDay?: `item.${string}`;
  };
}

/**
 * Something that can be bought (ADR 0435). An order line may point only at a record of an object
 * that declares it; the host prices the line from the record, so a caller never sends a price.
 * Only a shipped pack or the org's own extension may declare it: selling to the public is a
 * reviewed change, so a runtime extension that does is refused at check and install.
 *
 * - `price`: this object's currency (or number) field holding the price of one, in the currency's
 *   major unit. A record with no price cannot be bought.
 * - `currency`: what the price is in (ISO 4217). Left out, the price field's own currency, and
 *   with neither, the deployment's. A line priced in another currency than the deployment's is
 *   refused.
 * - `saleWindow`: the date or datetime fields saying when a record is on sale, from `from` and
 *   until `until` (a date: the whole day, in UTC). Empty values leave that end open. A line
 *   outside it is refused with `{ rule: "sale_window" }`.
 * - `maxPerOrder`: a number field holding the most of one record one order may hold. Empty means
 *   no limit beyond the host's own: 10 when the object grants, and never more than 100 grants
 *   on one order (the paid batch has a size). More is refused with `{ rule: "max_per_order" }`.
 * - `deposit`: paying by deposit (stage 25): the field holding the deposit for one, and the date
 *   field saying when the balance is due. A record offers a deposit when both have a value.
 * - `grants`: what a paid line grants (see GrantSpec).
 * - `tax`: tax at checkout (ADR 0479), see TaxSpec. A line is taxed only when this is declared and
 *   a human admin has turned tax on for the deployment.
 * - `recurring`: a plan, paid for every period (stage 32a, ADR 0485), see RecurringSpec. Its records
 *   are subscribed to, never put on an order: `price` is the price of one period. Not with
 *   `deposit`, `maxPerOrder` or `grants` (32b adds what a subscription grants).
 */
export interface SellableSpec {
  price: string;
  currency?: string;
  /** `membersFrom`: a date for people on a plan, who may buy from it before `from` (ADR 2430). */
  saleWindow?: { from?: string; until?: string; membersFrom?: string };
  maxPerOrder?: string;
  deposit?: { amount: string; balanceDue: string };
  grants?: GrantSpec;
  tax?: TaxSpec;
  recurring?: RecurringSpec;
  /**
   * A boolean field: while it is true on a record, a Person may buy it once, across every record
   * of this object with it true (an intro offer: one per Person, ADR 0512). The host holds it from
   * the order's start, uses it when the order is paid, and gives it back only when the order
   * expires or is cancelled unpaid; the database refuses a second hold, so two purchases at once
   * give one. Only a buyer who proved who they are buys it (a signed-in customer, or staff for a
   * Person): a guest who typed an address is refused (`rule: "once_per_person"`, `reason:
   * "sign_in"`). Such a line holds one, and an order at most one such line. Not on a plan.
   */
  onePerPerson?: string;
  /**
   * A number field, beside `onePerPerson`: so many whole months after one was started, the Person
   * may have another ("a two-week trial once every 12 months", stage 187, ADR 2471). Empty: once,
   * for good.
   */
  onceEvery?: string;
  /**
   * A paid line moves a record that already exists (stage 31a step 8, ADR 0560), see MovesSpec.
   * A record of such an object is bought once, when it is made: `order.startHeld` makes it in
   * `held` and starts its order in one batch. It is never put on `order.start`. Not with
   * `grants`, `deposit`, `recurring`, `onePerPerson`, `maxPerOrder` or `saleWindow`.
   */
  moves?: MovesSpec;
  /**
   * What kind of sale this is in the finance reports, and when its money is earned (stage 52,
   * ADR 0792), see FinanceSpec. Left out: category `other`, earned `at_sale`.
   */
  finance?: FinanceSpec;
  /**
   * The records are goods (stage 37, ADR 0682): things handed over or sent (a variant of an item
   * in a shop), see GoodsSpec. An order with goods needs a delivery (`delivery`), and each goods
   * line must be sold in the order's channel. Not with `deposit`, `recurring`, `moves` or
   * `delivery`.
   */
  goods?: GoodsSpec;
  /**
   * The records are ways of getting goods to the buyer (stage 37, ADR 0682): a delivery option,
   * see DeliverySpec. Never a line of `lines`: the buyer chooses one in `order.start`'s and
   * `order.quote`'s `delivery`, and the host prices it (ADR 0685). Not with `goods`, `deposit`,
   * `recurring`, `moves`, `onePerPerson` or `maxPerOrder` (one per order), nor beside `stock`.
   */
  delivery?: DeliverySpec;
  /** Whether what is sold is used in person or online (stage 171, ADR 2310), see UsedInSpec. */
  usedIn?: UsedInSpec;
  /** What it costs somebody on a plan (stage 183, ADR 2430), see MemberPriceSpec. */
  memberPrice?: MemberPriceSpec;
  /**
   * Whether one may cost nothing (stage 183, ADR 2431). Left out: an order that comes to nothing is
   * refused. `true`: one priced at 0 is ordered as any other and is paid the moment the buyer goes to
   * pay, with no payment. `members`: only when it is the member price that is 0. An order is free only
   * when every line on it may be; a discount never makes one free.
   */
  mayBeFree?: true | "members";
  /** The buyer says what they pay, at least so much (stage 183, ADR 2432), see PayWhatYouLikeSpec. */
  payWhatYouLike?: PayWhatYouLikeSpec;
  /** Who each one is for, and the most a person, a family and a group take (ADR 2433), see PeopleSpec. */
  people?: PeopleSpec;
  /** What giving one up gives back (stage 183, ADR 2434), see PullOutSpec. Needs `grants`. */
  pullOut?: PullOutSpec;
}

/**
 * Where what is bought is used (stage 171, ADR 2310). The phone app sells only what is used in
 * person, by card on the payment provider's page: the app stores let goods and services used
 * outside an app be paid for that way, and want anything used inside one sold through them.
 *
 * - `in_person`: every record is (a room, a class pass, a shirt).
 * - `online`: none is (a course, a video).
 * - `{ online: [...] }`: in person, but for a record one of these is true of: the first of the
 *   `first` paths with a value (a field, or through up to two relations) is among `in`.
 *
 * Left out: `online`, so nothing is sold in the app until its pack says it may be.
 */
export type UsedInSpec =
  | "in_person"
  | "online"
  | { online: readonly { first: readonly string[]; in: readonly (string | boolean)[] }[] };

/** Where goods are sold (stage 37 decision 3, ADR 0682): a select field holds one of these. */
export const SOLD_IN = ["online", "in_person", "both"] as const;
export type SoldIn = (typeof SOLD_IN)[number];

/** How a delivery option gets goods to the buyer (ADR 0682). */
export const DELIVERY_KINDS = ["post", "collect", "here"] as const;
export type DeliveryKind = (typeof DELIVERY_KINDS)[number];

/**
 * Goods (ADR 0682). Every order with goods has a channel the host works out, never the caller's:
 * a `post` or `collect` delivery is `online`, a `here` delivery ("take it now") is `in_person`.
 *
 * - `soldIn`: where a record is sold: a select field whose values are among `online`,
 *   `in_person` and `both`, of this object or through up to two relations (`item.whereSold`: a
 *   variant is sold where its item is). Left out or empty: both. A line not sold in the order's
 *   channel is refused (`rule: "not_sold_here"`), on every path.
 */
export interface GoodsSpec {
  soldIn?: string;
}

/**
 * A delivery option (ADR 0682, priced by ADR 0685). A record is one way of getting an order's
 * goods to the buyer; its object is sellable, so it has a price (which may be 0), a tax code and
 * what a paid line grants (a shipment to pack, for `post` and `collect`; nothing is granted for a
 * `here` record).
 *
 * - `kind`: a select field whose values are among `post` (an address is needed, in one of the
 *   option's countries), `collect` (at a place the record says; no address) and `here` (take it
 *   now, in person; no address).
 * - `freeOver`: a currency or number field: when the goods on the order cost at least this
 *   (before the delivery), the delivery costs nothing. Empty: never free.
 * - `countries`: a text field: the two-letter country codes (ISO 3166-1) a `post` record posts
 *   to, separated by commas or spaces; or `*`, everywhere no other post option of the object
 *   names. Empty: it posts nowhere yet.
 * - `active`: a boolean field: a record with it off cannot be chosen.
 */
export interface DeliverySpec {
  kind: string;
  freeOver?: string;
  countries?: string;
  active?: string;
}

/** How a sale's money is earned (ADR 0792), as the Unearned report reads it. */
export const EARNED = ["at_sale", "over_period", "per_use", "at_date"] as const;
export type Earned = (typeof EARNED)[number];

/**
 * What kind of sale a sellable object is in the finance reports (stage 52, ADR 0792). It only
 * labels the object's own sales: it prices nothing, grants nothing and moves no money. Which way
 * the books treat a sale is the business's accountant's call; this says what the reports show.
 *
 * - `category`: the kind of sale its lines are counted under in Sales, Tax, Refunds and the book
 *   entries' `sales:<key>` and `refunds:<key>` headings. `key` is stable (lower case, digits and
 *   `_`); `label` is what the reports call it until an admin renames it. Two objects with the same
 *   key are one category, so this extension gives them one label.
 * - `earned`: when the money is earned, for the Unearned report (cash is counted when it moved,
 *   whatever this says):
 *   - `at_sale`: when it is paid (a course, goods);
 *   - `over_period`: day by day over the order's period, from its start to its end (a plan's
 *     paid period); only on a plan (`recurring`);
 *   - `per_use`: as the uses of what a paid line grants are spent, the rest when it expires (a
 *     class pass); only when `grants` grants an object that holds uses (`allowance.holds`);
 *   - `at_date`: on the date in `at` (an event's start).
 * - `at`: with `at_date`, a date or datetime field of this object, or `<relation>.<field>` through
 *   up to two relations (`event.startsAt`, `class.startsAt`).
 *
 * A line whose object issues stored value or a voucher (stage 34) is held for customers, not a
 * sale, whatever it declares.
 */
export interface FinanceSpec {
  category?: { key: string; label: string };
  earned?: Earned;
  at?: string;
}

/** What `sellable.finance` comes to when it, or a part of it, is left out (ADR 0792). */
export const FINANCE_DEFAULTS = {
  category: { key: "other", label: "Other" },
  earned: "at_sale",
} as const satisfies Required<Omit<FinanceSpec, "at">>;

/** A sellable object's finance declaration with its defaults filled (ADR 0792). */
export function sellableFinance(finance: FinanceSpec | undefined): {
  category: { key: string; label: string };
  earned: Earned;
  at?: string;
} {
  return {
    category: finance?.category ?? FINANCE_DEFAULTS.category,
    earned: finance?.earned ?? FINANCE_DEFAULTS.earned,
    ...(finance?.at !== undefined ? { at: finance.at } : {}),
  };
}

/**
 * What an order does to the record it was started for (ADR 0560): a drop-in booking held while
 * its order is unpaid. The host makes every move, as the host, in the batch that moves the order.
 *
 * - `held`: the state `order.startHeld` makes the record in (`states.create.in` lets the host,
 *   and only the host, create it there). A capacity claimant holds its place in it.
 * - `paid`: the order is paid: the record moves `held` -> `paid`.
 * - `expired`: the order expired or was cancelled unpaid: `held` -> `expired`, a final state.
 *   A record that leaves `held` any other way (a class the gym cancels) cancels its unpaid order.
 * - `refund`: states that give the money back. A record whose order is paid entering one of them
 *   queues the order's refund for a person with `orders:refund` to approve (never an AI).
 * - `price`: where the price of one is read when the record is made: a number field through up
 *   to two relations (`class.classType.dropInPrice`), else the extension's number setting. The
 *   host writes it into the read-only `price` field, and the order's line is priced from it.
 * - `title`: the order line's title, a text field through up to two relations (`class.title`).
 * - `order`: a read-only text field the host writes the order's id into.
 * - `guest`: a buyer who is not signed in is matched to no Person before payment: their record is
 *   held with its customer field empty (so it is no one's, blocks no one's own, and tells the
 *   buyer nothing about who has that address), and is given its Person when the payment is
 *   verified, by the rule a guest's order uses. The customer field must not be `required`; the
 *   host keeps it set in every state but `held`. Without it, a guest cannot buy the object.
 * - `hold`: a number setting of the extension: the minutes the record is held while it is paid for
 *   (stage 171). Left out or empty: as long as any unpaid order lasts (Settings, Orders).
 * - `paidAt`: a read-only datetime field the host writes the moment of the payment into.
 * - `tool`: what the extension's own tool may send `order.startHeld` for a customer besides the
 *   fields they write (stage 171): `price`, the price of one, which the tool works out where no
 *   path says it (a room's price by length and time), and `sets`, fields of the record that a
 *   customer reads and only a tool sets. Nobody else's call may send either.
 * - `holdCap`: a number setting of the extension: the percent of the claimed record's places that
 *   unpaid guest holds may take at once (at least one). Over it a guest is told to try again soon.
 */
export interface MovesSpec {
  held: string;
  paid: string;
  expired: string;
  refund?: readonly string[];
  price?: { field?: string; setting?: string };
  title?: string;
  order?: string;
  guest?: boolean;
  holdCap?: { setting: string };
  hold?: { setting: string };
  paidAt?: string;
  tool?: { price?: boolean; sets?: readonly string[] };
}

/**
 * How a plan recurs (ADR 0485). The payment provider charges every `interval` on its own schedule;
 * the host learns of each paid period from its verified events and writes a paid order for it.
 *
 * - `interval`: `week`, `month` or `year`.
 * - `trialDays`: a number field of the plan holding the days of a free first period (the card is
 *   taken at the start, the first charge is when it ends). Empty or zero: no trial.
 */
export interface RecurringSpec {
  interval: "week" | "month" | "year";
  trialDays?: string;
  /**
   * What a subscription to the plan grants (stage 32b, ADR 0510): one record of `object` for the
   * subscription's holder, made by the host when the provider first reports it running, then kept
   * in step with it, as the host, in each verified event's batch: its state follows the
   * subscription's (`states` maps each of the host's subscription states to one of the granted
   * object's), and `until` is when it stops giving (the end of its last period when it is set to
   * end, 30 days of failing while past due, the moment it ended). No extension code runs.
   *
   * - `object`: another of this extension's objects, declaring `states`.
   * - `set`: fields filled once, when it is granted: `item` (a relation to the plan),
   *   `item.<field>` (the plan's terms as they are at the start: its uses, its class types),
   *   `subscription` (a text field, the subscription's id), `subscription.holder` and
   *   `subscription.payer` (relations to person). The holder always has a value.
   * - `from`, `until`: datetime fields the host keeps.
   * - `states`: the granted object's state for each subscription state that grants
   *   (`trialing`, `active`, `past_due`, `unpaid`, `paused`, `ended`); `ended`'s is final.
   *
   * Not the `recurring` behaviour (a weekly timetable rule, ADR 0500): this is the plan's own
   * `sellable.recurring`, and its `grants` is what the subscription gives while it runs.
   */
  grants?: RecurringGrantSpec;
  /**
   * Whether staff may pause a subscription to the plan (stage 32b, decision 10, ADR 0531), and
   * for how long: `minDays` and `maxDays` name number fields of the plan holding the shortest and
   * longest pause the company allows (empty: 1 day, and 366 days, the most the host asks the
   * provider for). Left out, a subscription to the plan is never paused. Staff pause, with
   * `subscriptions:manage`, as a person, and members where `pausing` says so; while paused the price
   * is not charged, and nothing is granted or spent.
   */
  pause?: { minDays?: string; maxDays?: string };
  /**
   * A cooling-off period (stage 44 step 7, decision 11, ADR 0647): `setting` names a number setting
   * of this extension holding whole days (0: off), which a person changes (`personApproves`),
   * between 0 and `MAX_COOLING_OFF_DAYS`. A new member (a subscription started here without a
   * continuation offer) may end their subscription within that many days of the provider-confirmed
   * start, counted in the business's time zone to the end of the last day, for a full refund of
   * what they paid; each refund waits for a person with `orders:refund` (ADR 0429). Once per
   * holder. The days in force when a subscription started are kept with it: a setting shortened
   * later never shortens that member's window. What any law requires is the business's to
   * confirm; the platform only holds the number.
   */
  coolingOff?: { setting: string };
  /**
   * The plan's prices (stage 151, ADR 2110): another object of this extension, each record one
   * price of one plan: how much, how often it is paid and how long it lasts. With it, the plan's
   * own `sellable.price` is only what an older plan had: the upgrade gives each plan that has one
   * and no price record one record of that amount every `interval`, once, and nothing reads the
   * field after. See PlanPricesSpec.
   */
  prices?: PlanPricesSpec;
  /**
   * The day everybody pays (stage 151, ADR 2112): the extension's settings for the whole business
   * and, optionally, the plan's own fields that take their place. See PlanPayDaySpec.
   */
  payDay?: PlanPayDaySpec;
  /**
   * What happens to a subscription when its holder gets too old for the plan (stage 163, ADR 2233).
   * See PlanTooOldSpec. The plan declares `ages`.
   */
  tooOld?: PlanTooOldSpec;
  /**
   * What someone pays once, on joining (stage 160, ADR 2200): another object of this extension,
   * each record one fee of one plan. The host adds them to the first payment, each as its own
   * line, and never to somebody who already holds a plan of this object. See JoiningFeesSpec.
   */
  joiningFees?: JoiningFeesSpec;
  /**
   * What leaving takes (stage 161, ADR 2210): notice, what leaving inside a contract costs and the
   * reasons that make it free, on each plan, and the settings for the whole business. Kept on a
   * subscription when it starts, so changing the plan later changes nobody. See PlanLeavingSpec.
   */
  leaving?: PlanLeavingSpec;
  /**
   * What pausing takes (stage 162, ADR 2220): who may start a pause, how long, how much of a year,
   * notice, a fee and what it does to a contract, on each plan; and the business's own list of special
   * reasons. Kept on a subscription when it starts. Needs `pause`. See PlanPausingSpec.
   */
  pausing?: PlanPausingSpec;
}

/**
 * Where a plan says what pausing takes (ADR 2220). `plan` names fields of the plan:
 *
 * - `who`: a select of exactly PAUSE_WHO. Empty: staff only, by `pause`'s shortest and longest in days,
 *   free, and none of the rest is read.
 * - `unit`: a select of exactly PAUSE_UNITS, what every length here is counted in (empty: weeks).
 * - `min`, `max`, `step`: numbers: the shortest, the longest, and the steps between them (empty: any
 *   day between, and whole weeks or months are what is offered).
 * - `mostIn`: a select of exactly PAUSE_MOST_IN; `most`: a number, the longest in one of them all
 *   together; `times`: a number, how many. Empty: no limit.
 * - `notice`: a number, days. Empty: none.
 * - `fee`: a select of exactly PAUSE_FEES; `amount`: a number or currency field, for `once`, `week` and
 *   `month`; `share`: a number, the percentage of the price, for `share`. Empty: free.
 * - `starts`: a select of exactly PAUSE_STARTS: any day, or payment days only.
 * - `firstUnit`: a select of exactly PAUSE_FIRST, and `first`, a number: no pause in the first weeks or
 *   months, or while the contract runs. Empty: from the start.
 * - `adds`: a boolean: the days paused are added to the end of the contract.
 *
 * `reasons` names another of the extension's objects, one record for each special reason: `name` a
 * required text, `longest` a number of `unit` (a select of exactly PAUSE_UNITS; empty: no set end),
 * `free` and `proof` booleans, and `order` an optional number. A price may have a longest and a
 * yearly limit of its own: PlanPricesSpec's `pause`.
 */
export interface PlanPausingSpec {
  plan: {
    who: string;
    unit: string;
    min: string;
    max: string;
    step: string;
    mostIn: string;
    most: string;
    times: string;
    notice: string;
    fee: string;
    amount: string;
    share: string;
    starts: string;
    firstUnit: string;
    first: string;
    adds: string;
  };
  reasons?: {
    object: string;
    name: string;
    longest: string;
    unit: string;
    free: string;
    proof: string;
    order?: string;
  };
}
/** Who starts a pause: members themselves, staff once a member asks, or only for a special reason. */
export const PAUSE_WHO = ["members", "ask", "special"] as const;
export const PAUSE_UNITS = ["weeks", "months"] as const;
/** The most is counted in a calendar year, or in any 12 months. */
export const PAUSE_MOST_IN = ["year", "rolling"] as const;
export const PAUSE_FEES = ["free", "once", "week", "month", "share"] as const;
export const PAUSE_STARTS = ["any", "payment"] as const;
export const PAUSE_FIRST = ["weeks", "months", "contract"] as const;
/** A price's own pausing: as the plan says, its own longest and most, or none. */
export const PAUSE_PRICE = ["same", "own", "none"] as const;

/**
 * Where a plan says what leaving takes (ADR 2210). `settings` names settings of the extension:
 *
 * - `on`: a boolean a person approves, off to begin with: while it is off nobody who joins is asked
 *   for notice or a leaving fee. Whether a law allows either is for the business's lawyer.
 * - `tellDays`: a number, the days before a contract ends that a member is told (0: not told).
 * - `startWithin`: a number, how many days after joining somebody may choose to start (0: today only).
 *
 * `plan` names fields of the plan:
 *
 * - `noticeCount`, `noticeUnit`: a number and a select of exactly LEAVING_NOTICE_UNITS. Empty: none.
 * - `early`: a select of exactly LEAVING_EARLY, for leaving before the contract ends: only staff end
 *   it, a set `amount` (a price's own `leaveAmount` first), a `share` of what is left, in percent, or
 *   free. Never more than what is left. Empty: nothing is asked.
 * - `reasons`: a text field, the reasons that make it free, one a line or with commas between.
 */
export interface PlanLeavingSpec {
  settings: { on: string; tellDays: string; startWithin?: string };
  plan: {
    noticeCount: string;
    noticeUnit: string;
    early: string;
    amount: string;
    share: string;
    reasons: string;
  };
}
/** What notice is counted in; `payments`: that many more payments. */
export const LEAVING_NOTICE_UNITS = ["days", "weeks", "months", "payments"] as const;
/** What leaving inside a contract takes. */
export const LEAVING_EARLY = ["staff", "amount", "share", "free"] as const;

/**
 * Where a plan's joining fees are (ADR 2200). Every value names a field of `object`:
 *
 * - `plan`: a required relation to the plan.
 * - `price`: optional, a relation to one of the plan's prices (`recurring.prices`): the fee is
 *   charged at that price only. Empty: at every price of the plan.
 * - `name`: a required text field, what the buyer reads.
 * - `amount`: a required number or currency field, in the major unit; more than 0.
 * - `order`: optional, a number: the order fees are listed in.
 * - `kept`: optional, a boolean: not given back when a new member leaves in the cooling-off days
 *   (ADR 2214).
 */
export interface JoiningFeesSpec {
  object: string;
  plan: string;
  price?: string;
  name: string;
  amount: string;
  order?: string;
  kept?: string;
}

/** How often a plan's price is paid: by the week, month or year, or `once`, upfront. */
export const PLAN_PRICE_UNITS = ["week", "month", "year", "once"] as const;
/** What a price's length is counted in; `none`: no contract. */
export const PLAN_PRICE_LENGTHS = ["none", "weeks", "months", "payments"] as const;
/** The most periods of its unit one payment may cover (Stripe's: up to 3 years). */
export const PLAN_PRICE_MAX_COUNT: Readonly<Record<"week" | "month" | "year", number>> = {
  week: 52,
  month: 36,
  year: 3,
};

/**
 * Where a plan's prices are (ADR 2110). Every value names a field of `object`:
 *
 * - `plan`: a required relation to the plan.
 * - `amount`: a required number or currency field, in the major unit; 0 is a price.
 * - `unit`: a required select of exactly PLAN_PRICE_UNITS; `count`: a number, how many of the unit
 *   one payment covers (empty: 1; not read for `once`).
 * - `lengthUnit`: a select of exactly PLAN_PRICE_LENGTHS (empty: none), and `length`, a number: how
 *   long the price lasts. A price paid `once` needs one, in weeks or months.
 * - `next`: optional, a relation to the price it moves to when its length is over.
 * - `after`: optional, a relation to the price somebody moves to when they stop being who this one is
 *   for (`whoCan`, stage 170): empty, the plan's usual one.
 * - `shown`: optional, a select with the value `shown`: any other is a price only staff see and sell.
 *   The object's own `public` must leave the others out: a customer buys only what they may read.
 * - `order`: optional, a number: the order prices are listed in.
 * - `saleWindow`: optional date or datetime fields: on sale from and until.
 * - `contract`: optional, a boolean read when the price has a `next`: its length is a contract, not a
 *   short way in (ADR 2211). A price with no `next` and a length always is one.
 * - `stops`: optional, a boolean: the subscription ends by itself when the length is over.
 * - `leaveAmount`: optional, a number or currency: this price's own set amount for leaving early.
 * - `pause`: optional (ADR 2220): `rule`, a select of exactly PAUSE_PRICE (empty: same), and for `own`
 *   the numbers `max` and `most` in the plan's unit and `amount`, a number or currency, its own fee.
 *   One left empty is the plan's.
 */
export interface PlanPricesSpec {
  object: string;
  plan: string;
  amount: string;
  unit: string;
  count: string;
  lengthUnit: string;
  length: string;
  next?: string;
  after?: string;
  shown?: string;
  order?: string;
  saleWindow?: { from?: string; until?: string };
  contract?: string;
  stops?: string;
  leaveAmount?: string;
  pause?: { rule: string; max: string; most: string; amount: string };
}

/**
 * One payment day for everybody (ADR 2112). `day` is a select of `joined` and `shared`; when it is
 * `shared`, a price paid by the week is charged on `weekday` (a select of "1" Monday to "7" Sunday)
 * and one paid by the month or year on `date` (a number, 1 to 28); the one left empty is the day
 * each joined. `first`: a select of `days` (the days until the first shared day, by the day) and
 * `full` (a whole payment for them). `settings` names settings of the extension; `plan` names
 * fields of the plan, which take the settings' place for a plan whose `day` is filled.
 */
export interface PlanPayDaySpec {
  settings: PlanPayDayFields;
  plan?: PlanPayDayFields;
}
export interface PlanPayDayFields {
  day: string;
  weekday: string;
  date: string;
  first: string;
}

/**
 * What happens on the birthday someone gets too old for a plan (ADR 2233), by the plan's own fields:
 * `what`, a select of exactly `PLAN_TOO_OLD` (empty: as Settings, Ages and families, says);
 * `plan`, a relation to the plan object, the plan they move to; `price`, a relation to its prices'
 * object, the price they pay from then (empty: that plan's only one). The host tells the family
 * before, with the day and the price, and does it.
 */
export interface PlanTooOldSpec {
  what: string;
  plan: string;
  price?: string;
}
/** Move them to a plan, end the plan, or ask the family. */
export const PLAN_TOO_OLD = ["move", "end", "ask"] as const;

/** The longest cooling-off period the host keeps (days); a longer setting reads as this. */
export const MAX_COOLING_OFF_DAYS = 90;

/** Where a field of what a subscription grants gets its value (see RecurringSpec.grants). */
export type RecurringGrantSource =
  | "item"
  | `item.${string}`
  | "subscription"
  | "subscription.holder"
  | "subscription.payer";

/** The host's subscription states a grant follows (ADR 0485). */
export const SUBSCRIPTION_GRANT_STATES = [
  "trialing",
  "active",
  "past_due",
  "unpaid",
  "paused",
  "ended",
] as const;
export type SubscriptionGrantState = (typeof SUBSCRIPTION_GRANT_STATES)[number];

export interface RecurringGrantSpec {
  object: string;
  set: Readonly<Record<string, RecurringGrantSource>>;
  from?: string;
  until?: string;
  states: Readonly<Record<SubscriptionGrantState, string>>;
  /**
   * A relation field of the plan to several things for sale that grant something (a pass type):
   * given free with it, in the same batch, as buying one would have (a first one to one with a
   * membership, stage 187, ADR 2474). Each once a person, so joining again gives no second.
   */
  also?: string;
}

/**
 * How the payment provider taxes a line of this object (ADR 0479). Prices stay what the buyer
 * pays: the provider works the tax out inside them.
 *
 * - `code`: the provider's product tax code (Stripe's list: `txcd_` and eight digits). A human
 *   admin may override it per object in Settings → Orders.
 * - `place`: for admission to an in-person event, where it is held, so the provider taxes it
 *   there and not where the buyer lives. Text fields of this object, or of the record its
 *   relation `via` points at (a ticket type's event): `country` (two letters, ISO 3166-1) and,
 *   when given, `region`, `postcode`, `city` and `line1`.
 */
export interface TaxSpec {
  code: string;
  place?: {
    via?: string;
    country: string;
    region?: string;
    postcode?: string;
    city?: string;
    line1?: string;
  };
}

/** A product tax code as Stripe's list has them. */
export const TAX_CODE_PATTERN = /^txcd_\d{8}$/;

const fieldName = z.string().max(40);

export const GRANT_SOURCES = [
  "item",
  "order",
  "order.person",
  "order.email",
  "line",
  "line.title",
  "line.unitPrice",
  "free",
  "code",
] as const;

const itemSource = z
  .string()
  .regex(/^item\.[a-z][a-zA-Z0-9]{0,39}$/, "item.<field>") as z.ZodType<`item.${string}`>;

const payDayFields = z
  .object({ day: fieldName, weekday: fieldName, date: fieldName, first: fieldName })
  .strict();

const recurringGrantSource = z.union([
  z.enum(["item", "subscription", "subscription.holder", "subscription.payer"]),
  itemSource,
]);

const grantSource = z.union([
  z.enum(GRANT_SOURCES),
  z.string().regex(/^item\.[a-z][a-zA-Z0-9]{0,39}$/, "Use item, item.<field>, order, line or code"),
]);

export const sellableManifestSchema = z
  .object({
    price: fieldName,
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    saleWindow: z
      .object({
        from: fieldName.optional(),
        until: fieldName.optional(),
        membersFrom: fieldName.optional(),
      })
      .strict()
      .optional(),
    maxPerOrder: fieldName.optional(),
    deposit: z
      .object({ amount: fieldName.optional(), balanceDue: fieldName.optional() })
      .strict()
      .optional(),
    grants: z
      .object({
        object: z.string().max(40),
        set: z.record(fieldName, grantSource),
        void: z.string().min(1).max(100),
        valid: z
          .object({
            from: fieldName.optional(),
            until: fieldName.optional(),
            days: itemSource.optional(),
            starts: itemSource.optional(),
            startWithin: itemSource.optional(),
            firstDay: itemSource.optional(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    onePerPerson: fieldName.optional(),
    onceEvery: fieldName.optional(),
    ...buyingManifestShape,
    usedIn: z
      .union([
        z.enum(["in_person", "online"]),
        z
          .object({
            online: z
              .array(
                z
                  .object({
                    first: z.array(z.string().min(1).max(130)).min(1).max(4),
                    in: z
                      .array(z.union([z.string().max(100), z.boolean()]))
                      .min(1)
                      .max(20),
                  })
                  .strict(),
              )
              .min(1)
              .max(6),
          })
          .strict(),
      ])
      .optional(),
    moves: z
      .object({
        held: z.string().min(1).max(100),
        paid: z.string().min(1).max(100),
        expired: z.string().min(1).max(100),
        refund: z.array(z.string().min(1).max(100)).max(20).optional(),
        price: z
          .object({ field: z.string().max(130).optional(), setting: fieldName.optional() })
          .strict()
          .optional(),
        title: z.string().max(130).optional(),
        order: fieldName.optional(),
        guest: z.boolean().optional(),
        holdCap: z.object({ setting: fieldName }).strict().optional(),
        hold: z.object({ setting: fieldName }).strict().optional(),
        paidAt: fieldName.optional(),
        tool: z
          .object({ price: z.boolean().optional(), sets: z.array(fieldName).max(20).optional() })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    tax: z
      .object({
        code: z.string().regex(TAX_CODE_PATTERN, "A product tax code: txcd_ and eight digits"),
        place: z
          .object({
            via: fieldName.optional(),
            country: fieldName,
            region: fieldName.optional(),
            postcode: fieldName.optional(),
            city: fieldName.optional(),
            line1: fieldName.optional(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    recurring: z
      .object({
        interval: z.enum(["week", "month", "year"]),
        trialDays: fieldName.optional(),
        pause: z
          .object({ minDays: fieldName.optional(), maxDays: fieldName.optional() })
          .strict()
          .optional(),
        coolingOff: z.object({ setting: fieldName }).strict().optional(),
        prices: z
          .object({
            object: z.string().max(40),
            plan: fieldName,
            amount: fieldName,
            unit: fieldName,
            count: fieldName,
            lengthUnit: fieldName,
            length: fieldName,
            next: fieldName.optional(),
            after: fieldName.optional(),
            shown: fieldName.optional(),
            order: fieldName.optional(),
            saleWindow: z
              .object({ from: fieldName.optional(), until: fieldName.optional() })
              .strict()
              .optional(),
            contract: fieldName.optional(),
            stops: fieldName.optional(),
            leaveAmount: fieldName.optional(),
            pause: z
              .object({ rule: fieldName, max: fieldName, most: fieldName, amount: fieldName })
              .strict()
              .optional(),
          })
          .strict()
          .optional(),
        leaving: z
          .object({
            settings: z
              .object({ on: fieldName, tellDays: fieldName, startWithin: fieldName.optional() })
              .strict(),
            plan: z
              .object({
                noticeCount: fieldName,
                noticeUnit: fieldName,
                early: fieldName,
                amount: fieldName,
                share: fieldName,
                reasons: fieldName,
              })
              .strict(),
          })
          .strict()
          .optional(),
        pausing: z
          .object({
            plan: z
              .object({
                who: fieldName,
                unit: fieldName,
                min: fieldName,
                max: fieldName,
                step: fieldName,
                mostIn: fieldName,
                most: fieldName,
                times: fieldName,
                notice: fieldName,
                fee: fieldName,
                amount: fieldName,
                share: fieldName,
                starts: fieldName,
                firstUnit: fieldName,
                first: fieldName,
                adds: fieldName,
              })
              .strict(),
            reasons: z
              .object({
                object: z.string().max(40),
                name: fieldName,
                longest: fieldName,
                unit: fieldName,
                free: fieldName,
                proof: fieldName,
                order: fieldName.optional(),
              })
              .strict()
              .optional(),
          })
          .strict()
          .optional(),
        joiningFees: z
          .object({
            object: z.string().max(40),
            plan: fieldName,
            price: fieldName.optional(),
            name: fieldName,
            amount: fieldName,
            order: fieldName.optional(),
            kept: fieldName.optional(),
          })
          .strict()
          .optional(),
        payDay: z
          .object({ settings: payDayFields, plan: payDayFields.optional() })
          .strict()
          .optional(),
        tooOld: z
          .object({ what: fieldName, plan: fieldName, price: fieldName.optional() })
          .strict()
          .optional(),
        grants: z
          .object({
            object: z.string().max(40),
            set: z.record(fieldName, recurringGrantSource),
            from: fieldName.optional(),
            until: fieldName.optional(),
            states: z
              .object({
                trialing: z.string().min(1).max(100),
                active: z.string().min(1).max(100),
                past_due: z.string().min(1).max(100),
                unpaid: z.string().min(1).max(100),
                paused: z.string().min(1).max(100),
                ended: z.string().min(1).max(100),
              })
              .strict(),
            also: fieldName.optional(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    finance: z
      .object({
        category: z
          .object({
            key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, "Lower case letters, digits and _"),
            label: z.string().min(1).max(60),
          })
          .strict()
          .optional(),
        earned: z.enum(EARNED).optional(),
        at: z.string().max(130).optional(),
      })
      .strict()
      .optional(),
    goods: z
      .object({ soldIn: z.string().max(130).optional() })
      .strict()
      .optional(),
    delivery: z
      .object({
        kind: fieldName,
        freeOver: fieldName.optional(),
        countries: fieldName.optional(),
        active: fieldName.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type SellableManifest = z.infer<typeof sellableManifestSchema>;

const NUMERIC = new Set(["number", "currency"]);
const DATES = new Set(["date", "datetime"]);
const TEXT = new Set(["text"]);

/** Reports problems with `objects.<name>.sellable` through `contract`. */
export function checkObjectSellable(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const sellable = object.sellable;
  if (!sellable) return;
  const path = `objects.${name}.sellable`;
  const fieldOf = (local: string): FieldManifest | undefined =>
    Object.hasOwn(object.fields, local) ? object.fields[local] : undefined;
  const single = (local: string, types: Set<string>) => {
    const field = fieldOf(local);
    return field !== undefined && types.has(field.type) && !field.many;
  };

  if (!single(sellable.price, NUMERIC)) {
    contract(`${path}.price`, `"${sellable.price}" must be a currency or number field of ${name}`);
  } else {
    const own = fieldOf(sellable.price)?.currency;
    if (sellable.currency && own && own !== sellable.currency) {
      contract(
        `${path}.currency`,
        `The price field is in ${own}; currency says ${sellable.currency}. Declare one`,
      );
    }
  }
  if (sellable.saleWindow) {
    const { from, until, membersFrom } = sellable.saleWindow;
    if (from === undefined && until === undefined) {
      contract(`${path}.saleWindow`, "A sale window names its from field, its until field or both");
    }
    for (const [key, local] of [
      ["from", from],
      ["until", until],
      ["membersFrom", membersFrom],
    ] as const) {
      if (local !== undefined && !single(local, DATES)) {
        contract(
          `${path}.saleWindow.${key}`,
          `"${local}" must be a date or datetime field of ${name}`,
        );
      }
    }
  }
  if (sellable.recurring) {
    // A plan is subscribed to, not put on an order (ADR 0485).
    for (const key of ["deposit", "maxPerOrder", "grants"] as const) {
      if (sellable[key] !== undefined) {
        contract(
          `${path}.${key}`,
          `A recurring plan has no ${key}: it is subscribed to, one at a time`,
        );
      }
    }
    const trial = sellable.recurring.trialDays;
    if (trial !== undefined && !single(trial, new Set(["number"]))) {
      contract(`${path}.recurring.trialDays`, `"${trial}" must be a number field of ${name}`);
    }
    for (const key of ["minDays", "maxDays"] as const) {
      const days = sellable.recurring.pause?.[key];
      if (days !== undefined && !single(days, new Set(["number"]))) {
        contract(`${path}.recurring.pause.${key}`, `"${days}" must be a number field of ${name}`);
      }
    }
    const coolingOff = sellable.recurring.coolingOff;
    if (coolingOff) {
      const settings = m.settings ?? {};
      const setting = Object.hasOwn(settings, coolingOff.setting)
        ? settings[coolingOff.setting]
        : undefined;
      const at = `${path}.recurring.coolingOff.setting`;
      if (setting?.type !== "number") {
        contract(at, `"${coolingOff.setting}" must be a number setting of ${m.id}`);
      } else if (setting.personApproves !== true) {
        // Refunds follow from it: a person's to change, never an AI's (decision 11).
        contract(
          at,
          `"${coolingOff.setting}" must be a setting a person approves (personApproves): the cooling-off days are never an AI's to change`,
        );
      } else if (
        setting.min === undefined ||
        setting.min < 0 ||
        setting.max === undefined ||
        setting.max > MAX_COOLING_OFF_DAYS ||
        (typeof setting.default === "number" && setting.default !== 0)
      ) {
        contract(
          at,
          `"${coolingOff.setting}" must be bounded from 0 to at most ${MAX_COOLING_OFF_DAYS} days, and off (0 or no default) until a person sets it`,
        );
      }
    }
    if (sellable.onePerPerson !== undefined) {
      contract(
        `${path}.onePerPerson`,
        "A plan's trial is already one per person (ADR 0489); onePerPerson is for things bought once",
      );
    }
    if (sellable.recurring.prices) {
      checkPlanPrices(
        m,
        name,
        object,
        sellable.recurring.prices,
        `${path}.recurring.prices`,
        contract,
      );
    }
    if (sellable.recurring.joiningFees) {
      checkJoiningFees(m, name, object, sellable.recurring, `${path}.recurring`, contract);
    }
    if (sellable.recurring.leaving) {
      checkLeaving(
        m,
        object,
        name,
        sellable.recurring.leaving,
        `${path}.recurring.leaving`,
        contract,
      );
    }
    if (sellable.recurring.pausing) {
      checkPausing(m, object, name, sellable.recurring, `${path}.recurring`, contract);
    }
    if (sellable.recurring.payDay) {
      checkPayDay(m, object, name, sellable.recurring.payDay, `${path}.recurring.payDay`, contract);
    }
    if (sellable.recurring.tooOld) {
      checkTooOld(m, object, name, sellable.recurring, `${path}.recurring.tooOld`, contract);
    }
    if (sellable.recurring.grants) {
      checkRecurringGrants(
        m,
        name,
        object,
        sellable.recurring.grants,
        `${path}.recurring.grants`,
        contract,
      );
    }
  }
  if (sellable.onePerPerson !== undefined && !single(sellable.onePerPerson, new Set(["boolean"]))) {
    contract(
      `${path}.onePerPerson`,
      `"${sellable.onePerPerson}" must be a boolean field of ${name}`,
    );
  }
  if (sellable.onceEvery !== undefined) {
    if (sellable.onePerPerson === undefined) {
      contract(`${path}.onceEvery`, "onceEvery says when onePerPerson lets them have another");
    }
    if (!single(sellable.onceEvery, new Set(["number"]))) {
      contract(`${path}.onceEvery`, `"${sellable.onceEvery}" must be a number field of ${name}`);
    }
  }
  if (sellable.maxPerOrder !== undefined && !single(sellable.maxPerOrder, new Set(["number"]))) {
    contract(`${path}.maxPerOrder`, `"${sellable.maxPerOrder}" must be a number field of ${name}`);
  }
  if (sellable.deposit) {
    const { amount, balanceDue } = sellable.deposit;
    if (amount === undefined || balanceDue === undefined) {
      contract(
        `${path}.deposit`,
        "A deposit names both fields: amount (the deposit for one) and balanceDue (when the rest is due)",
      );
    }
    if (amount !== undefined && !single(amount, NUMERIC)) {
      contract(
        `${path}.deposit.amount`,
        `"${amount}" must be a currency or number field of ${name}`,
      );
    }
    if (balanceDue !== undefined && !single(balanceDue, DATES)) {
      contract(
        `${path}.deposit.balanceDue`,
        `"${balanceDue}" must be a date or datetime field of ${name}`,
      );
    }
  }
  if (sellable.grants) checkGrants(m, name, object, sellable.grants, `${path}.grants`, contract);
  if (sellable.moves) checkMoves(m, name, object, sellable.moves, `${path}.moves`, contract);
  if (typeof sellable.usedIn === "object") {
    for (const [i, clause] of sellable.usedIn.online.entries()) {
      for (const at of clause.first) {
        if (!resolveFieldPath(m, object, at)) {
          contract(
            `${path}.usedIn.online.${i}`,
            `"${at}" must be a field of ${name}, or <relation>.<field> through up to two relations`,
          );
        }
      }
    }
  }
  if (sellable.goods || sellable.delivery) checkGoods(m, name, object, path, contract);
  checkBuyingRules(m, name, object, path, contract);
  if (sellable.finance) {
    checkFinance(m, name, object, sellable.finance, `${path}.finance`, contract);
  }
  const place = sellable.tax?.place;
  if (place) {
    let holder: ObjectManifest | undefined = object;
    let holderName = name;
    if (place.via !== undefined) {
      const via = fieldOf(place.via);
      const local = via?.to?.startsWith(`${m.id}.`) ? via.to.slice(m.id.length + 1) : undefined;
      if (
        !via ||
        via.type !== "relation" ||
        via.many ||
        !local ||
        !Object.hasOwn(m.objects, local)
      ) {
        contract(
          `${path}.tax.place.via`,
          `"${place.via}" must be a relation of ${name} to one record of another of this extension's objects`,
        );
        holder = undefined;
      } else {
        holder = m.objects[local];
        holderName = local;
      }
    }
    if (holder) {
      for (const key of ["country", "region", "postcode", "city", "line1"] as const) {
        const local = place[key];
        if (local === undefined) continue;
        const field = Object.hasOwn(holder.fields, local) ? holder.fields[local] : undefined;
        // The country may be a country field (ADR 0023, amended 2026-12-01), the rest text.
        const types = key === "country" ? ["text", "country"] : ["text"];
        if (!field || !types.includes(field.type) || field.many) {
          contract(
            `${path}.tax.place.${key}`,
            `"${local}" must be a ${key === "country" ? "country or text" : "text"} field of ${holderName}`,
          );
        }
      }
    }
  }
}

/** A select field's option values (empty when it is not a select field). */
function selectValues(field: FieldManifest | undefined): string[] | null {
  if (!field || field.type !== "select" || field.many) return null;
  return (field.options ?? []).map((option) =>
    typeof option === "string" ? option : (option as { value: string }).value,
  );
}

/**
 * Checks `sellable.goods` and `sellable.delivery` (ADR 0682): where goods are sold is a select of
 * `online`, `in_person` and `both`; a delivery option's kind a select of `post`, `collect` and
 * `here`, with its other fields of the right types; and neither is bought by deposit, by
 * subscription or by moving a record. A delivery is one per order and has no stock.
 */
function checkGoods(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  path: string,
  contract: (path: string, message: string) => void,
): void {
  const sellable = object.sellable as SellableManifest;
  const fieldOf = (local: string): FieldManifest | undefined =>
    Object.hasOwn(object.fields, local) ? object.fields[local] : undefined;
  if (sellable.goods && sellable.delivery) {
    contract(`${path}.delivery`, "A record is goods or a delivery option, not both");
  }
  const what = sellable.goods ? "goods" : "a delivery option";
  for (const key of ["deposit", "recurring", "moves"] as const) {
    if (sellable[key] !== undefined) {
      contract(`${path}.${key}`, `${name} is ${what}, sold whole on an order: it has no ${key}`);
    }
  }
  const soldIn = sellable.goods?.soldIn;
  if (soldIn !== undefined) {
    const values = selectValues(resolveFieldPath(m, object, soldIn));
    if (!values || values.some((v) => !(SOLD_IN as readonly string[]).includes(v))) {
      contract(
        `${path}.goods.soldIn`,
        `"${soldIn}" must be a select field (of ${name}, or through its relations) whose values are among ${SOLD_IN.join(", ")}`,
      );
    }
  }
  const delivery = sellable.delivery;
  if (!delivery) return;
  for (const key of ["onePerPerson", "maxPerOrder"] as const) {
    if (sellable[key] !== undefined) {
      contract(`${path}.${key}`, `A delivery option is one per order: it has no ${key}`);
    }
  }
  if (object.stock) {
    contract(`objects.${name}.stock`, "A delivery option is not counted on a shelf: no stock");
  }
  const kinds = selectValues(fieldOf(delivery.kind));
  if (!kinds?.length || kinds.some((v) => !(DELIVERY_KINDS as readonly string[]).includes(v))) {
    contract(
      `${path}.delivery.kind`,
      `"${delivery.kind}" must be a select field of ${name} whose values are among ${DELIVERY_KINDS.join(", ")}`,
    );
  }
  if (delivery.freeOver !== undefined) {
    const field = fieldOf(delivery.freeOver);
    if (!field || !NUMERIC.has(field.type) || field.many) {
      contract(
        `${path}.delivery.freeOver`,
        `"${delivery.freeOver}" must be a currency or number field of ${name}`,
      );
    }
  }
  if (delivery.countries !== undefined) {
    const field = fieldOf(delivery.countries);
    if (!field || !TEXT.has(field.type) || field.many) {
      contract(
        `${path}.delivery.countries`,
        `"${delivery.countries}" must be a text field of ${name}`,
      );
    }
  }
  if (delivery.active !== undefined) {
    const field = fieldOf(delivery.active);
    if (!field || field.type !== "boolean" || field.many) {
      contract(
        `${path}.delivery.active`,
        `"${delivery.active}" must be a boolean field of ${name}`,
      );
    }
  }
}

/**
 * Checks `sellable.finance` (ADR 0792): each way of earning names what the host reads to work it
 * out, and one category key has one label across this extension.
 */
function checkFinance(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  finance: NonNullable<SellableManifest["finance"]>,
  path: string,
  contract: (path: string, message: string) => void,
): void {
  const sellable = object.sellable as SellableManifest;
  const earned = finance.earned ?? FINANCE_DEFAULTS.earned;
  if (earned === "at_date") {
    if (finance.at === undefined) {
      contract(`${path}.at`, "at_date names its date: at, a date or datetime field");
    } else {
      const at = resolveFieldPath(m, object, finance.at);
      if (!at || at.many || !DATES.has(at.type)) {
        contract(
          `${path}.at`,
          `"${finance.at}" must be a date or datetime field of ${name}, or <relation>.<field> through up to two relations, every field on the way declared by this extension`,
        );
      }
    }
  } else if (finance.at !== undefined) {
    contract(`${path}.at`, "at is the date of at_date: declare earned: at_date, or remove at");
  }
  if (earned === "over_period" && !sellable.recurring) {
    contract(
      `${path}.earned`,
      "over_period is earned over a paid period: only a plan (recurring) has one",
    );
  }
  if (earned === "per_use") {
    const grants = sellable.grants;
    const local = grants?.object.startsWith(`${m.id}.`)
      ? grants.object.slice(m.id.length + 1)
      : grants?.object;
    const granted =
      local !== undefined && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
    if (!granted?.allowance || !("holds" in granted.allowance)) {
      contract(
        `${path}.earned`,
        "per_use is earned as uses are spent: grants must grant an object that holds uses (allowance.holds)",
      );
    }
  }
  const category = finance.category;
  if (category) {
    for (const [other, o] of Object.entries(m.objects)) {
      if (other === name) continue;
      const theirs = o.sellable?.finance?.category;
      if (theirs?.key === category.key && theirs.label !== category.label) {
        contract(
          `${path}.category.label`,
          `${other} names category "${category.key}" "${theirs.label}": one category has one label`,
        );
        break;
      }
    }
  }
}

/**
 * Checks `sellable.moves` (ADR 0560): each of these is a way the order's batch could otherwise fail
 * (a payment the host could not apply), or a record someone could hold with no order.
 */
function checkMoves(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  moves: NonNullable<SellableManifest["moves"]>,
  path: string,
  contract: (path: string, message: string) => void,
): void {
  const sellable = object.sellable as SellableManifest;
  for (const key of [
    "grants",
    "deposit",
    "recurring",
    "onePerPerson",
    "maxPerOrder",
    "saleWindow",
  ] as const) {
    if (sellable[key] !== undefined) {
      contract(
        `objects.${name}.sellable.${key}`,
        `A record bought with moves is one record on one order: it has no ${key}`,
      );
    }
  }
  const field = (local: string) =>
    Object.hasOwn(object.fields, local) ? object.fields[local] : undefined;
  const price = field(sellable.price);
  if (price && !price.readOnly) {
    contract(
      `objects.${name}.fields.${sellable.price}`,
      `"${sellable.price}" holds what the host priced it at: make it readOnly`,
    );
  }
  if (moves.order !== undefined) {
    const order = field(moves.order);
    if (order?.type !== "text" || order.many || !order.readOnly) {
      contract(`${path}.order`, `"${moves.order}" must be a readOnly text field of ${name}`);
    }
  }
  if (moves.paidAt !== undefined) {
    const paidAt = field(moves.paidAt);
    if (paidAt?.type !== "datetime" || paidAt.many || !paidAt.readOnly) {
      contract(`${path}.paidAt`, `"${moves.paidAt}" must be a readOnly datetime field of ${name}`);
    }
  }
  if (moves.hold) {
    const settings = m.settings ?? {};
    const setting = Object.hasOwn(settings, moves.hold.setting)
      ? settings[moves.hold.setting]
      : undefined;
    if (setting?.type !== "number") {
      contract(
        `${path}.hold.setting`,
        `"${moves.hold.setting}" must be a number setting of ${m.id}`,
      );
    }
  }
  if (moves.tool?.price && moves.price) {
    contract(`${path}.tool.price`, "The price is a path or a setting, or the tool's: not both");
  }
  for (const [i, local] of (moves.tool?.sets ?? []).entries()) {
    const kept = [moves.order, moves.paidAt, sellable.price, object.states?.field];
    if (!field(local) || kept.includes(local) || local === object.customer?.field) {
      contract(`${path}.tool.sets.${i}`, `"${local}" must be a field of ${name} a tool may set`);
    } else if (!object.customer?.read.includes(local)) {
      contract(`${path}.tool.sets.${i}`, `"${local}" must be one its customer reads`);
    }
  }
  if (moves.price) {
    if (moves.price.field === undefined && moves.price.setting === undefined) {
      contract(`${path}.price`, "price names a field, a setting or both");
    }
    if (moves.price.field !== undefined) {
      const at = resolveFieldPath(m, object, moves.price.field);
      if (!at || at.many || (at.type !== "number" && at.type !== "currency")) {
        contract(
          `${path}.price.field`,
          `"${moves.price.field}" must be a number field of ${name}, or <relation>.<field> through up to two relations, every field on the way declared by this extension`,
        );
      }
    }
    if (moves.price.setting !== undefined) {
      const settings = m.settings ?? {};
      const setting = Object.hasOwn(settings, moves.price.setting)
        ? settings[moves.price.setting]
        : undefined;
      if (setting?.type !== "number") {
        contract(
          `${path}.price.setting`,
          `"${moves.price.setting}" must be a number setting of ${m.id}`,
        );
      }
    }
  }
  if (moves.title !== undefined) {
    const at = resolveFieldPath(m, object, moves.title);
    if (!at || at.many || at.type !== "text") {
      contract(
        `${path}.title`,
        `"${moves.title}" must be a text field of ${name}, or through up to two relations`,
      );
    }
  }
  if (!object.customer) contract(path, `${name} must declare customer: whose record it is`);
  if (moves.guest && object.customer) {
    const owner = field(object.customer.field);
    if (owner?.required) {
      contract(
        `objects.${name}.fields.${object.customer.field}`,
        `A guest's ${name} is held with no ${object.customer.field} until it is paid: it cannot be required (the host keeps it set outside "${moves.held}")`,
      );
    }
  }
  if (moves.holdCap) {
    const settings = m.settings ?? {};
    const setting = Object.hasOwn(settings, moves.holdCap.setting)
      ? settings[moves.holdCap.setting]
      : undefined;
    if (setting?.type !== "number") {
      contract(
        `${path}.holdCap.setting`,
        `"${moves.holdCap.setting}" must be a number setting of ${m.id}`,
      );
    }
    if (!moves.guest) contract(`${path}.holdCap`, "holdCap limits guests' holds: declare guest");
    if (!object.claims) contract(`${path}.holdCap`, `${name} must claim places (claims)`);
  }
  const states = object.states;
  if (!states) {
    contract(path, `${name} must declare states: the order moves it`);
    return;
  }
  const values = new Set((object.fields[states.field]?.options ?? []).map((o) => o.value));
  const finals = new Set(states.moves.filter((mv) => mv.final).map((mv) => mv.to));
  for (const key of ["held", "paid", "expired"] as const) {
    if (!values.has(moves[key])) {
      contract(`${path}.${key}`, `"${moves[key]}" is not a state of ${name}`);
    }
  }
  if (new Set([moves.held, moves.paid, moves.expired]).size !== 3) {
    contract(path, "held, paid and expired are three different states");
  }
  const creators = states.create?.in?.[moves.held] ?? [];
  if (!creators.includes("host")) {
    contract(
      `${path}.held`,
      `states.create.in must let the host create ${name} in "${moves.held}"`,
    );
  }
  if (creators.some((by) => by !== "host")) {
    contract(
      `${path}.held`,
      `Only the host creates ${name} in "${moves.held}": anyone else would hold it with no order`,
    );
  }
  const hostMove = (to: string) =>
    states.moves.some(
      (mv) => mv.to === to && moveOrigins(mv).includes(moves.held) && mv.by.includes("host"),
    );
  for (const key of ["paid", "expired"] as const) {
    if (!hostMove(moves[key])) {
      contract(
        `${path}.${key}`,
        `${name} needs a move from "${moves.held}" to "${moves[key]}" the host may make`,
      );
    }
  }
  if (!finals.has(moves.expired)) {
    contract(`${path}.expired`, `"${moves.expired}" must be a final state of ${name}`);
  }
  for (const mv of states.moves) {
    if (!moveOrigins(mv).includes(moves.held)) continue;
    if (mv.by.some((by) => by !== "host")) {
      contract(
        `${path}.held`,
        `Only the host moves ${name} out of "${moves.held}" (to "${mv.to}"): its order says where it goes`,
      );
    }
  }
  for (const [i, state] of (moves.refund ?? []).entries()) {
    if (!values.has(state) || state === moves.held || state === moves.expired) {
      contract(
        `${path}.refund.${i}`,
        `"${state}" must be a state of ${name} other than held and expired`,
      );
    }
  }
  const allowance = object.allowance;
  if (allowance && "spends" in allowance && !allowance.spends.waived) {
    contract(
      path,
      `${name} spends uses: declare allowance.spends.waived, which the host sets on a record its order pays for`,
    );
  }
}

function checkGrants(
  m: ExtensionManifest,
  name: string,
  item: ObjectManifest,
  grants: NonNullable<SellableManifest["grants"]>,
  path: string,
  contract: (path: string, message: string) => void,
): void {
  const local = grants.object.startsWith(`${m.id}.`)
    ? grants.object.slice(m.id.length + 1)
    : grants.object;
  const granted = Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
  if (!granted) {
    contract(`${path}.object`, `"${grants.object}" must be another of this extension's objects`);
    return;
  }
  if (local === name) {
    contract(`${path}.object`, "An object cannot grant records of itself");
    return;
  }
  if (granted.sellable) {
    contract(
      `${path}.object`,
      `${local} is itself sellable; a grant is what was bought, not more for sale`,
    );
  }
  const states = granted.states;
  if (!states) {
    contract(
      `${path}.object`,
      `${local} must declare states, so what was granted can be voided (to "${grants.void}")`,
    );
  } else {
    const stateField = granted.fields[states.field];
    const values = new Set((stateField?.options ?? []).map((o) => o.value));
    const finals = new Set(states.moves.filter((mv) => mv.final).map((mv) => mv.to));
    if (!values.has(grants.void)) {
      contract(`${path}.void`, `"${grants.void}" is not a state of ${local}`);
    } else if (grants.void === states.initial) {
      contract(
        `${path}.void`,
        `"${grants.void}" is ${local}'s initial state; void is where a grant ends`,
      );
    } else {
      for (const state of values) {
        if (state === grants.void || finals.has(state)) continue;
        const moves = states.moves.some(
          (mv) =>
            mv.to === grants.void && moveOrigins(mv).includes(state) && mv.by.includes("host"),
        );
        if (!moves) {
          contract(
            `${path}.void`,
            `${local} needs a move from "${state}" to "${grants.void}" that the host may make (by: ["host", ...])`,
          );
        }
      }
    }
    if (Object.hasOwn(grants.set, states.field)) {
      contract(
        `${path}.set.${states.field}`,
        `${states.field} is ${local}'s state: a granted record starts in "${states.initial}"`,
      );
    }
  }

  const itemField = (f: string) => (Object.hasOwn(item.fields, f) ? item.fields[f] : undefined);
  let codes = 0;
  for (const [target, source] of Object.entries(grants.set)) {
    const fp = `${path}.set.${target}`;
    const field = Object.hasOwn(granted.fields, target) ? granted.fields[target] : undefined;
    if (!field || field.type === "formula") {
      contract(fp, `"${target}" must be a field of ${local} other than a formula`);
      continue;
    }
    const want = (ok: boolean, what: string) => {
      if (!ok) contract(fp, `${source} needs ${what}; "${target}" is a ${field.type} field`);
    };
    const one = !field.many;
    if (source === "item") {
      want(
        field.type === "relation" && one && field.to === `${m.id}.${name}`,
        `a relation (one record) to ${m.id}.${name}`,
      );
    } else if (source.startsWith("item.")) {
      const from = source.slice("item.".length);
      const own = itemField(from);
      if (!own || own.type === "formula") {
        contract(fp, `"${from}" is not a field of ${name}`);
        continue;
      }
      want(
        own.type === field.type &&
          Boolean(own.many) === Boolean(field.many) &&
          (own.type !== "relation" || own.to === field.to),
        `a ${own.type} field${own.to ? ` to ${own.to}` : ""}, like ${name}.${from}`,
      );
      if (field.required && !own.required) {
        contract(fp, `"${target}" is required and ${name}.${from} may be empty`);
      }
    } else if (source === "order.person") {
      want(field.type === "relation" && one && field.to === "person", "a relation to one person");
      if (field.required) {
        contract(fp, `"${target}" cannot be required: an order may belong to no one yet`);
      }
    } else if (source === "order.email") {
      want(field.type === "email" || field.type === "text", "an email or text field");
    } else if (source === "order" || source === "line" || source === "line.title") {
      want(TEXT.has(field.type), "a text field");
    } else if (source === "line.unitPrice") {
      want(NUMERIC.has(field.type), "a currency or number field");
    } else if (source === "free") {
      want(field.type === "boolean", "a true or false field");
    } else if (source === "code") {
      codes += 1;
      want(TEXT.has(field.type), "a text field");
      if (!field.readOnly) {
        contract(
          fp,
          `"${target}" holds the host's code: make it readOnly, so nobody can change it`,
        );
      }
    }
  }
  if (codes > 1) contract(`${path}.set`, "A grant has at most one code");
  checkGrantedHolder(m, local, granted, contract);
  if (grants.valid) {
    const { from, until, days } = grants.valid;
    if (from === undefined && until === undefined) {
      contract(`${path}.valid`, "valid names the granted object's from field, until field or both");
    }
    for (const [key, target] of [
      ["from", from],
      ["until", until],
    ] as const) {
      if (target === undefined) continue;
      const field = Object.hasOwn(granted.fields, target) ? granted.fields[target] : undefined;
      if (!field || !DATES.has(field.type) || field.many) {
        contract(
          `${path}.valid.${key}`,
          `"${target}" must be a date or datetime field of ${local}`,
        );
      } else if (Object.hasOwn(grants.set, target)) {
        contract(
          `${path}.valid.${key}`,
          `"${target}" is in set too: the host writes it from valid`,
        );
      }
    }
    if (days !== undefined) {
      const own = itemField(days.slice("item.".length));
      if (own?.type !== "number" || own.many) {
        contract(`${path}.valid.days`, `"${days}" must be item.<a number field of ${name}>`);
      }
      if (until === undefined) contract(`${path}.valid.days`, "days needs an until field to fill");
    }
    const { starts, startWithin, firstDay } = grants.valid;
    if (starts !== undefined) {
      const own = itemField(starts.slice("item.".length));
      if (own?.type !== "select" || own.many) {
        contract(`${path}.valid.starts`, `"${starts}" must be item.<a select field of ${name}>`);
      }
      const holds =
        granted.allowance && "holds" in granted.allowance ? granted.allowance.holds : undefined;
      if (!holds?.starts || from === undefined || days === undefined) {
        contract(
          `${path}.valid.starts`,
          `starts needs from, until and days, and ${local} to say when it begins (allowance.holds.starts)`,
        );
      }
    }
    for (const [key, source] of [
      ["startWithin", startWithin],
      ["firstDay", firstDay],
    ] as const) {
      if (source === undefined) continue;
      const own = itemField(source.slice("item.".length));
      if (own?.type !== "number" || own.many || starts === undefined) {
        contract(
          `${path}.valid.${key}`,
          `"${source}" must be item.<a number field of ${name}>, beside starts`,
        );
      }
    }
  }

  // The granted object's own rules must not be able to refuse the host's insert, since that
  // would refuse the payment. What a grant always fills: its set fields whose source always has
  // a value, and fields with a default.
  const always = (source: string) =>
    source === "order.person"
      ? false
      : source.startsWith("item.")
        ? Boolean(itemField(source.slice("item.".length))?.required)
        : true;
  const filled = new Set([
    ...Object.entries(grants.set)
      .filter(([, source]) => always(source))
      .map(([field]) => field),
    ...Object.entries(granted.fields)
      .filter(([, field]) => field.default !== undefined)
      .map(([name]) => name),
  ]);
  if (granted.owner !== undefined) {
    contract(
      `objects.${local}.owner`,
      `${local} is granted by ${name}: an owner would run assignment rules in the paid batch, which could refuse it. Remove owner`,
    );
  }
  granted.requireOneOf?.forEach((group, i) => {
    if (!group.some((field) => filled.has(field))) {
      contract(
        `objects.${local}.requireOneOf.${i}`,
        `${local} is granted by ${name}: set one of ${group.join(", ")} in grants.set from a source that always has a value`,
      );
    }
  });
  for (const [fieldName, field] of Object.entries(granted.fields)) {
    if (field.type !== "select") continue;
    const source = grants.set[fieldName];
    // The choices a granted record can hold when it is created.
    const values =
      source?.startsWith("item.") === true
        ? (field.options ?? []).map((o) => o.value)
        : states && fieldName === states.field
          ? [states.initial]
          : field.default !== undefined
            ? [String(field.default)]
            : [];
    for (const option of field.options ?? []) {
      if (!values.includes(option.value)) continue;
      const missing = (option.requires ?? []).filter((required) => !filled.has(required));
      if (missing.length) {
        contract(
          `objects.${local}.fields.${fieldName}.options`,
          `${local} is granted by ${name}: "${option.value}" needs ${missing.join(", ")}, which grants.set does not always fill`,
        );
      }
    }
  }
  for (const [fieldName, field] of Object.entries(granted.fields)) {
    if (!field.required || field.type === "formula" || field.default !== undefined) continue;
    if (states && fieldName === states.field) continue;
    if (!Object.hasOwn(grants.set, fieldName)) {
      contract(
        `${path}.set`,
        `${local}.${fieldName} is required: set it from the item, the order or the line`,
      );
    }
  }
}

/** Whether a select field offers exactly `values`, no more and no fewer. */
function offersExactly(field: FieldSpecLike | undefined, values: readonly string[]): boolean {
  if (field?.type !== "select" || field.many) return false;
  const own = (field.options ?? []).map((o) => (typeof o === "string" ? o : o.value));
  return own.length === values.length && values.every((v) => own.includes(v));
}
type FieldSpecLike = {
  type: string;
  many?: boolean | undefined;
  options?: readonly (string | { value: string })[] | undefined;
};

/** `recurring.joiningFees` against the object it names (stage 160, ADR 2200). */
function checkJoiningFees(
  m: ExtensionManifest,
  name: string,
  plan: ObjectManifest,
  recurring: NonNullable<SellableManifest["recurring"]>,
  at: string,
  contract: (path: string, message: string) => void,
): void {
  const fees = recurring.joiningFees;
  if (!fees) return;
  const path = `${at}.joiningFees`;
  const localOf = (object: string) =>
    object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : object;
  const local = localOf(fees.object);
  const object = Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
  if (!object || local === name) {
    contract(`${path}.object`, `"${fees.object}" must be another of this extension's objects`);
    return;
  }
  if (object.sellable) {
    contract(`${path}.object`, `${local} is itself sellable; a joining fee is not sold on its own`);
  }
  const field = (key: string) =>
    Object.hasOwn(object.fields, key) ? object.fields[key] : undefined;
  const to = field(fees.plan);
  if (to?.type !== "relation" || to.many || to.to !== `${m.id}.${name}` || !to.required) {
    contract(
      `${path}.plan`,
      `"${fees.plan}" must be a required relation (one record) of ${local} to ${m.id}.${name}`,
    );
  }
  if (fees.price !== undefined) {
    const f = field(fees.price);
    const prices = recurring.prices ? `${m.id}.${localOf(recurring.prices.object)}` : null;
    if (f?.type !== "relation" || f.many || !prices || f.to !== prices) {
      contract(
        `${path}.price`,
        `"${fees.price}" must be a relation (one record) of ${local} to the object holding ${name}'s prices`,
      );
    }
  }
  const text = field(fees.name);
  if (text?.type !== "text" || !text.required) {
    contract(`${path}.name`, `"${fees.name}" must be a required text field of ${local}`);
  }
  const amount = field(fees.amount);
  if (
    (amount?.type !== "number" && amount?.type !== "currency") ||
    amount.many ||
    !amount.required
  ) {
    contract(
      `${path}.amount`,
      `"${fees.amount}" must be a required number or currency field of ${local}`,
    );
  }
  const currency = (f: typeof amount) => (f?.type === "currency" ? (f.currency ?? null) : null);
  const planPrice = plan.sellable ? plan.fields[plan.sellable.price] : undefined;
  if (amount && planPrice && currency(amount) !== currency(planPrice)) {
    contract(`${path}.amount`, `"${fees.amount}" must be in the currency ${name}'s price is in`);
  }
  if (fees.order !== undefined) {
    const f = field(fees.order);
    if (f?.type !== "number" || f.many) {
      contract(`${path}.order`, `"${fees.order}" must be a number field of ${local}`);
    }
  }
  if (fees.kept !== undefined) {
    const f = field(fees.kept);
    if (f?.type !== "boolean" || f.many) {
      contract(`${path}.kept`, `"${fees.kept}" must be a boolean field of ${local}`);
    }
  }
}

/** `recurring.leaving` against the settings and the plan's fields it names (ADR 2210). */
function checkLeaving(
  m: ExtensionManifest,
  plan: ObjectManifest,
  name: string,
  leaving: NonNullable<NonNullable<SellableManifest["recurring"]>["leaving"]>,
  path: string,
  contract: (path: string, message: string) => void,
): void {
  const settings = m.settings ?? {};
  const setting = (key: string) => (Object.hasOwn(settings, key) ? settings[key] : undefined);
  const on = setting(leaving.settings.on);
  if (on?.type !== "boolean" || on.personApproves !== true || on.default === true) {
    contract(
      `${path}.settings.on`,
      `"${leaving.settings.on}" must be a boolean setting of ${m.id} that a person approves (personApproves) and that starts off: whether notice and leaving fees are allowed is for the business to check`,
    );
  }
  for (const key of ["tellDays", "startWithin"] as const) {
    const named = leaving.settings[key];
    if (named === undefined) continue;
    const days = setting(named);
    if (days?.type !== "number" || days.min === undefined || days.min < 0) {
      contract(
        `${path}.settings.${key}`,
        `"${named}" must be a number setting of ${m.id}, 0 or more`,
      );
    }
  }
  const field = (key: string) => (Object.hasOwn(plan.fields, key) ? plan.fields[key] : undefined);
  const { plan: named } = leaving;
  if (!offersExactly(field(named.noticeUnit), LEAVING_NOTICE_UNITS)) {
    contract(
      `${path}.plan.noticeUnit`,
      `"${named.noticeUnit}" must be a select of ${name} offering ${LEAVING_NOTICE_UNITS.join(", ")}`,
    );
  }
  if (!offersExactly(field(named.early), LEAVING_EARLY)) {
    contract(
      `${path}.plan.early`,
      `"${named.early}" must be a select of ${name} offering ${LEAVING_EARLY.join(", ")}`,
    );
  }
  for (const key of ["noticeCount", "share"] as const) {
    const f = field(named[key]);
    if (f?.type !== "number" || f.many) {
      contract(`${path}.plan.${key}`, `"${named[key]}" must be a number field of ${name}`);
    }
  }
  const amount = field(named.amount);
  if ((amount?.type !== "number" && amount?.type !== "currency") || amount.many) {
    contract(
      `${path}.plan.amount`,
      `"${named.amount}" must be a number or currency field of ${name}`,
    );
  }
  const reasons = field(named.reasons);
  if (reasons?.type !== "text" || reasons.many) {
    contract(`${path}.plan.reasons`, `"${named.reasons}" must be a text field of ${name}`);
  }
}

/** Whether a field holds one number, or one amount of money. */
const isMoney = (f: FieldSpecLike | undefined) =>
  (f?.type === "number" || f?.type === "currency") && !f.many;

/** `recurring.pausing` against the plan's fields and the list of reasons it names (ADR 2220). */
function checkPausing(
  m: ExtensionManifest,
  plan: ObjectManifest,
  name: string,
  recurring: NonNullable<SellableManifest["recurring"]>,
  path: string,
  contract: (path: string, message: string) => void,
): void {
  const { pausing, pause } = recurring;
  if (!pausing) return;
  if (!pause) {
    contract(`${path}.pausing`, "Pausing rules need `pause`: without it a plan is never paused");
  }
  const field = (key: string) => (Object.hasOwn(plan.fields, key) ? plan.fields[key] : undefined);
  const { plan: named, reasons } = pausing;
  const selects = {
    who: PAUSE_WHO,
    unit: PAUSE_UNITS,
    mostIn: PAUSE_MOST_IN,
    fee: PAUSE_FEES,
    starts: PAUSE_STARTS,
    firstUnit: PAUSE_FIRST,
  } as const;
  for (const [key, values] of Object.entries(selects)) {
    const at = named[key as keyof typeof selects];
    if (!offersExactly(field(at), values)) {
      contract(
        `${path}.pausing.plan.${key}`,
        `"${at}" must be a select of ${name} offering ${values.join(", ")}`,
      );
    }
  }
  for (const key of ["min", "max", "step", "most", "times", "notice", "share", "first"] as const) {
    const f = field(named[key]);
    if (f?.type !== "number" || f.many) {
      contract(`${path}.pausing.plan.${key}`, `"${named[key]}" must be a number field of ${name}`);
    }
  }
  if (!isMoney(field(named.amount))) {
    contract(
      `${path}.pausing.plan.amount`,
      `"${named.amount}" must be a number or currency field of ${name}`,
    );
  }
  const adds = field(named.adds);
  if (adds?.type !== "boolean" || adds.many) {
    contract(`${path}.pausing.plan.adds`, `"${named.adds}" must be a boolean field of ${name}`);
  }
  if (!reasons) return;
  const local = reasons.object.replace(`${m.id}.`, "");
  const object = Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
  if (!object || local === name) {
    contract(
      `${path}.pausing.reasons.object`,
      `"${reasons.object}" must be another of this extension's objects`,
    );
    return;
  }
  const of = (key: string) => (Object.hasOwn(object.fields, key) ? object.fields[key] : undefined);
  const title = of(reasons.name);
  if (title?.type !== "text" || title.many || !title.required) {
    contract(
      `${path}.pausing.reasons.name`,
      `"${reasons.name}" must be a required text field of ${local}`,
    );
  }
  if (!offersExactly(of(reasons.unit), PAUSE_UNITS)) {
    contract(
      `${path}.pausing.reasons.unit`,
      `"${reasons.unit}" must be a select of ${local} offering ${PAUSE_UNITS.join(", ")}`,
    );
  }
  for (const key of ["longest", "order"] as const) {
    const at = reasons[key];
    if (at === undefined) continue;
    const f = of(at);
    if (f?.type !== "number" || f.many) {
      contract(`${path}.pausing.reasons.${key}`, `"${at}" must be a number field of ${local}`);
    }
  }
  for (const key of ["free", "proof"] as const) {
    const f = of(reasons[key]);
    if (f?.type !== "boolean" || f.many) {
      contract(
        `${path}.pausing.reasons.${key}`,
        `"${reasons[key]}" must be a boolean field of ${local}`,
      );
    }
  }
}

/** `recurring.prices` against the object it names (stage 151, ADR 2110). */
function checkPlanPrices(
  m: ExtensionManifest,
  name: string,
  plan: ObjectManifest,
  prices: NonNullable<NonNullable<SellableManifest["recurring"]>["prices"]>,
  path: string,
  contract: (path: string, message: string) => void,
): void {
  const local = prices.object.startsWith(`${m.id}.`)
    ? prices.object.slice(m.id.length + 1)
    : prices.object;
  const object = Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
  if (!object || local === name) {
    contract(`${path}.object`, `"${prices.object}" must be another of this extension's objects`);
    return;
  }
  if (object.sellable) {
    contract(
      `${path}.object`,
      `${local} is itself sellable; a plan's price is not sold on its own`,
    );
  }
  const field = (key: string) =>
    Object.hasOwn(object.fields, key) ? object.fields[key] : undefined;
  const to = field(prices.plan);
  if (to?.type !== "relation" || to.many || to.to !== `${m.id}.${name}` || !to.required) {
    contract(
      `${path}.plan`,
      `"${prices.plan}" must be a required relation (one record) of ${local} to ${m.id}.${name}`,
    );
  }
  const amount = field(prices.amount);
  if (
    (amount?.type !== "number" && amount?.type !== "currency") ||
    amount.many ||
    !amount.required
  ) {
    contract(
      `${path}.amount`,
      `"${prices.amount}" must be a required number or currency field of ${local}`,
    );
  }
  const currency = (f: typeof amount) => (f?.type === "currency" ? (f.currency ?? null) : null);
  const planPrice = plan.sellable ? plan.fields[plan.sellable.price] : undefined;
  if (amount && planPrice && currency(amount) !== currency(planPrice)) {
    contract(`${path}.amount`, `"${prices.amount}" must be in the currency ${name}'s price is in`);
  }
  // A plan paid once, upfront, grants from an order: there is no subscription to name.
  const grants = plan.sellable?.recurring?.grants;
  const granted = grants ? m.objects[grants.object.replace(`${m.id}.`, "")] : undefined;
  for (const [target, source] of Object.entries(grants?.set ?? {})) {
    if (source === "subscription" && granted?.fields[target]?.required) {
      contract(
        path,
        `${grants?.object}.${target} is required, and a plan paid once has no subscription to fill it`,
      );
    }
  }
  const unit = field(prices.unit);
  if (!offersExactly(unit, PLAN_PRICE_UNITS) || !unit?.required) {
    contract(
      `${path}.unit`,
      `"${prices.unit}" must be a required select of ${local} offering ${PLAN_PRICE_UNITS.join(", ")}`,
    );
  }
  if (!offersExactly(field(prices.lengthUnit), PLAN_PRICE_LENGTHS)) {
    contract(
      `${path}.lengthUnit`,
      `"${prices.lengthUnit}" must be a select of ${local} offering ${PLAN_PRICE_LENGTHS.join(", ")}`,
    );
  }
  for (const key of ["count", "length", "order"] as const) {
    const named = prices[key];
    if (named === undefined) continue;
    const f = field(named);
    if (f?.type !== "number" || f.many) {
      contract(`${path}.${key}`, `"${named}" must be a number field of ${local}`);
    }
  }
  if (prices.next !== undefined) {
    const f = field(prices.next);
    if (f?.type !== "relation" || f.many || f.to !== `${m.id}.${local}`) {
      contract(
        `${path}.next`,
        `"${prices.next}" must be a relation (one record) to ${m.id}.${local}`,
      );
    }
  }
  if (prices.after !== undefined) {
    const f = field(prices.after);
    if (f?.type !== "relation" || f.many || f.to !== `${m.id}.${local}`) {
      contract(
        `${path}.after`,
        `"${prices.after}" must be a relation (one record) to ${m.id}.${local}`,
      );
    }
  }
  for (const key of ["contract", "stops"] as const) {
    const named = prices[key];
    if (named === undefined) continue;
    const f = field(named);
    if (f?.type !== "boolean" || f.many) {
      contract(`${path}.${key}`, `"${named}" must be a boolean field of ${local}`);
    }
  }
  if (prices.leaveAmount !== undefined) {
    const f = field(prices.leaveAmount);
    if ((f?.type !== "number" && f?.type !== "currency") || f.many) {
      contract(
        `${path}.leaveAmount`,
        `"${prices.leaveAmount}" must be a number or currency field of ${local}`,
      );
    }
  }
  if (prices.pause) {
    const { rule, max, most, amount: own } = prices.pause;
    if (!offersExactly(field(rule), PAUSE_PRICE)) {
      contract(
        `${path}.pause.rule`,
        `"${rule}" must be a select of ${local} offering ${PAUSE_PRICE.join(", ")}`,
      );
    }
    for (const [key, named] of Object.entries({ max, most })) {
      const f = field(named);
      if (f?.type !== "number" || f.many) {
        contract(`${path}.pause.${key}`, `"${named}" must be a number field of ${local}`);
      }
    }
    if (!isMoney(field(own))) {
      contract(`${path}.pause.amount`, `"${own}" must be a number or currency field of ${local}`);
    }
  }
  if (prices.shown !== undefined) {
    const f = field(prices.shown);
    const offers = (f?.options ?? []).some(
      (o) => (typeof o === "string" ? o : o.value) === "shown",
    );
    if (f?.type !== "select" || !offers) {
      contract(
        `${path}.shown`,
        `"${prices.shown}" must be a select field of ${local} offering shown`,
      );
    }
    // A customer buys only what they may read, so the public must not read a hidden price.
    if (
      object.public &&
      ![object.public.when]
        .flat()
        .some(
          (c) =>
            c !== undefined &&
            c.via === undefined &&
            c.field === prices.shown &&
            c.in?.length === 1 &&
            c.in[0] === "shown",
        )
    ) {
      contract(
        `objects.${local}.public.when`,
        `${local} is public only while "${prices.shown}" is shown: a price hidden from customers is staff's to sell`,
      );
    }
  }
  for (const key of ["from", "until"] as const) {
    const named = prices.saleWindow?.[key];
    if (named === undefined) continue;
    const f = field(named);
    if ((f?.type !== "date" && f?.type !== "datetime") || f.many) {
      contract(
        `${path}.saleWindow.${key}`,
        `"${named}" must be a date or datetime field of ${local}`,
      );
    }
  }
}

const PAY_DAY_OPTIONS = {
  day: ["joined", "shared"],
  weekday: ["1", "2", "3", "4", "5", "6", "7"],
  first: ["days", "full"],
} as const;

/** `recurring.payDay` against the settings and the plan's fields it names (ADR 2112). */
function checkPayDay(
  m: ExtensionManifest,
  plan: ObjectManifest,
  name: string,
  payDay: NonNullable<NonNullable<SellableManifest["recurring"]>["payDay"]>,
  path: string,
  contract: (path: string, message: string) => void,
): void {
  const settings = m.settings ?? {};
  for (const [where, named, own] of [
    ["settings", payDay.settings, settings],
    ["plan", payDay.plan, plan.fields],
  ] as const) {
    if (!named) continue;
    const what = where === "settings" ? `setting of ${m.id}` : `field of ${name}`;
    const find = (key: string) => (Object.hasOwn(own, key) ? own[key] : undefined);
    for (const key of ["day", "weekday", "first"] as const) {
      if (!offersExactly(find(named[key]) as FieldSpecLike | undefined, PAY_DAY_OPTIONS[key])) {
        contract(
          `${path}.${where}.${key}`,
          `"${named[key]}" must be a select ${what} offering ${PAY_DAY_OPTIONS[key].join(", ")}`,
        );
      }
    }
    const date = find(named.date);
    if (
      date?.type !== "number" ||
      date.min === undefined ||
      date.min < 1 ||
      (date.max ?? 99) > 28
    ) {
      contract(
        `${path}.${where}.date`,
        `"${named.date}" must be a number ${what} from 1 to at most 28: every month has the day`,
      );
    }
  }
}

/** `recurring.tooOld` against the plan's own fields it names (ADR 2233). */
function checkTooOld(
  m: ExtensionManifest,
  plan: ObjectManifest,
  name: string,
  recurring: NonNullable<SellableManifest["recurring"]>,
  path: string,
  contract: (path: string, message: string) => void,
): void {
  const { tooOld, prices } = recurring;
  if (!tooOld) return;
  if (!plan.ages) contract(path, `${name} needs ages: without them nobody is too old for it`);
  const find = (key: string) =>
    Object.hasOwn(plan.fields, key) ? (plan.fields[key] as FieldSpecLike) : undefined;
  if (!offersExactly(find(tooOld.what), PLAN_TOO_OLD)) {
    contract(
      `${path}.what`,
      `"${tooOld.what}" must be a select field of ${name} offering ${PLAN_TOO_OLD.join(", ")}`,
    );
  }
  const own = (object: string) => (object.includes(".") ? object : `${m.id}.${object}`);
  const names = (key: string, to: string) => {
    const field = plan.fields[key];
    return field?.type === "relation" && !field.many && field.to === own(to);
  };
  if (!names(tooOld.plan, name)) {
    contract(`${path}.plan`, `"${tooOld.plan}" must be a relation of ${name} to one ${own(name)}`);
  }
  if (tooOld.price && (!prices || !names(tooOld.price, prices.object))) {
    contract(
      `${path}.price`,
      `"${tooOld.price}" must be a relation of ${name} to one of its prices (recurring.prices)`,
    );
  }
}

/**
 * Checks what a plan's subscription grants (ADR 0510), as `checkGrants` checks an order line's:
 * each of these is a way the verified event's batch could otherwise fail, which would leave the
 * provider's event unapplied.
 */
function checkRecurringGrants(
  m: ExtensionManifest,
  name: string,
  plan: ObjectManifest,
  grants: NonNullable<NonNullable<SellableManifest["recurring"]>["grants"]>,
  path: string,
  contract: (path: string, message: string) => void,
): void {
  const local = grants.object.startsWith(`${m.id}.`)
    ? grants.object.slice(m.id.length + 1)
    : grants.object;
  const granted = Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
  if (!granted || local === name) {
    contract(`${path}.object`, `"${grants.object}" must be another of this extension's objects`);
    return;
  }
  if (grants.also !== undefined) {
    const field = Object.hasOwn(plan.fields, grants.also) ? plan.fields[grants.also] : undefined;
    const to = field?.to?.startsWith(`${m.id}.`) ? field.to.slice(m.id.length + 1) : undefined;
    const given = to && Object.hasOwn(m.objects, to) ? m.objects[to] : undefined;
    if (field?.type !== "relation" || !field.many || !given?.sellable?.grants) {
      contract(
        `${path}.also`,
        `"${grants.also}" must be a relation field (several records) to one of this extension's objects that is sold and grants something`,
      );
    }
  }
  if (granted.sellable) {
    contract(`${path}.object`, `${local} is itself sellable; a grant is what was bought`);
  }
  if (granted.owner !== undefined) {
    contract(
      `objects.${local}.owner`,
      `${local} is granted by ${name}'s subscriptions: an owner would run assignment rules in the provider's event batch. Remove owner`,
    );
  }
  const states = granted.states;
  if (!states) {
    contract(
      `${path}.object`,
      `${local} must declare states: its state follows the subscription's`,
    );
    return;
  }
  const stateField = granted.fields[states.field];
  const values = new Set((stateField?.options ?? []).map((o) => o.value));
  const mapped = new Set(Object.values(grants.states));
  for (const [from, to] of Object.entries(grants.states)) {
    if (!values.has(to)) contract(`${path}.states.${from}`, `"${to}" is not a state of ${local}`);
  }
  if (!mapped.has(states.initial)) {
    contract(
      `${path}.states`,
      `${local}'s initial state "${states.initial}" must be one the subscription's states map to`,
    );
  }
  const ended = grants.states.ended;
  const finals = new Set(states.moves.filter((mv) => mv.final).map((mv) => mv.to));
  if (!finals.has(ended)) {
    contract(`${path}.states.ended`, `"${ended}" must be a final state of ${local}`);
  }
  // The provider's reads move a subscription between its states in any order, so the granted
  // record needs a host move from each mapped state to each other one (none out of the final).
  for (const fromState of mapped) {
    if (fromState === ended) continue;
    for (const toState of mapped) {
      if (toState === fromState) continue;
      const ok = states.moves.some(
        (mv) => mv.to === toState && moveOrigins(mv).includes(fromState) && mv.by.includes("host"),
      );
      if (!ok) {
        contract(
          `objects.${local}.states`,
          `${local} needs a move from "${fromState}" to "${toState}" the host may make (by: ["host", ...]): it follows the subscription`,
        );
      }
    }
  }
  if (Object.hasOwn(grants.set, states.field)) {
    contract(
      `${path}.set.${states.field}`,
      `${states.field} is ${local}'s state: the host sets it`,
    );
  }
  const filled = new Set<string>();
  for (const [key, target] of [
    ["from", grants.from],
    ["until", grants.until],
  ] as const) {
    if (target === undefined) continue;
    const field = Object.hasOwn(granted.fields, target) ? granted.fields[target] : undefined;
    // A moment, not a day: access stops at the period's end and not a minute after (ADR 0488).
    if (field?.type !== "datetime" || field.many) {
      contract(`${path}.${key}`, `"${target}" must be a datetime field of ${local}`);
    } else if (Object.hasOwn(grants.set, target)) {
      contract(`${path}.${key}`, `"${target}" is in set too: the host keeps it`);
    }
    if (key === "from") filled.add(target);
  }
  for (const [target, source] of Object.entries(grants.set)) {
    const fp = `${path}.set.${target}`;
    const field = Object.hasOwn(granted.fields, target) ? granted.fields[target] : undefined;
    if (!field || field.type === "formula") {
      contract(fp, `"${target}" must be a field of ${local} other than a formula`);
      continue;
    }
    const one = !field.many;
    let always = true;
    if (source === "item") {
      if (!(field.type === "relation" && one && field.to === `${m.id}.${name}`)) {
        contract(fp, `item needs a relation (one record) to ${m.id}.${name}`);
      }
    } else if (source.startsWith("item.")) {
      const from = source.slice("item.".length);
      const own = Object.hasOwn(plan.fields, from) ? plan.fields[from] : undefined;
      if (!own || own.type === "formula") {
        contract(fp, `"${from}" is not a field of ${name}`);
        continue;
      }
      if (
        own.type !== field.type ||
        Boolean(own.many) !== Boolean(field.many) ||
        (own.type === "relation" && own.to !== field.to)
      ) {
        contract(
          fp,
          `${source} needs a ${own.type} field like ${name}.${from}; "${target}" is a ${field.type} field`,
        );
      }
      always = Boolean(own.required);
    } else if (source === "subscription") {
      if (field.type !== "text") {
        contract(fp, `subscription needs a text field; "${target}" is a ${field.type} field`);
      }
    } else if (!(field.type === "relation" && one && field.to === "person")) {
      contract(
        fp,
        `${source} needs a relation to one person; "${target}" is a ${field.type} field`,
      );
    } else if (source === "subscription.payer") {
      // A payer erased later leaves the field empty; it never fills a required one.
      always = false;
    }
    if (field.required && !always) {
      contract(fp, `"${target}" is required and ${source} may be empty`);
    }
    if (always) filled.add(target);
  }
  for (const [fieldName, field] of Object.entries(granted.fields)) {
    if (!field.required || field.type === "formula" || field.default !== undefined) continue;
    if (fieldName === states.field || filled.has(fieldName)) continue;
    contract(
      `${path}.set`,
      `${local}.${fieldName} is required: set it from the plan or the subscription`,
    );
  }
  granted.requireOneOf?.forEach((group, i) => {
    if (!group.some((f) => filled.has(f))) {
      contract(
        `objects.${local}.requireOneOf.${i}`,
        `${local} is granted by ${name}'s subscriptions: set one of ${group.join(", ")}`,
      );
    }
  });
  checkGrantedHolder(m, local, granted, contract);
}

/**
 * A granted holder (a pass a paid line grants, a membership a subscription grants) keeps the
 * terms it was granted (ADR 0513): its Person, uses, period, dates, zone and the fields its
 * conditions compare with are read-only and never a customer's to write, and nobody but the host
 * (or a tool only a person with a permission may call) moves it into a state it can be spent in.
 * Otherwise a staff write, an assistant or an automation could give someone uses nobody paid for.
 */
export function checkGrantedHolder(
  m: ExtensionManifest,
  local: string,
  granted: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const allowance = granted.allowance;
  if (!allowance || !("holds" in allowance)) return;
  const h = allowance.holds;
  const op = `objects.${local}`;
  const terms = new Set<string>([h.person, h.uses]);
  if (typeof h.per === "object") terms.add(h.per.field);
  for (const f of [h.from, h.until, h.zone, h.starts?.on, h.starts?.days, h.within]) {
    if (f) terms.add(f);
  }
  for (const target of spendsOnList(h)) {
    if (target.takes) terms.add(target.takes);
    for (const clause of target.when ?? []) {
      for (const v of [clause.in, clause.atLeast, clause.below]) {
        if (typeof v === "string") terms.add(v.split(".")[0] as string);
      }
    }
    if (target.apart) terms.add(target.apart.uses.split(".")[0] as string);
  }
  const customer = customerWritable(m, local);
  for (const term of terms) {
    const field = Object.hasOwn(granted.fields, term) ? granted.fields[term] : undefined;
    if (field && !field.readOnly) {
      contract(
        `${op}.fields.${term}`,
        `${local} is granted: "${term}" is one of its terms, so it must be readOnly (only the host writes it)`,
      );
    }
    if (customer.has(term) && term !== granted.customer?.field) {
      contract(`${op}.fields.${term}`, `${local} is granted: a customer cannot write "${term}"`);
    }
  }
  const live = new Set(h.live ?? []);
  for (const [i, move] of (granted.states?.moves ?? []).entries()) {
    if (!live.has(move.to)) continue;
    const open = move.by.filter((by) => by === "staff" || by === "customer");
    if (open.length) {
      contract(
        `${op}.states.moves.${i}`,
        `${local} is granted: only the host moves it into "${move.to}", where it can be spent (not ${open.join(" or ")})`,
      );
    }
  }
}
