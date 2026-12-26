// Things lent and brought back (stage 185, ADR 2453): a belt for a class, a harness for a week, a
// locker by the month. A record that lends declares `lends` beside its `occupies`: the host picks a
// free one, says when it is due and what it costs, charges it through the person's next payment, and
// keeps a locker going until it is given up (packages/core/src/lends/). A pack composes these; no
// block or tool works out a price or decides what is free.
import { z } from "zod";
import type { FieldSpec } from "./contract.ts";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";

/** How long one is lent for: once, or until it is given up, paid each week or month. */
export const LENT_EACH = ["once", "week", "month"] as const;
export type LentEach = (typeof LENT_EACH)[number];

/** How a length lent once is counted. `visit`: to the end of that day. */
export const LENT_LENGTHS = ["visit", "hours", "days", "weeks"] as const;
export type LentLength = (typeof LENT_LENGTHS)[number];

/** The end of a loan that goes on until it is given up: no date, and never due. */
export const LENT_UNTIL_GIVEN_UP = "2999-12-31T00:00:00.000Z";

/**
 * What can be lent, as fields of the object `of` names (`hireFields` gives them).
 *
 * - `length` and `lengthUnit`: how long it is lent for once. Empty is a visit.
 * - `price`: what that costs. `weekPrice` and `monthPrice`: what keeping one costs, each week or
 *   month; empty, it is not lent that way. With either set and no `price`, it is not lent once.
 * - `open`: a boolean: people take one themselves in the app.
 * - `notBack`: what staff may charge when one isn't brought back (`lend.charge`). Never by itself.
 * - `memberPrice`, `memberPlans`: the price once for whoever holds one of the plans (`sellable`'s
 *   shape). 0 is free, for a week or a month too. They come with a part; missing, there is none.
 */
export interface LendsTerms {
  length: string;
  lengthUnit: string;
  price: string;
  weekPrice: string;
  monthPrice: string;
  open: string;
  notBack?: string;
  memberPrice?: string;
  memberPlans?: string;
}

/**
 * A record that lends one thing to one person. The object declares `occupies` too: its `thing` is
 * the unit lent (Locker 12, or a pile of eight belts shared by eight people), its times when it is
 * out, and the database never lets one go out twice.
 *
 * - `of`: the relation to what is lent (Lockers), whose fields are `terms`.
 * - `unit.of`: the unit's relation to the same record; `unit.live` the states of the unit it can be
 *   lent in; `unit.location` its location, so one is lent where it is.
 * - `person`: who has it.
 * - `each`: a select of `once`, `week` and `month`.
 * - `price`: read only: what it costs, written by the host. `paidTo`: read only: a kept one is paid
 *   to then, and charged again. `source`: read only: the booking it was lent with.
 * - `given`: read only: true when staff or a booking lent it, empty when they took it themselves, and
 *   `pooled`: read only: true for one of a shared pile. For `unique` rules (`whenEmpty`): one each of
 *   what people take themselves, and one numbered thing out at a time however late it is.
 * - `charged`: read only: what was charged for not bringing it back, written by `lend.charge`.
 * - `giveUp`: how somebody gives up one they keep by the week or month, in the app. One whose hire
 *   has one of the values `atOnce.in` in `atOnce.field` (a locker, emptied where it stands) they move
 *   to `back`, and it is free at once. Anything else is still in their bag: they set `stopped`, a
 *   boolean. It is charged no more, is due back when what they paid for ends, and stays out until
 *   staff have it. Left out: only staff end one.
 * - `notify`: the permission whose holders are told of one given up in the app (a locker to clear).
 * - `states`: `booked` (kept aside), `out`, `late`, `back` and `cancelled`.
 */
export interface LendsSpec {
  of: string;
  person: string;
  each: string;
  price: string;
  paidTo: string;
  source: string;
  given: string;
  pooled: string;
  charged?: string;
  terms: LendsTerms;
  unit: { of: string; live: readonly string[]; location?: string };
  giveUp?: { stopped: string; atOnce: { field: string; in: readonly string[] } };
  notify?: string;
  states: { booked: string; out: string; late: string; back: string; cancelled: string };
}

const local = z.string().min(1).max(40);
const state = z.string().min(1).max(100);

