// What the plan editor holds while a plan is typed (stage 151): the sentences' choices, a plan read
// into them and written back for `savePlan`, and what is missing before it is saved. No markup and
// no rule of its own: the tool and the host refuse what they will not take.
import {
  ageWords,
  anyone,
  formatRate,
  priceWords,
  type WhoPick,
  weeksWorth,
  whoPickOf,
  whoPickProblem,
  whoSaved,
} from "@composable-os/client";
import { t } from "../messages/en.ts";
import type { PlanInput, StaffPlan } from "./index.ts";
import { cancelWords } from "./leaving.ts";
import { type Needs, needsIn } from "./needs.ts";
import {
  type PausingForm,
  type PricePausingForm,
  planPausingForm,
  planPausingInput,
  pricePausingForm,
  pricePausingInput,
  startPausing,
} from "./pausing-form.ts";
import {
  afterWords,
  everyOf,
  lengthWords,
  type PriceLike,
  type ShowAs,
  showsWeekly,
} from "./plan-prices.ts";

type Length = { lengthUnit: PriceLike["lengthUnit"]; length: number | null };
type Every = Pick<PriceLike, "unit" | "count">;

export interface PriceForm extends Every, Length {
  /** Its place on the screen, kept while it is typed: never saved. */
  key: string;
  id?: string;
  amount: string;
  /** The key of the price it moves to after its length; null: it keeps going at this one. */
  next: string | null;
  /** With a price it moves to: members agree to stay its length. */
  contract: boolean;
  /** It stops by itself when its length is over. */
  stops: boolean;
  /** What leaving during its contract costs, when the plan asks a set amount. */
  leaveAmount: string;
  /** Its own pausing (stage 162). */
  pausing: PricePausingForm;
  shown: boolean;
  /** What is typed for each location that has its own amount, by the location (stage 168). */
  at: Record<string, string>;
  /** Who this price is for, beside who the plan is for (ADR 2300). */
  who: WhoPick;
  /** For some people: the key of the price they move to once it is not theirs; null: the usual. */
  after: string | null;
}

export interface FeeForm {
  /** Its place on the screen, kept while it is typed: never saved. */
  key: string;
  id?: string;
  name: string;
  amount: string;
  /** What is typed for each location that has its own amount, by the location (stage 168). */
  at: Record<string, string>;
  /** The key of the only price it goes with; null: every price. */
  price: string | null;
  /** Not given back when a member leaves in the cooling-off days. */
  kept: boolean;
}

/** What leaving takes (stage 161). */
export interface LeavingForm {
  /** Empty: no notice. */
  noticeCount: string;
  noticeUnit: NonNullable<StaffPlan["noticeUnit"]>;
  leaveEarly: StaffPlan["leaveEarly"];
  /** In percent. */
  leaveShare: string;
  /** As typed, with commas between. */
  leaveReasons: string;
}

export interface PlanForm extends LeavingForm {
  planId?: string;
  status: StaffPlan["status"];
  title: string;
  summary: string;
  description: string;
  group: string;
  classes: boolean;
  sessions: boolean;
  includesOnline: boolean;
  /** Pass types given free to a new member. */
  comesWith: string[];
  /** Something staff hand over; empty: nothing. */
  comesWithThing: string;
  /** Empty: unlimited. */
  uses: string;
  per: "week" | "month";
  classTypes: string[];
  services: string[];
  /** Empty: none. */
  trialDays: string;
  payDay: StaffPlan["payDay"];
  payWeekday: string | null;
  payDate: number | null;
  payFirst: StaffPlan["payFirst"];
  showAs: ShowAs;
  /** Empty: no youngest, no oldest. */
  agesFrom: string;
  agesTo: string;
  agesIn: StaffPlan["agesIn"];
  worksAt: StaffPlan["worksAt"];
  /** With `chosen`: the locations. */
  locations: string[];
  who: WhoPick;
  /** On the birthday that makes someone too old for it; null: as Ages and families says. */
  /** How many of its classes a one to one takes; empty: one. */
  sessionUses: string;
  makeUps: boolean;
  tooOld: StaffPlan["tooOld"];
  tooOldPlan: string | null;
  tooOldPrice: string | null;
  /** What pausing takes (stage 162); null: only staff pause it. */
  pausing: PausingForm | null;
  /** A level or a skill somebody has first; null: nothing. */
  needs: Needs | null;
  prices: PriceForm[];
  /** Taken once, with the first payment. */
  fees: FeeForm[];
}

