// The `cancelRule` behaviour (stage 164, ADR 2240): what cancelling late, and not turning up, costs.
// One shape for everything a person books: a list of steps, each "from this moment on, it costs
// this", read from the last one that has come. A class has one step; a longer booking may have more.
// The host works out the cost, shows it before the person confirms, and settles it once
// (packages/core/src/misses/). The declaration names the pack's settings; the numbers are a
// business's own.
import { z } from "zod";
import type { FieldSpec } from "./contract.ts";
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";
import { resolveFieldPath, type WindowBound, windowBoundSchema, windowChecks } from "./states.ts";

/**
 * What a step does: the visit is used, part of the price or a set amount is paid and the rest comes
 * back (ADR 2340), or the booking can't be cancelled any more.
 */
export const CANCEL_COSTS = [
  { value: "uses", label: "It uses the visit" },
  { value: "share", label: "It costs a share of the price" },
  { value: "amount", label: "It costs a set amount" },
  { value: "no", label: "They can't cancel" },
] as const;
export type CancelCost = (typeof CANCEL_COSTS)[number]["value"];

/** What the free ones of a year are counted from. */
export const FREE_YEARS = [
  { value: "jan", label: "1 January" },
  { value: "jul", label: "1 July" },
  { value: "joined", label: "The day they joined" },
] as const;
export type FreeYear = (typeof FREE_YEARS)[number]["value"];

/** How a late cancel or a no-show was settled. */
export const MISS_OUTCOMES = [
  { value: "used", label: "Used" },
  { value: "fee", label: "Charged" },
  { value: "free", label: "Free one" },
  { value: "none", label: "Nothing counted" },
  { value: "let_off", label: "Let off" },
] as const;
export type MissOutcome = (typeof MISS_OUTCOMES)[number]["value"];

/** Why a late cancel or a no-show counts for nothing. */
export const MISS_REASONS = [
  { value: "waitlist", label: "Moved in from the waitlist too late to cancel" },
  { value: "taken", label: "Someone else took the place" },
  { value: "changed", label: "The time was changed after they booked" },
  { value: "rebooked", label: "They booked it again" },
] as const;
export type MissReason = (typeof MISS_REASONS)[number]["value"];

/** A value of the record's kind of thing, else the extension's setting: empty in both is none. */
export interface CancelValue {
  field?: string;
  setting?: string;
}

export interface CancelStep {
  /** When it begins: before the first step a cancel is free. */
  from: string | WindowBound;
  /** A choice of `CANCEL_COSTS`; `uses` when empty. */
  costs?: CancelValue;
  /** The same, for a booking paid for on its own (`sellable.moves`); empty is as everybody. */
  paidCosts?: CancelValue;
  /** An amount, in the business's currency, for the person's next payment. Empty: no fee. */
  fee?: CancelValue;
  /** With `share`: the percent of the price (`CancelRuleSpec.price`) it costs. */
  share?: CancelValue;
  /** With `amount`: what it costs, in the business's currency, never more than the price. */
  amount?: CancelValue;
  /** For a booking paid for on its own: the percent of its price that comes back as credit. */
  credit?: CancelValue;
}

/**
 * What a late cancel and a no-show cost, on an object with `states` and `personRules`.
 *
 * - `late`, `missed`: the states of a late cancel and of a no-show; `cancelled`: a free cancel.
 * - `back`: the state each goes to when the visit comes back (a free one, or staff letting them
 *   off). The host moves it; the object's `allowance` gives the use back there.
 * - `gone`: a no-show whose place the host gave to someone else before the start (ADR 2331), and the
 *   state it goes to when the visit comes back. It costs what a no-show does; its place is not held.
 * - `starts`, `ends`: of what was booked, on the record or one relation away; `title`: its name.
 * - `steps`: one to four, earliest first. One whose time has no value does not apply.
 * - `price`: where the whole price is, the first of these that has a value: a number on the record,
 *   or of what it names. A step that costs a `share` needs it.
 * - `returnsTo`: where the rest of a price already paid goes when a step costs part of it: `credit`
 *   (the default), or `payment`, back to the card that paid, as any refund: once a person approves
 *   it. One paid for at the business comes back as credit either way.
 * - `missedFee`: a no-show's amount.
 * - `feeFor`: a setting whose value `memberships` keeps fees to bookings paid from one of `holders`.
 * - `free`: how many a year cost nothing (`count`; empty is one once a fee applies), whether late
 *   cancels and no-shows each have that many (`each`), and what the year is counted from (`year`).
 * - `tooMany`: `most` in `days` days stops booking ahead for `stopDays` days; `cancels`: what they
 *   have booked in that time goes too; `sameDay`: a free place on the day may still be taken.
 * - `givesBack`: a boolean setting: the visit of one that counts for nothing comes back.
 *
 * The record needs the fields of `cancelRuleFields()`, which only the host writes. A shipped
 * pack's declaration only: it takes money and stops people booking.
 */