export const lendsManifestSchema = z
  .object({
    of: local,
    person: local,
    each: local,
    price: local,
    paidTo: local,
    source: local,
    given: local,
    pooled: local,
    charged: local.optional(),
    terms: z
      .object({
        length: local,
        lengthUnit: local,
        price: local,
        weekPrice: local,
        monthPrice: local,
        open: local,
        notBack: local.optional(),
        memberPrice: local.optional(),
        memberPlans: local.optional(),
      })
      .strict(),
    unit: z
      .object({ of: local, live: z.array(state).min(1).max(20), location: local.optional() })
      .strict(),
    giveUp: z
      .object({
        stopped: local,
        atOnce: z.object({ field: local, in: z.array(state).min(1).max(20) }).strict(),
      })
      .strict()
      .optional(),
    notify: z.string().min(3).max(100).optional(),
    states: z
      .object({ booked: state, out: state, late: state, back: state, cancelled: state })
      .strict(),
  })
  .strict();
export type LendsManifest = z.infer<typeof lendsManifestSchema>;

/** What can be lent: how long for and what it costs, spread into its object's `fields`. */
export function hireFields() {
  return {
    length: {
      type: "number",
      label: "For",
      description: "How long one is lent for. Empty: until the end of the day.",
      min: 1,
      max: 365,
      step: 1,
    },
    lengthUnit: {
      type: "select",
      label: "Counted in",
      default: "visit",
      options: [
        { value: "visit", label: "Visits" },
        { value: "hours", label: "Hours" },
        { value: "days", label: "Days" },
        { value: "weeks", label: "Weeks" },
      ] as { value: string; label: string }[],
    },
    price: {
      type: "currency",
      label: "Price",
      description: "What one costs each time. Empty: free, or not lent this way when kept.",
      personApproves: true,
    },
    weekPrice: {
      type: "currency",
      label: "Price each week",
      description:
        "What keeping one costs each week, until it is given up. Empty: not by the week.",
      personApproves: true,
    },
    monthPrice: {
      type: "currency",
      label: "Price each month",
      description:
        "What keeping one costs each month, until it is given up. Empty: not by the month.",
      personApproves: true,
    },
    open: {
      type: "boolean",
      label: "People can take one in the app",
      default: false,
      personApproves: true,
    },
  } as const satisfies Record<string, FieldSpec>;
}

/** The names `hireFields` gives, with the two a part adds. */
export const HIRE_TERMS: LendsTerms = {
  length: "length",
  lengthUnit: "lengthUnit",
  price: "price",
  weekPrice: "weekPrice",
  monthPrice: "monthPrice",
  open: "open",
  memberPrice: "memberPrice",
  memberPlans: "memberPlans",
};

/** The fields of a record that lends which the host writes, spread into its `fields`. */
export function loanFields() {
  return {
    each: {
      type: "select",
      label: "Paid",
      default: "once",
      options: [
        { value: "once", label: "Once" },
        { value: "week", label: "Each week" },
        { value: "month", label: "Each month" },
      ] as { value: string; label: string }[],
      description: "Once, or each week or month until it is given up.",
    },
    price: {
      type: "currency",
      label: "Price",
      readOnly: true,
      description: "What it costs, worked out by the host.",
    },
    paidTo: {
      type: "datetime",
      label: "Paid to",
      readOnly: true,
      description: "A kept one: when the next week or month is charged.",
    },
    source: {
      type: "text",
      label: "Lent with",
      readOnly: true,
      description: "The booking it was borrowed with.",
    },
    given: {
      type: "boolean",
      label: "Given by staff",
      readOnly: true,
      description: "Lent at the desk or with a booking. Empty: they took it themselves.",
    },
    pooled: { type: "boolean", label: "One of several", readOnly: true },
    stopped: {
      type: "boolean",
      label: "Given up",
      description: "A kept one that is charged no more. It is out until it is brought back.",
    },
  } as const satisfies Record<string, FieldSpec>;
}

const own = (o: ObjectManifest | undefined, name: string): FieldManifest | undefined =>
  o && Object.hasOwn(o.fields, name) ? o.fields[name] : undefined;

