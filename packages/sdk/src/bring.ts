// What to bring (stage 179, ADRs 2390 and 2391): the gear a class type, a one to one or a room asks
// for, and the lines worth knowing before it. An object says it has them with `bring`; an item of
// gear declares `gear` (must have or nice to have; bring your own, borrow, buy); a record someone is
// on declares `bringOf` (a booking, an appointment) and keeps what they said. The host asks, prices
// and refuses (packages/core/src/bring/); a pack composes these and no block works out a price.
import { z } from "zod";
import { GEAR_WAYS, KNOW_UNITS } from "./bring-words.ts";
import type { FieldSpec } from "./contract.ts";
import type { DocumentSchema } from "./document.ts";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";
import { moveOrigins } from "./states.ts";

/** The most things one page asks for, and the most lines of "Good to know". */
export const GEAR_MAX = 20;
export const KNOW_MAX = 20;
export const KNOW_LINE_MAX = 140;

/**
 * A thing people need (grip socks): five of the object's own fields, and two that come with a part.
 * `gearFields` gives them.
 *
 * - `must`: true or false: nobody books without saying how they have it.
 * - `borrow`: true or false: it can be borrowed; `borrowPrice` what that costs, empty for free.
 * - `start`: a select of `none`, `borrow` and `buy`: what everybody starts on until they say.
 * - `buy`: a relation to one thing of an object that is sold (a shop's size or colour); its price
 *   is read from that object. Its field may be missing: nothing to buy without the pack that sells.
 * - `lend`: a relation to what is lent (ADR 2454), whose record that lends declares `lends`: borrowing
 *   one keeps one aside for the booking, and it can't be borrowed when none is free. Its field may be
 *   missing, or empty on a thing: nobody counts what is borrowed.
 * - `freeWith`: a relation to many plans; borrowing or buying costs nothing to whoever holds one.
 */
export interface GearSpec {
  must: string;
  borrow: string;
  borrowPrice: string;
  start: string;
  buy?: string;
  lend?: string;
  freeWith?: string;
}

/** Where a record keeps what people should bring: its gear, and its "Good to know" lines. */
export interface BringSpec {
  /** A relation to many records of an object that declares `gear`. */
  gear?: string;
  /** A document field made with `knowField`. */
  know?: string;
}

/**
 * What a person says they have, kept on what they booked.
 *
 * - `person`: whose it is.
 * - `of`: the paths to the records with `bring` (`class.classType`, `class.room`).
 * - `at`: the path to when it is, for a plan that makes something free.
 * - `until`: the path to when it ends: what is borrowed for it is due back then.
 * - `choices`: the document field made with `gearChoicesField`, which the customer writes: which way
 *   each thing. The host writes the names and prices in it, whatever was sent.
 * - `due`: a read-only number: what it all comes to.
 * - `paid`: a read-only select of `with_booking` and `at_desk`; empty while something is due.
 * - `enter`: the states a caller must have answered to enter.
 * - `leave`: the states of somebody not coming after all: what was kept for them is free again.
 * - `unless`: a true or false field of the record: while it is true nothing is asked (a class joined
 *   online needs nothing from the studio).
 */
export interface BringOfSpec {
  person: string;
  of: readonly string[];
  at?: string;
  until?: string;
  choices: string;
  due: string;
  paid: string;
  enter: readonly string[];
  leave?: readonly string[];
  unless?: string;
}

export const GEAR_STARTS = ["none", "borrow", "buy"] as const;
export const GEAR_PAID = ["with_booking", "at_desk"] as const;

const local = z.string().max(40);
const path = z.string().min(1).max(121);

export const gearManifestSchema = z
  .object({
    must: local,
    borrow: local,
    borrowPrice: local,
    start: local,
    buy: local.optional(),
    lend: local.optional(),
    freeWith: local.optional(),
  })
  .strict();
export type GearManifest = z.infer<typeof gearManifestSchema>;

export const bringManifestSchema = z
  .object({ gear: local.optional(), know: local.optional() })
  .strict();
export type BringManifest = z.infer<typeof bringManifestSchema>;

export const bringOfManifestSchema = z
  .object({
    person: local,
    of: z.array(path).min(1).max(4),
    at: path.optional(),
    until: path.optional(),
    choices: local,
    due: local,
    paid: local,
    enter: z.array(local).min(1).max(20),
    leave: z.array(local).min(1).max(20).optional(),
    unless: local.optional(),
  })
  .strict();
export type BringOfManifest = z.infer<typeof bringOfManifestSchema>;