/** How often, as the editor's list offers it. */
export const EVERY_CHOICES: readonly Every[] = [
  { unit: "week", count: 1 },
  { unit: "week", count: 2 },
  { unit: "week", count: 4 },
  { unit: "month", count: 1 },
  { unit: "month", count: 3 },
  { unit: "year", count: 1 },
  { unit: "once", count: 1 },
];
export const everyValue = (e: Every) => `${e.unit}:${e.count}`;
export const everyLabel = (e: Every) =>
  e.unit === "once"
    ? t("gym.memberships.plans.everyOnce")
    : `every ${e.count === 1 ? e.unit : `${e.count} ${e.unit}s`}`;

/** How long, as the editor's list offers it; a price paid once has no "No contract". */
export const LENGTH_CHOICES: readonly Length[] = [
  { lengthUnit: "none", length: null },
  ...[3, 6, 12, 18, 24].map((length) => ({ lengthUnit: "months" as const, length })),
];
export const lengthValue = (l: Length) =>
  l.lengthUnit === "none" ? "none" : `${l.lengthUnit}:${l.length ?? ""}`;
export { lengthWords as lengthLabel };

/** The choices a list offers, the one held among them even when it is not a usual one. */
export function withHeld<T>(usual: readonly T[], held: T, value: (of: T) => string): T[] {
  return usual.some((u) => value(u) === value(held)) ? [...usual] : [...usual, held];
}

let made = 0;
/** A price just added: paid as the plan's first is, and by the year's contract after the first. */
export function newPrice(before: readonly PriceForm[]): PriceForm {
  made += 1;
  const first = before[0];
  const every = first && first.unit !== "once" ? first : { unit: "week" as const, count: 2 };
  return {
    key: `new-${made}`,
    amount: "",
    unit: every.unit,
    count: every.count,
    ...(first ? { lengthUnit: "months", length: 12 } : { lengthUnit: "none", length: null }),
    next: null,
    contract: false,
    stops: false,
    leaveAmount: "",
    pausing: pricePausingForm(),
    shown: first ? before.some((p) => p.shown) : true,
    at: {},
    who: anyone(),
    after: null,
  };
}

/** The most joining fees a plan holds, as the tool and the host take. */
export const FEES_MAX = 10;

/** The amounts at locations as they are typed, by the location; and as they are saved. */
const typedAt = (at: readonly { location: string; amount: number }[]): Record<string, string> =>
  Object.fromEntries(at.map((a) => [a.location, String(a.amount)]));
const savedAt = (at: Record<string, string>) =>
  Object.entries(at).map(([location, typed]) => ({ location, amount: amountOf(typed) ?? 0 }));

/** A joining fee just added, named as gyms usually name the first and the second. */
export function newFee(before: readonly FeeForm[]): FeeForm {
  made += 1;
  const usual = before.length ? "gym.memberships.plans.feeKey" : "gym.memberships.plans.feeJoining";
  return { key: `new-${made}`, name: t(usual), amount: "", at: {}, price: null, kept: false };
}

export const blankPlan = (): PlanForm => ({
  status: "draft",
  title: "",
  summary: "",
  description: "",
  group: "",
  classes: true,
  sessions: false,
  includesOnline: false,
  comesWith: [],
  comesWithThing: "",
  uses: "",
  per: "week",
  classTypes: [],
  services: [],
  trialDays: "",
  payDay: null,
  payWeekday: null,
  payDate: null,
  payFirst: null,
  showAs: "weeks",
  agesFrom: "",
  agesTo: "",
  agesIn: "years",
  // What a new plan starts with (stage 161): 14 days, and the reasons most gyms take.
  noticeCount: "2",
  noticeUnit: "weeks",
  leaveEarly: null,
  leaveShare: "50",
  leaveReasons: t("gym.memberships.plans.leaveReasonsUsual"),
  worksAt: "every",
  locations: [],
  who: anyone(),
  sessionUses: "",
  makeUps: true,
  tooOld: null,
  tooOldPlan: null,
  tooOldPrice: null,
  pausing: startPausing(),
  needs: null,
  prices: [newPrice([])],
  fees: [],
});