export interface CancelRuleSpec {
  cancelled: string;
  late: string;
  missed?: string;
  back: { late: string; missed?: string };
  gone?: { state: string; back: string };
  starts: string;
  ends: string;
  zone?: string;
  title: string;
  steps: readonly CancelStep[];
  price?: readonly string[];
  returnsTo?: "credit" | "payment";
  missedFee?: CancelValue;
  feeFor?: { setting: string; holders: readonly string[] };
  free?: { count: string; each?: string; year: string };
  tooMany?: { most: string; days: string; stopDays: string; cancels?: string; sameDay?: string };
  givesBack?: string;
}

const local = z.string().min(1).max(40);
const state = z.string().min(1).max(100);
const path = z.string().min(1).max(122);
const value = z
  .object({ field: path.optional(), setting: local.optional() })
  .strict()
  .refine((v) => v.field !== undefined || v.setting !== undefined, {
    message: "Name a field or a setting",
  });

export const cancelRuleManifestSchema = z
  .object({
    cancelled: state,
    late: state,
    missed: state.optional(),
    back: z.object({ late: state, missed: state.optional() }).strict(),
    gone: z.object({ state, back: state }).strict().optional(),
    starts: path,
    ends: path,
    zone: path.optional(),
    title: path,
    steps: z
      .array(
        z
          .object({
            from: windowBoundSchema,
            costs: value.optional(),
            paidCosts: value.optional(),
            fee: value.optional(),
            share: value.optional(),
            amount: value.optional(),
            credit: value.optional(),
          })
          .strict(),
      )
      .min(1)
      .max(4),
    price: z.array(path).min(1).max(4).optional(),
    returnsTo: z.enum(["credit", "payment"]).optional(),
    missedFee: value.optional(),
    feeFor: z
      .object({ setting: local, holders: z.array(path).min(1).max(8) })
      .strict()
      .optional(),
    free: z.object({ count: local, each: local.optional(), year: local }).strict().optional(),
    tooMany: z
      .object({
        most: local,
        days: local,
        stopDays: local,
        cancels: local.optional(),
        sameDay: local.optional(),
      })
      .strict()
      .optional(),
    givesBack: local.optional(),
  })
  .strict();
export type CancelRuleManifest = z.infer<typeof cancelRuleManifestSchema>;

/** The fields the host keeps on a booking with a `cancelRule`, spread into its `fields`. */
export function cancelRuleFields() {
  const options = (list: readonly { value: string; label: string }[]) =>
    list.map((o) => ({ ...o })) as { value: string; label: string }[];
  return {
    missedAt: {
      type: "datetime",
      label: "Missed at",
      description: "When it was cancelled late, or became a no-show. Set by the host.",
      readOnly: true,
    },
    missOutcome: {
      type: "select",
      label: "What it cost",
      description: "Set by the host once what was booked has started, or is over.",
      options: options(MISS_OUTCOMES),
      readOnly: true,
    },
    missFee: {
      type: "number",
      label: "Fee",
      description: "What was charged for it, in the business's currency.",
      readOnly: true,
    },
    missCredit: {
      type: "number",
      label: "Came back",
      description: "The part of its price that came back, in the business's currency.",
      readOnly: true,
    },
    missBack: {
      type: "boolean",
      label: "The visit came back",
      description: "It cost part of the price in place of the visit, which goes back.",
      readOnly: true,
    },
    missFree: {
      type: "boolean",
      label: "Told it was a free one",
      description: "Whoever cancelled it late read that it was one of the year's free ones.",
      readOnly: true,
    },
    missWhy: {
      type: "select",
      label: "Why nothing was counted",
      options: options(MISS_REASONS),
      readOnly: true,
    },
    letOffReason: {
      type: "text",
      label: "Why they were let off",
      readOnly: true,
    },
    letOffAt: { type: "datetime", label: "Let off at", readOnly: true },
    letOffBy: { type: "user", label: "Let off by", readOnly: true },
    bookedStart: {
      type: "datetime",
      label: "Start when booked",
      description: "When what they booked started then: a time changed since costs nothing.",
      readOnly: true,
    },
  } as const satisfies Record<string, FieldSpec>;
}