/** Reports problems with `objects.<name>.lends` through `contract`. */
export function checkObjectLends(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const { lends } = object;
  if (!lends) return;
  const at = `objects.${name}.lends`;
  const target = (o: ObjectManifest | undefined, field: string) => {
    const f = own(o, field);
    const to = f?.type === "relation" && !f.many ? f.to : undefined;
    return to?.startsWith(`${m.id}.`) ? { to, object: m.objects[to.slice(m.id.length + 1)] } : null;
  };
  const occupies = object.occupies;
  if (!occupies) {
    contract(at, `${name} must declare occupies: what is lent is taken for its time`);
    return;
  }
  const of = target(object, lends.of);
  if (!of?.object) {
    contract(`${at}.of`, `"${lends.of}" must be a relation to one record of this extension`);
  }
  const unit = target(object, occupies.thing);
  const back = target(unit?.object, lends.unit.of);
  if (!back || back.to !== of?.to) {
    contract(
      `${at}.unit.of`,
      `"${lends.unit.of}" must be the unit's relation to ${of?.to ?? "it"}`,
    );
  }
  if (lends.unit.location !== undefined) {
    const f = own(unit?.object, lends.unit.location);
    if (f?.type !== "relation" || f.many || f.to !== "location") {
      contract(`${at}.unit.location`, `"${lends.unit.location}" must be a relation to a location`);
    }
  }
  const unitStates = own(unit?.object, unit?.object?.states?.field ?? "")?.options ?? [];
  for (const live of lends.unit.live) {
    if (!unitStates.some((o) => o.value === live)) {
      contract(`${at}.unit.live`, `"${live}" is not a state of the unit`);
    }
  }
  const person = own(object, lends.person);
  if (person?.type !== "relation" || person.many || person.to !== "person") {
    contract(`${at}.person`, `"${lends.person}" must be a relation (one record) to person`);
  }
  const values = (own(object, lends.each)?.options ?? []).map((o) => o.value);
  if (!LENT_EACH.every((e) => values.includes(e))) {
    contract(`${at}.each`, `"${lends.each}" must be a select of ${LENT_EACH.join(", ")}`);
  }
  for (const [key, type] of [
    ["price", "currency"],
    ["paidTo", "datetime"],
    ["source", "text"],
    ["given", "boolean"],
    ["pooled", "boolean"],
  ] as const) {
    const f = own(object, lends[key]);
    if (f?.type !== type || !f.readOnly) {
      contract(`${at}.${key}`, `"${lends[key]}" must be a read-only ${type} field`);
    }
  }
  for (const [key, type] of [
    ["length", "number"],
    ["lengthUnit", "select"],
    ["price", "currency"],
    ["weekPrice", "currency"],
    ["monthPrice", "currency"],
    ["open", "boolean"],
  ] as const) {
    if (of?.object && own(of.object, lends.terms[key])?.type !== type) {
      contract(`${at}.terms.${key}`, `"${lends.terms[key]}" must be a ${type} field of ${of.to}`);
    }
  }
  // Charging for one not brought back: the amount set and the amount charged go together.
  if (Boolean(lends.terms.notBack) !== Boolean(lends.charged)) {
    contract(at, "terms.notBack and charged are declared together");
  } else if (lends.terms.notBack && lends.charged) {
    if (of?.object && own(of.object, lends.terms.notBack)?.type !== "currency") {
      contract(`${at}.terms.notBack`, `"${lends.terms.notBack}" must be a currency field`);
    }
    const f = own(object, lends.charged);
    if (f?.type !== "currency" || !f.readOnly) {
      contract(`${at}.charged`, `"${lends.charged}" must be a read-only currency field`);
    }
  }
  if (lends.giveUp) {
    const { stopped, atOnce } = lends.giveUp;
    const f = own(object, stopped);
    if (f?.type !== "boolean" || f.readOnly) {
      contract(`${at}.giveUp.stopped`, `"${stopped}" must be a boolean field people can set`);
    }
    const kinds = own(of?.object, atOnce.field)?.options ?? [];
    for (const value of atOnce.in) {
      if (of?.object && !kinds.some((o) => o.value === value)) {
        contract(`${at}.giveUp.atOnce`, `"${value}" is not one of ${of.to}'s "${atOnce.field}"`);
      }
    }
  }
  // These two come with a part (the pack with the plans): checked when they are there.
  const member = own(of?.object, lends.terms.memberPrice ?? "");
  if (member && member.type !== "currency") {
    contract(`${at}.terms.memberPrice`, `"${lends.terms.memberPrice}" must be a currency field`);
  }
  const plans = own(of?.object, lends.terms.memberPlans ?? "");
  if (plans && (plans.type !== "relation" || !plans.many)) {
    contract(
      `${at}.terms.memberPlans`,
      `"${lends.terms.memberPlans}" must be a relation to many records`,
    );
  }
  const states = new Set(
    (own(object, object.states?.field ?? "")?.options ?? []).map((o) => o.value),
  );
  for (const [key, value] of Object.entries(lends.states)) {
    if (!states.has(value)) contract(`${at}.states.${key}`, `"${value}" is not a state of ${name}`);
  }
  for (const key of ["booked", "out", "late"] as const) {
    if (!occupies.live.includes(lends.states[key])) {
      contract(`${at}.states.${key}`, `"${lends.states[key]}" must be one of occupies.live`);
    }
  }
  for (const key of ["back", "cancelled"] as const) {
    if (occupies.live.includes(lends.states[key])) {
      contract(`${at}.states.${key}`, `"${lends.states[key]}" must not be one of occupies.live`);
    }
  }
}