export const formOf = (plan: StaffPlan): PlanForm => ({
  planId: plan.id,
  status: plan.status,
  title: plan.title,
  summary: plan.summary ?? "",
  description: plan.description ?? "",
  group: plan.group ?? "",
  classes: plan.covers.length === 0 || plan.covers.includes("classes"),
  sessions: plan.covers.includes("sessions"),
  includesOnline: plan.includesOnline,
  comesWith: plan.comesWith,
  comesWithThing: plan.comesWithThing ?? "",
  uses: plan.uses === null ? "" : String(plan.uses),
  per: plan.per,
  classTypes: plan.classTypes,
  services: plan.services,
  trialDays: plan.trialDays ? String(plan.trialDays) : "",
  payDay: plan.payDay,
  payWeekday: plan.payWeekday,
  payDate: plan.payDate,
  payFirst: plan.payFirst,
  showAs: plan.showAs,
  agesFrom: plan.agesFrom === null ? "" : String(plan.agesFrom),
  agesTo: plan.agesTo === null ? "" : String(plan.agesTo),
  agesIn: plan.agesIn,
  noticeCount: plan.noticeCount ? String(plan.noticeCount) : "",
  noticeUnit: plan.noticeUnit ?? "weeks",
  leaveEarly: plan.leaveEarly,
  leaveShare: String(plan.leaveShare ?? 50),
  leaveReasons:
    plan.leaveEarly === null && !plan.leaveReasons.length
      ? t("gym.memberships.plans.leaveReasonsUsual")
      : plan.leaveReasons.join(", "),
  worksAt: plan.worksAt,
  locations: plan.locations,
  who: whoPickOf(plan),
  sessionUses: plan.sessionUses === null ? "" : String(plan.sessionUses),
  makeUps: plan.makeUps,
  tooOld: plan.tooOld,
  tooOldPlan: plan.tooOldPlan,
  tooOldPrice: plan.tooOldPrice,
  pausing: planPausingForm(plan.pausing),
  needs: needsIn(plan.needs),
  prices: plan.prices.map((p) => ({
    key: p.id,
    id: p.id,
    amount: String(p.amount),
    unit: p.unit,
    count: p.count,
    lengthUnit: p.lengthUnit,
    length: p.length,
    next: p.nextId,
    contract: p.contract,
    stops: p.stops,
    leaveAmount: String(p.leaveAmount ?? plan.leaveAmount ?? ""),
    pausing: pricePausingForm(p.pausing),
    shown: p.shown,
    at: typedAt(p.at),
    who: whoPickOf(p),
    after: p.whoAfterId,
  })),
  fees: plan.fees.map((f) => ({
    key: f.id,
    id: f.id,
    name: f.name,
    amount: String(f.amount),
    at: typedAt(f.at),
    price: f.priceId,
    kept: f.kept,
  })),
});

/** Who it is for by age, as members read it: "Ages 6 to 12". Null when it is for everyone. */
export const agesOfForm = (form: PlanForm): string | null => {
  const from = wholeOf(form.agesFrom);
  const to = wholeOf(form.agesTo);
  return from === null && to === null ? null : ageWords({ from, to, in: form.agesIn });
};

/** What is saved of growing out of it: nothing without an oldest age, a plan only for a move. */
const tooOldOf = (form: PlanForm) => {
  const tooOld = form.agesTo === "" ? null : form.tooOld;
  const moves = tooOld === "move";
  return {
    tooOld,
    tooOldPlan: moves ? form.tooOldPlan : null,
    tooOldPrice: moves ? form.tooOldPrice : null,
  };
};

/** The plans and prices someone too old for this one may move to, on sale and paid repeatedly. */
export function moveChoices(
  form: PlanForm,
  plans: readonly StaffPlan[],
  currency: string | null,
): { planId: string; priceId: string; label: string }[] {
  return plans
    .filter((p) => p.id !== form.planId && p.status === "on_sale")
    .flatMap((p) =>
      p.prices.flatMap((price) => {
        const every = everyOf(price);
        return every
          ? [
              {
                planId: p.id,
                priceId: price.id,
                label: `${p.title}, ${priceWords(price.amount, currency, every)}`,
              },
            ]
          : [];
      }),
    );
}