/** The fields of an item of gear, spread into its object's `fields` beside its name. */
export function gearFields() {
  return {
    must: {
      type: "boolean",
      label: "Must have",
      description: "Nobody books without saying how they have it. Off: it is nice to have.",
      default: false,
      personApproves: true,
    },
    borrow: {
      type: "boolean",
      label: "Can be borrowed",
      default: false,
      personApproves: true,
    },
    borrowPrice: {
      type: "number",
      label: "Borrow price",
      description: "What borrowing it costs, in the organisation's currency. Empty: free.",
      min: 0,
      max: 10_000,
      step: 0.01,
      personApproves: true,
    },
    start: {
      type: "select",
      label: "Everybody starts on",
      description:
        "What is picked for them before they say. They can always change it to their own.",
      default: "none",
      options: [
        { value: "none", label: "Nothing, they pick" },
        { value: "borrow", label: "Borrow" },
        { value: "buy", label: "Buy" },
      ] as { value: string; label: string }[],
      personApproves: true,
    },
  } as const satisfies Record<string, FieldSpec>;
}

/** The declaration that goes with `gearFields`, and with the two relations a part adds. */
export const GEAR: GearSpec = {
  must: "must",
  borrow: "borrow",
  borrowPrice: "borrowPrice",
  start: "start",
  buy: "buy",
  lend: "lend",
  freeWith: "freeWith",
};

const KNOW_SCHEMA = {
  root: {
    type: "object",
    fields: {
      lines: {
        type: "array",
        max: KNOW_MAX,
        of: {
          type: "object",
          fields: {
            text: { type: "text", min: 1, max: KNOW_LINE_MAX, noMarkup: true },
            when: { type: "choice", options: ["before", "early"], optional: true },
            amount: { type: "number", min: 1, max: 999, integer: true, optional: true },
            unit: { type: "choice", options: KNOW_UNITS, optional: true },
          },
        },
      },
    },
  },
} as const satisfies DocumentSchema;

/** "Good to know": short lines, some with a time ("No shaving in the 12 hours before"). */
export function knowField() {
  return {
    type: "document",
    label: "Good to know",
    description:
      "Short lines people read before they book and in their reminder. A line may have a time: " +
      "No shaving in the 12 hours before, Arrive 10 minutes early.",
    schema: KNOW_SCHEMA,
    maxBytes: 16_384,
  } as const satisfies FieldSpec;
}

const CHOICES_SCHEMA = {
  root: {
    type: "object",
    fields: {
      items: {
        type: "array",
        max: GEAR_MAX,
        unique: "item",
        of: {
          type: "object",
          fields: {
            item: { type: "text", min: 1, max: 64, description: "The thing's id" },
            way: {
              type: "choice",
              options: GEAR_WAYS,
              optional: true,
              description: "own, borrow, buy, or none (goes without). Left out: not said",
            },
            name: { type: "text", max: 200, optional: true, description: "Written by the host" },
            must: { type: "boolean", optional: true, description: "Written by the host" },
            price: { type: "number", min: 0, optional: true, description: "Written by the host" },
          },
        },
      },
    },
  },
} as const satisfies DocumentSchema;

/** The three fields of a record that keeps what its person said, spread into its `fields`. */
export function gearChoiceFields() {
  return {
    gear: {
      type: "document",
      label: "Gear",
      description:
        "What they said about each thing they need: their own, borrow or buy. The host writes " +
        "the names and prices.",
      schema: CHOICES_SCHEMA,
      maxBytes: 16_384,
    },
    gearDue: {
      type: "number",
      label: "Gear to pay",
      description: "What the gear they borrow or buy comes to, worked out by the host.",
      readOnly: true,
    },
    gearPaid: {
      type: "select",
      label: "Gear paid",
      description: "Paid with the booking, or at the desk. Empty: nothing paid yet.",
      options: [
        { value: "with_booking", label: "With the booking" },
        { value: "at_desk", label: "At the desk" },
      ] as { value: string; label: string }[],
      readOnly: true,
    },
  } as const satisfies Record<string, FieldSpec>;
}

/** What the adult with a child said for the place made with the child's (`agesOf.adult.gear`). */
export function adultGearField() {
  return {
    adultGear: {
      type: "document",
      label: "Gear for the adult",
      description:
        "What was said about the gear of the adult with them, for the adult's own booking made " +
        "with this one. Changed on the adult's booking after.",
      schema: CHOICES_SCHEMA,
      maxBytes: 16_384,
    },
  } as const satisfies Record<string, FieldSpec>;
}

/** The names `gearChoiceFields` gives, for `bringOf`. */
export const GEAR_CHOICES = { choices: "gear", due: "gearDue", paid: "gearPaid" } as const;

const own = (o: ObjectManifest, name: string): FieldManifest | undefined =>
  Object.hasOwn(o.fields, name) ? o.fields[name] : undefined;

/** The object of this extension a relation goes to. */
const goesTo = (m: ExtensionManifest, field: FieldManifest | undefined) =>
  field?.type === "relation" && field.to?.startsWith(`${m.id}.`)
    ? m.objects[field.to.slice(m.id.length + 1)]
    : undefined;