/** The names of `cancelRuleFields`: written by nobody but the host. */
export const CANCEL_RULE_FIELDS = [
  "missedAt",
  "missOutcome",
  "missFee",
  "missCredit",
  "missBack",
  "missFree",
  "missWhy",
  "letOffReason",
  "letOffAt",
  "letOffBy",
  "bookedStart",
] as const;

/** One step as it applies to a booking: from when, and what a cancel then costs. */
export interface CancelStepNow {
  /** From when, an ISO instant; null for "from the moment it was booked". */
  from: string | null;
  cost: "free" | CancelCost;
  /** In minor units of the business's currency; null for none. */
  fee: number | null;
  /** With `share` or `amount`: what it costs in place of the visit, in minor units. */
  charge: number | null;
  /** The percent of the price that comes back as credit; null for none. */
  credit: number | null;
}

/** The step a cancel at `now` meets: the last one that has begun. */
export function cancelStepAt(
  steps: readonly CancelStepNow[],
  now: string | number,
): CancelStepNow | null {
  const at = typeof now === "number" ? now : Date.parse(now);
  let found: CancelStepNow | null = null;
  for (const step of steps) {
    if (step.from === null || Date.parse(step.from) <= at) found = step;
  }
  return found;
}

/** The contract checks of an object's `cancelRule` declaration. */
export function checkObjectCancelRule(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const rule = object.cancelRule;
  if (!rule) return;
  const at = `objects.${name}.cancelRule`;
  const own = (field: string) =>
    Object.hasOwn(object.fields, field) ? object.fields[field] : undefined;
  if (!object.personRules) {
    contract(at, `${name} must declare personRules: the cost is a person's`);
  }
  const states = object.states;
  if (!states) {
    contract(at, `${name} must declare states: a late cancel is one of them`);
  } else {
    const names = new Set((own(states.field)?.options ?? []).map((o) => o.value));
    const known = (key: string, s: string | undefined) => {
      if (s !== undefined && !names.has(s)) {
        contract(`${at}.${key}`, `"${s}" is not a state of ${name}`);
      }
    };
    known("cancelled", rule.cancelled);
    known("late", rule.late);
    known("missed", rule.missed);
    known("gone.state", rule.gone?.state);
    const hostMoves = (key: string, from: string, to: string) => {
      const moves = states.moves.some(
        (move) =>
          move.to === to &&
          move.by.includes("host") &&
          (Array.isArray(move.from) ? move.from : [move.from]).includes(from),
      );
      if (!moves)
        contract(`${at}.${key}`, `The host cannot move ${name} from "${from}" to "${to}"`);
    };
    hostMoves("back.late", rule.late, rule.back.late);
    if ((rule.missed === undefined) !== (rule.back.missed === undefined)) {
      contract(`${at}.back.missed`, "missed and back.missed are given together");
    } else if (rule.missed !== undefined && rule.back.missed !== undefined) {
      hostMoves("back.missed", rule.missed, rule.back.missed);
    }
    if (rule.gone) {
      if (rule.missed === undefined) contract(`${at}.gone`, "gone is a kind of missed: name both");
      hostMoves("gone.back", rule.gone.state, rule.gone.back);
    }
  }
  // One query finds what is due, so these are on the record or on one it names.
  const relation = rule.starts.split(".").slice(0, -1).join(".");
  for (const [key, types] of [
    ["starts", ["datetime"]],
    ["ends", ["datetime"]],
    ["zone", ["timezone"]],
    ["title", ["text"]],
  ] as const) {
    const named = rule[key];
    if (named === undefined) continue;
    const field = resolveFieldPath(m, object, named);
    if (!field || field.many || !(types as readonly string[]).includes(field.type)) {
      contract(`${at}.${key}`, `"${named}" must name a ${types.join(" or ")} field`);
    } else if (key === "title") {
      // Only read, never searched by: it may be the name of what was booked.
    } else if (named.split(".").slice(0, -1).join(".") !== relation || relation.includes(".")) {
      contract(`${at}.${key}`, `${key} must be beside starts, on the record or one relation away`);
    }
  }
  const setting = (
    key: string,
    named: string | undefined,
    type: "number" | "boolean" | "select",
  ) => {
    if (named === undefined) return;
    const settings = m.settings ?? {};
    const declared = Object.hasOwn(settings, named) ? settings[named] : undefined;
    if (declared?.type !== type) {
      contract(`${at}.${key}`, `"${named}" must be a ${type} setting of ${m.id}`);
    }
  };
  const read = (
    key: string,
    from: { field?: string | undefined; setting?: string | undefined } | undefined,
    type: "number" | "select",
  ) => {
    if (!from) return;
    setting(`${key}.setting`, from.setting, type);
    const field = from.field === undefined ? undefined : resolveFieldPath(m, object, from.field);
    // An amount of money is a number too.
    const fits = field?.type === type || (type === "number" && field?.type === "currency");
    if (from.field !== undefined && !fits) {
      contract(`${at}.${key}.field`, `"${from.field}" must name a ${type} field`);
    }
    // What people are charged or refused is a person's to set: the host tells them of it as one's.
    const settings = m.settings ?? {};
    const set =
      from.setting !== undefined && Object.hasOwn(settings, from.setting)
        ? settings[from.setting]
        : undefined;
    if ((set && set.personApproves !== true) || (field && field.personApproves !== true)) {
      contract(`${at}.${key}`, "What a cancel costs must be set by a person (personApproves)");
    }
  };
  const { checkBound } = windowChecks(m, object, name, contract);
  rule.steps.forEach((step, i) => {
    checkBound(step.from as string | WindowBound, `${at}.steps.${i}.from`);
    read(`steps.${i}.costs`, step.costs, "select");
    read(`steps.${i}.paidCosts`, step.paidCosts, "select");
    read(`steps.${i}.fee`, step.fee, "number");
    read(`steps.${i}.share`, step.share, "number");
    read(`steps.${i}.amount`, step.amount, "number");
    read(`steps.${i}.credit`, step.credit, "number");
    if (step.share && !rule.price) {
      contract(`${at}.steps.${i}.share`, "A share needs price: where the whole price is");
    }
  });
  rule.price?.forEach((named, i) => {
    const field = resolveFieldPath(m, object, named);
    if (!field || field.many || (field.type !== "currency" && field.type !== "number")) {
      contract(`${at}.price.${i}`, `"${named}" must name an amount`);
    }
  });
  read("missedFee", rule.missedFee, "number");
  setting("feeFor.setting", rule.feeFor?.setting, "select");
  setting("free.count", rule.free?.count, "number");
  setting("free.each", rule.free?.each, "boolean");
  setting("free.year", rule.free?.year, "select");
  setting("tooMany.most", rule.tooMany?.most, "number");
  setting("tooMany.days", rule.tooMany?.days, "number");
  setting("tooMany.stopDays", rule.tooMany?.stopDays, "number");
  setting("tooMany.cancels", rule.tooMany?.cancels, "boolean");
  setting("tooMany.sameDay", rule.tooMany?.sameDay, "boolean");
  setting("givesBack", rule.givesBack, "boolean");
  const wanted = cancelRuleFields();
  for (const field of CANCEL_RULE_FIELDS) {
    const declared = own(field);
    if (declared?.type !== wanted[field].type || !declared.readOnly) {
      contract(
        `objects.${name}.fields.${field}`,
        `cancelRule needs the fields of cancelRuleFields()`,
      );
    }
  }
}