/** The form with one end of its ages changed; the other end gives way when they would cross. */
export function withAges(
  form: PlanForm,
  change: Partial<Pick<PlanForm, "agesFrom" | "agesTo" | "agesIn">>,
): PlanForm {
  const next = { ...form, ...change };
  const [from, to] = [wholeOf(next.agesFrom), wholeOf(next.agesTo)];
  if (from === null || to === null || from <= to) return next;
  return change.agesTo === undefined ? { ...next, agesTo: "" } : { ...next, agesFrom: "" };
}

/** An amount as typed ("64", "$64.50", "1,200"); null when it is not one. */
export function amountOf(typed: string): number | null {
  const clean = typed.replace(/[\s$,]/g, "");
  return /^\d+(\.\d{1,3})?$/.test(clean) ? Number(clean) : null;
}

const wholeOf = (typed: string): number | null => (/^\d+$/.test(typed) ? Number(typed) : null);

/** A price as members would see it; null until it has an amount. */
export function priceOf(price: PriceForm): PriceLike | null {
  const amount = amountOf(price.amount);
  return amount === null
    ? null
    : {
        amount,
        unit: price.unit,
        count: price.count,
        lengthUnit: price.lengthUnit,
        length: price.length,
        stops: price.stops,
      };
}

/** The prices `price` may move to: another paid again and again, which does not move itself. */
export const movesToChoices = (form: PlanForm, price: PriceForm): PriceForm[] =>
  price.unit === "once" || price.lengthUnit === "none"
    ? []
    : form.prices.filter((p) => p.key !== price.key && p.unit !== "once" && p.next === null);

/** Whether a price is for some people only. */
export const forSome = (price: PriceForm) => price.who.whoCan.length > 0;

/** The prices someone may move to once `price` is not theirs: one for anyone, that goes on. */
export const afterChoices = (form: PlanForm, price: PriceForm): PriceForm[] =>
  price.unit === "once" || !forSome(price)
    ? []
    : form.prices.filter((p) => p.key !== price.key && p.unit !== "once" && !forSome(p));

/** The form with one price changed; what no longer fits it is put right. */
export function withPrice(form: PlanForm, key: string, change: Partial<PriceForm>): PlanForm {
  const prices = form.prices.map((p) => {
    if (p.key !== key) return p;
    const next = { ...p, ...change };
    if (next.unit === "once" && next.lengthUnit === "none") {
      next.lengthUnit = "months";
      next.length = 12;
    }
    if (next.unit === "once" || next.lengthUnit === "none") {
      next.next = null;
      next.stops = false;
    }
    if (next.next) next.stops = false;
    // Three months or more is how long people agree to stay; a week is a short price to begin with.
    if (next.next && !p.next)
      next.contract = next.lengthUnit === "months" && (next.length ?? 0) > 2;
    if (next.unit === "once" || !forSome(next)) next.after = null;
    return next;
  });
  const goesOn = new Set(prices.filter((p) => p.unit !== "once" && !p.next).map((p) => p.key));
  const forAnyone = new Set(
    prices.filter((p) => p.unit !== "once" && !forSome(p)).map((p) => p.key),
  );
  return {
    ...form,
    prices: prices.map((p) => ({
      ...p,
      next: p.next && goesOn.has(p.next) ? p.next : null,
      after: p.after && forAnyone.has(p.after) ? p.after : null,
    })),
  };
}

/** Whether someone taking this price agrees to stay its length, as the host reads it. */
export const hasContract = (price: PriceForm): boolean =>
  price.unit !== "once" && price.lengthUnit !== "none" && (price.next === null || price.contract);

/** The reasons as typed, one each. */
export const reasonsTyped = (typed: string): string[] => [
  ...new Set(
    typed
      .split(/[,\n]/)
      .map((reason) => reason.trim())
      .filter(Boolean),
  ),
];