function reach(m: ExtensionManifest, object: ObjectManifest, declared: string) {
  let on: ObjectManifest | undefined = object;
  const parts = declared.split(".");
  if (parts.length > 3) return null;
  for (const [i, part] of parts.entries()) {
    const field: FieldManifest | undefined = on ? own(on, part) : undefined;
    if (!field) return null;
    if (i === parts.length - 1) return field;
    if (field.many) return null;
    on = goesTo(m, field);
  }
  return null;
}

const optionsOf = (field: FieldManifest | undefined) =>
  field?.type === "select" ? (field.options ?? []).map((o) => o.value) : [];

/** Reports problems with `gear`, `bring` and `bringOf` of `objects.<name>` through `contract`. */
export function checkObjectBring(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  if (object.gear) {
    const at = `objects.${name}.gear`;
    const { gear } = object;
    for (const key of ["must", "borrow"] as const) {
      if (own(object, gear[key])?.type !== "boolean") {
        contract(`${at}.${key}`, `"${gear[key]}" must be a true or false field`);
      }
    }
    if (own(object, gear.borrowPrice)?.type !== "number") {
      contract(`${at}.borrowPrice`, `"${gear.borrowPrice}" must be a number field`);
    }
    const starts = optionsOf(own(object, gear.start));
    if (!GEAR_STARTS.every((s) => starts.includes(s))) {
      contract(`${at}.start`, `"${gear.start}" must be a select of ${GEAR_STARTS.join(", ")}`);
    }
    // These two come with a part (the pack that sells, the pack with the plans): checked when there.
    for (const [key, many] of [
      ["buy", false],
      ["lend", false],
      ["freeWith", true],
    ] as const) {
      const field = gear[key] === undefined ? undefined : own(object, gear[key]);
      if (field && (field.type !== "relation" || Boolean(field.many) !== many)) {
        contract(
          `${at}.${key}`,
          `"${gear[key]}" must be a relation to ${many ? "many records" : "one record"}`,
        );
      }
    }
  }
  if (object.bring) {
    const at = `objects.${name}.bring`;
    const { gear, know } = object.bring;
    if (gear === undefined && know === undefined) contract(at, "Name gear, know or both");
    if (gear !== undefined) {
      const field = own(object, gear);
      if (!field?.many || !goesTo(m, field)?.gear) {
        contract(
          `${at}.gear`,
          `"${gear}" must be a relation to many of this extension's records that declare gear`,
        );
      }
    }
    if (know !== undefined && own(object, know)?.type !== "document") {
      contract(`${at}.know`, `"${know}" must be a document field (knowField)`);
    }
  }
  const declared = object.bringOf;
  if (!declared) return;
  const at = `objects.${name}.bringOf`;
  const person = own(object, declared.person);
  if (person?.type !== "relation" || person.many || person.to !== "person") {
    contract(`${at}.person`, "person must be a relation field (one record) to person");
  }
  for (const [i, of] of declared.of.entries()) {
    const field = reach(m, object, of);
    if (!field || field.many || !goesTo(m, field)?.bring) {
      contract(
        `${at}.of.${i}`,
        `"${of}" must reach one of this extension's objects that declares bring, at most two relations away`,
      );
    }
  }
  for (const key of ["at", "until"] as const) {
    const to = declared[key];
    if (to !== undefined && reach(m, object, to)?.type !== "datetime") {
      contract(`${at}.${key}`, `"${to}" must reach a time`);
    }
  }
  if (own(object, declared.choices)?.type !== "document") {
    contract(`${at}.choices`, `"${declared.choices}" must be a document field (gearChoiceFields)`);
  }
  const due = own(object, declared.due);
  if (due?.type !== "number" || !due.readOnly) {
    contract(`${at}.due`, `"${declared.due}" must be a read-only number`);
  }
  const paid = own(object, declared.paid);
  if (!paid?.readOnly || !GEAR_PAID.every((p) => optionsOf(paid).includes(p))) {
    contract(
      `${at}.paid`,
      `"${declared.paid}" must be a read-only select of ${GEAR_PAID.join(" and ")}`,
    );
  }
  if (declared.unless !== undefined && own(object, declared.unless)?.type !== "boolean") {
    contract(`${at}.unless`, `"${declared.unless}" must be a true or false field`);
  }
  const states = object.states
    ? new Set([
        object.states.initial,
        ...object.states.moves.flatMap((move) => [...moveOrigins(move), move.to]),
      ])
    : null;
  if (!states) contract(`${at}.enter`, `enter names states, and ${name} declares none`);
  for (const key of ["enter", "leave"] as const) {
    for (const [i, state] of (declared[key] ?? []).entries()) {
      if (states && !states.has(state)) {
        contract(`${at}.${key}.${i}`, `"${state}" is not a state of ${name}`);
      }
    }
  }
}
