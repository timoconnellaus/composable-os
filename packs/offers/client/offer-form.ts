// What the offer editor holds while an offer is typed (stage 170, ADR 2302), and what it saves:
// plain functions, no markup. What an offer takes off, who gets it and when is the host's; this
// turns what is typed into `x.offers.saveOffer`'s input, says what is missing, and words an offer
// for the list and the preview.
import {
  ageRange,
  ageWords,
  anyone,
  currencyDigits,
  everyWords,
  formatDay,
  formatMajor,
  type OfferAnswer,
  offerPriceWords,
  type PaidEvery,
  pickedWords,
  type WhoPick,
  whoPickOf,
  whoPickProblem,
  whoSaved,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import { WHO_CAN } from "@composable-os/sdk/who-words";
import type { discounts, saveOffer } from "../tools.ts";

export const DISCOUNT = "offers.discount";
export const PLAN = "memberships.plan";
export const PASSTYPE = "memberships.passtype";

type Answer = z.output<(typeof discounts)["output"]>;
export type Offer = Answer["discounts"][number];
export type SoldObject = Answer["sold"][number];
export type OfferInput = z.input<(typeof saveOffer)["input"]>;

export const GIVES = ["percent", "amount", "price", "free"] as const;
export type Gives = (typeof GIVES)[number];

/** What an offer can be on, as the editor's choices say it. */
export const SOLD_LABELS: Record<SoldObject, string> = {
  "memberships.plan": "Memberships",
  "memberships.passtype": "Class passes",
  "bookings.booking": "Drop-in classes",
  "ticketing.tickettype": "Event tickets",
  "courses.course": "Courses",
  "courses.bundle": "Course bundles",
  "shop.variant": "Shop",
};

/** An offer while it is typed: amounts and counts as written, so a half-typed one is kept. */
export interface OfferForm {
  /** Null: a new one. */
  offerId: string | null;
  state: "draft" | "active" | "paused" | "ended";
  name: string;
  note: string;
  gives: Gives;
  percent: string;
  amount: string;
  /** What it is on. */
  on: SoldObject[];
  /** Only these plans; empty: every one. */
  somePlans: boolean;
  plans: string[];
  /** Of a plan's payments, the first so many; empty: every one. */
  payments: string;
  second: string;
  third: string;
  later: string;
  /** Something free: a pass by its id, or words staff hand over. */
  giftPass: string;
  gift: string;
  who: WhoPick;
  ages: { from: number | null; to: number | null; in: "years" | "months" } | null;
  from: string;
  until: string;
  totalUses: string;
  /** Times each; empty: any number. */
  perPerson: string;
  minSpend: string;
  byCode: boolean;
  code: string;
}

/** A new offer: a percentage off a plan's first payment, for new people, once each. */
export const blankOffer = (sold: readonly SoldObject[]): OfferForm => ({
  offerId: null,
  state: "draft",
  name: "",
  note: "",
  gives: "percent",
  percent: "",
  amount: "",
  on: sold.includes(PLAN) ? [PLAN] : sold.slice(0, 1),
  somePlans: false,
  plans: [],
  payments: "1",
  second: "",
  third: "",
  later: "",
  giftPass: "",
  gift: "",
  who: { ...anyone(), whoCan: ["new"] },
  ages: null,
  from: "",
  until: "",
  totalUses: "",
  perPerson: "1",
  minSpend: "",
  byCode: false,
  code: "",
});

const typed = (value: number | string | null) => (value === null ? "" : String(value));
const day = (value: string | null) => (value ?? "").slice(0, 10);

export function offerFormOf(offer: Offer): OfferForm {
  const plans = offer.plans.length > 0;
  return {
    offerId: offer.id,
    state: (["active", "paused", "ended"] as const).find((s) => s === offer.state) ?? "draft",
    name: offer.name ?? "",
    note: offer.note ?? "",
    gives: GIVES.find((kind) => kind === offer.kind) ?? "percent",
    percent: typed(offer.percent),
    amount: typed(offer.amount),
    on: [
      ...(plans && !offer.appliesTo.includes(PLAN) ? [PLAN as SoldObject] : []),
      ...(offer.appliesTo as SoldObject[]),
    ],
    somePlans: plans,
    plans: offer.plans,
    payments: typed(offer.payments),
    second: typed(offer.second),
    third: typed(offer.third),
    later: typed(offer.later),
    giftPass: offer.giftPass ?? "",
    gift: offer.gift ?? "",
    who: whoPickOf({
      whoCan: WHO_CAN.filter((kind) => offer.whoCan.includes(kind)),
      whoAway: offer.whoAway,
      whoPostcodes: offer.whoPostcodes,
      whoProofs: offer.whoProofs,
      whoPlans: offer.whoPlans,
    }),
    ages:
      offer.agesFrom === null && offer.agesTo === null
        ? null
        : { from: offer.agesFrom, to: offer.agesTo, in: offer.agesIn },
    from: day(offer.from),
    until: day(offer.until),
    totalUses: typed(offer.totalUses),
    perPerson: typed(offer.perPerson),
    minSpend: typed(offer.minSpend),
    byCode: !offer.automatic,
    code: offer.code ?? "",
  };
}

/** A number as typed ("20", "$20", "12.50"); null when it is not one. */
export function numberOf(value: string): number | null {
  const clean = value.replace(/[\s$%,]/g, "");
  return /^\d+(\.\d{1,3})?$/.test(clean) ? Number(clean) : null;
}
const whole = (value: string): number | null => (/^\d+$/.test(value) ? Number(value) : null);

export const onPlans = (form: OfferForm) => form.on.includes(PLAN);
/** Whether it asks for a percentage for each child: money off a plan, for families. */
export const asksChildren = (form: OfferForm) =>
  form.gives === "percent" && onPlans(form) && form.who.whoCan.includes("families");
const byChild = (form: OfferForm) =>
  asksChildren(form) && [form.second, form.third, form.later].some((v) => v.trim() !== "");

export type OfferField =
  | "name"
  | "gives"
  | "children"
  | "on"
  | "plans"
  | "payments"
  | "who"
  | "dates"
  | "limits"
  | "code";
export type OfferProblems = Partial<Record<OfferField, string>>;

const isPercent = (value: string) => {
  const n = numberOf(value);
  return n !== null && n >= 1 && n <= 100;
};

/** The shortest promo code the host takes. */
const CODE_LETTERS = 6;

/** What is missing or wrong, by field; null when it can be saved. A draft needs its name only. */
export function offerProblems(form: OfferForm, onSale: boolean): OfferProblems | null {
  const out: OfferProblems = {};
  if (!form.name.trim()) out.name = "Add a name";
  if (form.gives === "percent") {
    const children = [form.second, form.third, form.later].filter((v) => v.trim());
    if (asksChildren(form) && !children.every(isPercent)) out.children = "Each is 1 to 100";
    if (form.percent.trim() ? !isPercent(form.percent) : onSale && !byChild(form)) {
      out.gives = "Add a percentage, 1 to 100";
    }
  } else if (form.gives !== "free") {
    const amount = numberOf(form.amount);
    if (form.amount.trim() ? amount === null : onSale) out.gives = "Add an amount";
    if (onSale && form.gives === "amount" && amount === 0) out.gives = "Add an amount above 0";
  } else if (onSale && !form.gift.trim() && !form.giftPass) {
    out.gives = "Say what they get";
  }
  if (!form.on.length) out.on = "Pick what it's on";
  if (onPlans(form) && form.somePlans && !form.plans.length) out.plans = "Pick at least one plan";
  if (
    onSale &&
    onPlans(form) &&
    form.gives === "percent" &&
    numberOf(form.percent) === 100 &&
    !byChild(form) &&
    form.payments === ""
  ) {
    out.payments = "Every payment would be free. Pick how many it's for.";
  }
  const who = whoPickProblem(form.who);
  if (who) out.who = who;
  if (form.from && form.until && form.until < form.from) {
    out.dates = "The last day is before the first";
  }
  const count = (value: string) => !value.trim() || (whole(value) ?? 0) > 0;
  if (!count(form.totalUses)) out.limits = "How many is a whole number above 0";
  if (form.minSpend.trim() && numberOf(form.minSpend) === null) out.limits = "Add an amount";
  if (form.byCode && form.code.trim()) {
    if (form.code.replace(/[^\p{L}\p{N}]/gu, "").length < CODE_LETTERS) {
      out.code = `A code is at least ${CODE_LETTERS} letters or numbers`;
    }
  }
  return Object.keys(out).length ? out : null;
}

/** What is saved: only what goes with what is picked. */
export function offerInput(form: OfferForm, live: boolean): OfferInput {
  const plans = onPlans(form);
  const children = asksChildren(form);
  const some = plans && form.somePlans;
  return {
    ...(form.offerId ? { offerId: form.offerId } : {}),
    live,
    name: form.name.trim(),
    note: form.note.trim() || null,
    kind: form.gives,
    percent: form.gives === "percent" ? numberOf(form.percent) : null,
    amount: form.gives === "amount" || form.gives === "price" ? numberOf(form.amount) : null,
    gift: form.gives === "free" ? form.gift.trim() || null : null,
    giftPass: form.gives === "free" ? form.giftPass || null : null,
    // Chosen plans are named by themselves: with the kind of thing too, it would be on every plan.
    appliesTo: form.on.filter((object) => !(some && object === PLAN)),
    plans: some ? form.plans : null,
    payments: plans && form.gives !== "free" ? whole(form.payments) : null,
    second: children ? numberOf(form.second) : null,
    third: children ? numberOf(form.third) : null,
    later: children ? numberOf(form.later) : null,
    ...whoSaved(form.who),
    agesFrom: form.ages?.from ?? null,
    agesTo: form.ages?.to ?? null,
    agesIn: form.ages?.in ?? "years",
    from: form.from || null,
    until: form.until || null,
    totalUses: whole(form.totalUses),
    perPerson: whole(form.perPerson),
    minSpend: numberOf(form.minSpend),
    automatic: !form.byCode,
    code: form.byCode ? form.code.trim() || null : null,
  };
}

// --- An offer in words -----------------------------------------------------------------------------

export interface OfferNames {
  proofs: ReadonlyMap<string, string>;
  plans: ReadonlyMap<string, string>;
  passes: ReadonlyMap<string, string>;
}

const minorOf = (major: number, currency: string | null) =>
  Math.round(major * 10 ** currencyDigits(currency));
const money = (value: string, currency: string | null) =>
  formatMajor(numberOf(value) ?? 0, currency);

/** What they get, in words: "20% off the first 2 payments", "$20.00 off", "Free: A gym towel". */
export function givesOf(form: OfferForm, names: OfferNames, currency: string | null): string {
  if (form.gives === "free") {
    const what = names.passes.get(form.giftPass) ?? (form.gift.trim() || null);
    return what ? `Free: ${what}` : "Something free";
  }
  if (byChild(form)) {
    const each = [
      ["2nd child", form.second],
      ["3rd child", form.third],
      ["others", form.later],
    ].filter(([, percent]) => percent?.trim());
    return `${each.map(([which, percent]) => `${which} ${percent}% off`).join(", ")}`;
  }
  const off =
    form.gives === "percent"
      ? form.percent.trim() && `${form.percent.trim()}% off`
      : form.amount.trim() &&
        (form.gives === "amount"
          ? `${money(form.amount, currency)} off`
          : `${money(form.amount, currency)} each`);
  if (!off) return "";
  if (!onPlans(form)) return off;
  const payments = whole(form.payments);
  return `${off} ${payments === null ? "every payment" : payments === 1 ? "the first payment" : `the first ${payments} payments`}`;
}

/** What it is on: "Memberships and Class passes", "Unlimited". */
export function onOf(form: OfferForm, names: OfferNames): string {
  const what = form.on.flatMap((object) =>
    object === PLAN && form.somePlans
      ? form.plans.flatMap((id) => names.plans.get(id) ?? [])
      : [SOLD_LABELS[object]],
  );
  return what.join(", ") || "Everything but memberships";
}

/** Who can have it, as members read it: "New people", "People with proof (Student), ages 13 to 17". */
export function whoOf(form: OfferForm, names: OfferNames): string {
  const words = pickedWords(form.who, names);
  const ages = form.ages ? ageWords(ageRange(form.ages.from, form.ages.to, form.ages.in)) : null;
  const all = [words ?? (ages ? null : "Anyone"), ages].filter(Boolean).join(", ");
  return all.charAt(0).toUpperCase() + all.slice(1);
}

/** When it is on, and how it is taken: "From 1 Jan 2027 to 31 Jan 2027", "with a code". */
export function whenOf(form: OfferForm): string | null {
  const [from, until] = [form.from && formatDay(form.from), form.until && formatDay(form.until)];
  if (from && until) return `${from} to ${until}`;
  return from ? `From ${from}` : until ? `Until ${until}` : null;
}

/** Something sold, to show the offer on. */
export interface Example {
  id: string;
  title: string;
  /** In the currency's major unit, as its record holds it. */
  price: number;
  every: PaidEvery | null;
}

/**
 * The example with the offer on it, as members see it: the usual price and what they pay. Null when
 * nothing comes off yet. A picture only: what is charged is worked out by the host.
 */
export function exampleOf(
  form: OfferForm,
  example: Example,
  currency: string | null,
): { usual: string; now: string } | null {
  const usual = minorOf(example.price, currency);
  const typedAmount = numberOf(form.gives === "percent" ? form.percent : form.amount);
  if (form.gives === "free" || typedAmount === null) return null;
  const amount =
    form.gives === "percent"
      ? usual - Math.floor((usual * Math.min(typedAmount, 100)) / 100)
      : form.gives === "amount"
        ? Math.max(0, usual - minorOf(typedAmount, currency))
        : Math.min(usual, minorOf(typedAmount, currency));
  if (amount >= usual) return null;
  const offer: OfferAnswer = {
    title: form.name,
    usual,
    amount,
    payments: example.every ? whole(form.payments) : null,
    gift: null,
  };
  return {
    usual: `${formatMajor(example.price, currency)}${example.every ? ` ${everyWords(example.every)}` : ""}`,
    now: offerPriceWords(offer, example.every, currency),
  };
}