/** Notice as the editor's list offers it; empty: none. */
export const NOTICE_CHOICES: readonly Pick<LeavingForm, "noticeCount" | "noticeUnit">[] = [
  { noticeCount: "", noticeUnit: "weeks" },
  ...["1", "2", "4"].map((noticeCount) => ({ noticeCount, noticeUnit: "weeks" as const })),
  { noticeCount: "30", noticeUnit: "days" },
  ...["1", "2"].map((noticeCount) => ({ noticeCount, noticeUnit: "payments" as const })),
];
export const noticeValue = (n: Pick<LeavingForm, "noticeCount" | "noticeUnit">) =>
  n.noticeCount ? `${n.noticeUnit}:${n.noticeCount}` : "none";

export const withoutPrice = (form: PlanForm, key: string): PlanForm => ({
  ...form,
  prices: form.prices
    .filter((p) => p.key !== key)
    .map((p) => ({
      ...p,
      next: p.next === key ? null : p.next,
      after: p.after === key ? null : p.after,
    })),
  // A fee of that price alone goes with it: left, it would be charged with every price.
  fees: form.fees.filter((f) => f.price !== key),
});

/** The joining fees someone taking the price `key` pays, with their amounts. */
export const feesWith = (form: PlanForm, key: string): { name: string; amount: number }[] =>
  form.fees.flatMap((f) => {
    const amount = amountOf(f.amount);
    return amount && (f.price === null || f.price === key) ? [{ name: f.name, amount }] : [];
  });

/** Whether members are told to ask for the price. */
export const hidesPrices = (form: PlanForm) =>
  form.prices.length > 0 && form.prices.every((p) => !p.shown);

export interface PlanProblems {
  title?: string;
  uses?: string;
  trialDays?: string;
  /** Chosen locations, and none chosen. */
  locations?: string;
  who?: string;
  /** By a price's key. */
  prices: Record<string, string>;
  /** By a joining fee's key. */
  fees: Record<string, { name?: string; amount?: string }>;
  /** No price at all. */
  noPrice?: string;
  /** Notice, and what leaving during a contract costs; `amounts` by a price's key. */
  notice?: string;
  leaveEarly?: string;
  leaveShare?: string;
  leaveReasons?: string;
  amounts: Record<string, string>;
  /** What pausing costs, and what a price has of its own; `pausingOf` by a price's key. */
  pausing?: string;
  pausingOf: Record<string, string>;
  tooOld?: string;
}

/**
 * What is missing. A draft needs only its name, and amounts that are amounts. `leavingOn`: notice and
 * leaving fees are switched on, so a plan with a contract says what leaving it costs.
 */
export function problemsOf(
  form: PlanForm,
  onSale: boolean,
  leavingOn = false,
): PlanProblems | null {
  const problems: PlanProblems = { prices: {}, fees: {}, amounts: {}, pausingOf: {} };
  if (!form.title.trim()) problems.title = t("gym.memberships.plans.nameMissing");
  const uses = wholeOf(form.uses);
  if (form.uses !== "" && (uses === null || uses < 1 || uses > 1000)) {
    problems.uses = t("gym.memberships.plans.usesMissing");
  }
  const trial = wholeOf(form.trialDays);
  if (form.trialDays !== "" && (trial === null || trial > 90)) {
    problems.trialDays = t("gym.memberships.plans.trialMissing");
  }
  if (form.worksAt === "chosen" && !form.locations.length) {
    problems.locations = t("gym.memberships.plans.locationsMissing");
  }
  const who = whoPickProblem(form.who);
  if (who) problems.who = who;
  for (const p of form.prices) {
    const amount = amountOf(p.amount);
    if (amount === null && (onSale || p.amount.trim() !== "")) {
      problems.prices[p.key] = t("gym.memberships.plans.priceMissing");
    } else if (amount !== null && p.unit === "once" && amount === 0) {
      problems.prices[p.key] = t("gym.memberships.plans.onceAmount");
    } else if (p.lengthUnit !== "none" && !(p.length && p.length >= 1 && p.length <= 520)) {
      problems.prices[p.key] = t("gym.memberships.plans.lengthMissing");
    } else if (Object.values(p.at).some((typed) => amountOf(typed) === null)) {
      problems.prices[p.key] = t("gym.memberships.plans.priceAtMissing");
    } else {
      const wrong = whoPickProblem(p.who);
      if (wrong) problems.prices[p.key] = wrong;
    }
  }
  if (form.agesTo !== "" && form.tooOld === "move" && !form.tooOldPlan) {
    problems.tooOld = t("gym.memberships.plans.tooOldMissing");
  }
  for (const f of form.fees) {
    // As a price: one with no amount yet is left out of a draft.
    if (!onSale && f.amount.trim() === "") continue;
    const wrong = {
      ...(f.name.trim() ? {} : { name: t("gym.memberships.plans.nameMissing") }),
      ...([f.amount, ...Object.values(f.at)].every(amountOf)
        ? {}
        : { amount: t("gym.memberships.plans.feeMissing") }),
    };
    if (wrong.name || wrong.amount) problems.fees[f.key] = wrong;
  }
  const notice = wholeOf(form.noticeCount);
  const mostNotice = { days: 366, weeks: 52, months: 12, payments: 52 }[form.noticeUnit];
  if (form.noticeCount !== "" && (notice === null || notice > mostNotice)) {
    problems.notice = t("gym.memberships.plans.noticeMissing");
  }
  const contracts = form.prices.filter(hasContract);
  if (contracts.length) {
    if (onSale && leavingOn && form.leaveEarly === null) {
      problems.leaveEarly = t("gym.memberships.plans.leaveMissing");
    }
    const share = wholeOf(form.leaveShare);
    if (form.leaveEarly === "share" && !(share && share <= 100)) {
      problems.leaveShare = t("gym.memberships.plans.leaveShareMissing");
    }
    for (const p of form.leaveEarly === "amount" ? contracts : []) {
      if (!amountOf(p.leaveAmount) && (onSale || p.leaveAmount.trim() !== "")) {
        problems.amounts[p.key] = t("gym.memberships.plans.feeMissing");
      }
    }
    const reasons = reasonsTyped(form.leaveReasons);
    if (reasons.length > 10 || reasons.some((reason) => reason.length > 60)) {
      problems.leaveReasons = t("gym.memberships.plans.leaveReasonsLong");
    }
  }
  if (form.pausing) {
    const { fee, feeAmount, feeShare } = form.pausing;
    const share = wholeOf(feeShare);
    if (fee === "share" && !(share && share <= 100)) {
      problems.pausing = t("gym.memberships.plans.leaveShareMissing");
    } else if (fee !== "free" && fee !== "share" && !amountOf(feeAmount)) {
      problems.pausing = t("gym.memberships.plans.pauseFeeMissing");
    }
    for (const p of form.prices) {
      const { rule, feeAmount: own } = p.pausing;
      if (rule === "own" && own.trim() !== "" && amountOf(own) === null) {
        problems.pausingOf[p.key] = t("gym.memberships.plans.pauseFeeMissing");
      }
    }
  }
  if (onSale && form.prices.length === 0) {
    problems.noPrice = t("gym.memberships.plans.priceMissing");
  }
  return problems.title ||
    problems.uses ||
    problems.trialDays ||
    problems.locations ||
    problems.who ||
    problems.noPrice ||
    problems.notice ||
    problems.leaveEarly ||
    problems.leaveShare ||
    problems.leaveReasons ||
    Object.keys(problems.amounts).length ||
    problems.pausing ||
    Object.keys(problems.pausingOf).length ||
    problems.tooOld ||
    Object.keys(problems.prices).length ||
    Object.keys(problems.fees).length
    ? problems
    : null;
}

/** "Comes with Free assessment and a T-shirt"; null: nothing does. */
export const comesWithWords = (plan: { comesWith: string | null }): string | null =>
  plan.comesWith ? t("gym.memberships.plans.comesWithWords", { things: plan.comesWith }) : null;

/** What `savePlan` is given. A price with no amount yet is left out of a draft. */
export function inputOf(form: PlanForm, status: PlanForm["status"]): PlanInput {
  const prices = form.prices.filter((p) => amountOf(p.amount) !== null);
  const placeOf = new Map(prices.map((p, at) => [p.key, at]));
  const orNull = (typed: string) => typed.trim() || null;
  return {
    ...(form.planId ? { planId: form.planId } : {}),
    status,
    title: form.title.trim(),
    summary: orNull(form.summary),
    description: orNull(form.description),
    group: orNull(form.group),
    covers: [
      ...(form.classes || !form.sessions ? (["classes"] as const) : []),
      ...(form.sessions ? (["sessions"] as const) : []),
    ],
    uses: wholeOf(form.uses),
    per: form.per,
    classTypes: form.classes || !form.sessions ? form.classTypes : [],
    services: form.sessions ? form.services : [],
    sessionUses: form.sessions && form.uses ? wholeOf(form.sessionUses) : null,
    makeUps: form.makeUps,
    includesOnline: form.includesOnline,
    comesWith: form.comesWith,
    comesWithThing: orNull(form.comesWithThing),
    trialDays: wholeOf(form.trialDays) || null,
    payDay: form.payDay,
    payWeekday: form.payWeekday as PlanInput["payWeekday"],
    payDate: form.payDate,
    payFirst: form.payFirst,
    showAs: form.showAs,
    agesFrom: wholeOf(form.agesFrom),
    agesTo: wholeOf(form.agesTo),
    agesIn: form.agesIn,
    noticeCount: wholeOf(form.noticeCount) || null,
    noticeUnit: wholeOf(form.noticeCount) ? form.noticeUnit : null,
    leaveEarly: form.leaveEarly,
    // Each price has its own amount: the editor shows one for each contract.
    leaveAmount: null,
    leaveShare: form.leaveEarly === "share" ? wholeOf(form.leaveShare) : null,
    leaveReasons: form.leaveEarly === null ? [] : reasonsTyped(form.leaveReasons),
    worksAt: form.worksAt,
    ...(form.worksAt === "chosen" ? { locations: form.locations } : {}),
    ...whoSaved(form.who),
    ...tooOldOf(form),
    pausing: planPausingInput(form.pausing, amountOf),
    needs: form.needs,
    prices: prices.map((p) => ({
      ...(p.id ? { id: p.id } : {}),
      amount: amountOf(p.amount) ?? 0,
      unit: p.unit,
      count: p.count,
      lengthUnit: p.lengthUnit,
      length: p.lengthUnit === "none" ? null : p.length,
      next: p.next ? (placeOf.get(p.next) ?? null) : null,
      contract: p.next !== null && p.contract,
      stops: p.stops,
      leaveAmount: form.leaveEarly === "amount" && hasContract(p) ? amountOf(p.leaveAmount) : null,
      pausing: pricePausingInput(form.pausing ? p.pausing : pricePausingForm(), amountOf),
      shown: p.shown,
      at: savedAt(p.at),
      ...whoSaved(p.who),
      whoAfter: p.after ? (placeOf.get(p.after) ?? null) : null,
    })),
    fees: form.fees
      // One of a price with no amount yet goes as its price does.
      .filter((f) => amountOf(f.amount) && (f.price === null || placeOf.has(f.price)))
      .map((f) => ({
        ...(f.id ? { id: f.id } : {}),
        name: f.name.trim(),
        amount: amountOf(f.amount) ?? 0,
        at: savedAt(f.at),
        price: f.price === null ? null : (placeOf.get(f.price) ?? null),
        kept: f.kept,
      })),
  };
}

/** Under a price while it is typed: "Shown as $32 a week". Null when members see it as typed. */
export function shownAsWords(price: PriceForm, as: ShowAs, currency: string | null): string | null {
  const typed = priceOf(price);
  const every = typed && everyOf(typed);
  if (!typed || !every || !showsWeekly(typed, as)) return null;
  const week = formatRate(weeksWorth(typed.amount, every, currency), currency);
  return t("gym.memberships.plans.shownAs", { price: `${week} a week` });
}

/** What the preview says under a price's length. `leavingOn`: members are asked for the notice. */
export function afterFormWords(
  form: PlanForm,
  price: PriceForm,
  currency: string | null,
  leavingOn = false,
): string {
  const typed = priceOf(price);
  const next = form.prices.find((p) => p.key === price.next);
  const count = leavingOn ? Number(form.noticeCount) : 0;
  const notice = count > 0 ? { unit: form.noticeUnit, count } : null;
  return typed
    ? afterWords(
        typed,
        next ? priceOf(next) : null,
        currency,
        cancelWords({ notice, early: null, reasons: [] }),
      )
    : "";
}
