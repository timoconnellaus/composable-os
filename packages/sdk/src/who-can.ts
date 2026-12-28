// Who can have it (stage 170, ADR 2300): who an offer, a plan, a price, a pass or an event is for,
// beside its ages. An object declares `whoCan` and gets one list, more than one ticked: new people,
// people coming back, locals, people with proof, families, people on chosen plans. The host answers
// it wherever someone buys, for every caller, about the person who will hold it. Nothing ticked:
// anyone, as before.
//
// How ticks combine: the first two say what someone's past here is, the rest who they are. Someone
// fits when they are any of the ticked ones in each half that has a tick: "New people" and "Locals"
// is a new person who lives nearby; "Locals" and "Families" is either.
//
// An object declares `joined` when a record of it means its person has been here: a membership, a
// pass, a class attended. That is what "new" and "coming back" are read from.
//
// Its declarations, manifest schemas and contract checks live here; the host's side is
// packages/core/src/who-can/; the words, with no schema, are in who-words.ts.
import { z } from "zod";
import type { FieldSpec } from "./contract.ts";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";
import { WHO_AWAY_MAX, WHO_CAN, WHO_CAN_LABELS, type WhoCan } from "./who-words.ts";

/** The registry name of the kinds of proof a business takes (Student, Senior). */
export const PROOF_OBJECT = "proof";

/**
 * Who a record is for (ADR 2300): fields of the object. `whoFields` gives them.
 *
 * - `who`: a multi-select whose options are among WHO_CAN. Empty: anyone.
 * - `away`: a whole number, for `returning`: months with no plan and no pass. Empty: 1.
 * - `postcodes`: a text field, for `locals`: postcodes with commas or spaces between.
 * - `proofs`: a relation (many) to `proof`, for `proof`: any one of them. Empty: any kind.
 * - `plans`: a relation (many) to a plan object, for `members`. Empty: any plan. It may be a field a
 *   part adds: while the part is off, `members` is anyone on a plan.
 */
export interface WhoCanSpec {
  who: string;
  away: string;
  postcodes: string;
  proofs: string;
  plans?: string;
}

/**
 * A record that means its person has been here (ADR 2300).
 *
 * - `person`: the relation to the Person.
 * - `states`: the states that count; left out: every state (or none declared).
 * - `live`: the states in which they are here now, until `until` passes or its allowance is spent.
 *   Left out: none, it is something that happened (a class attended).
 * - `until`: the date or time it ends; left out or empty, the day it was made.
 * - `plan`: the relation to the plan it is on, for `members`.
 */
export interface JoinedSpec {
  person: string;
  states?: readonly string[];
  /** A boolean field: a record with it true says nothing of having been here (a free first class). */
  unless?: string;
  live?: readonly string[];
  until?: string;
  plan?: string;
}

const fieldName = z.string().min(1).max(40);

export const whoCanManifestSchema = z
  .object({
    who: fieldName,
    away: fieldName,
    postcodes: fieldName,
    proofs: fieldName,
    plans: fieldName.optional(),
  })
  .strict();
export type WhoCanManifest = z.infer<typeof whoCanManifestSchema>;

export const joinedManifestSchema = z
  .object({
    person: fieldName,
    states: z.array(z.string().min(1).max(100)).min(1).max(20).optional(),
    unless: fieldName.optional(),
    live: z.array(z.string().min(1).max(100)).min(1).max(20).optional(),
    until: fieldName.optional(),
    plan: fieldName.optional(),
  })
  .strict();
export type JoinedManifest = z.infer<typeof joinedManifestSchema>;

/** The options of `whoCan`. */
const whoOptions = (values: readonly WhoCan[]) =>
  values.map((value) => ({ value, label: WHO_CAN_LABELS[value] })) as {
    value: string;
    label: string;
  }[];

/**
 * The field naming the plans something is for, for an object with `whoCan`. A pack that may run
 * without the pack whose plans they are declares it in a part that needs that pack (ADR 1130).
 */
export function whoPlansField<const P extends string>(plans: P) {
  return {
    whoPlans: {
      type: "relation",
      label: "On these plans",
      to: plans,
      many: true,
      description: "For People on a plan. Empty: any plan.",
      personApproves: true,
    },
  } as const satisfies Record<string, FieldSpec>;
}

/** The fields an object with `whoCan` has, spread into its `fields`; `whoPlansField` goes with them. */
export function whoFields() {
  return {
    whoCan: {
      type: "multiSelect",
      label: "Who can have it",
      description: "Empty: anyone. The host asks when someone buys, wherever they buy.",
      options: whoOptions(WHO_CAN),
      personApproves: true,
    },
    whoAway: {
      type: "number",
      label: "Months away",
      description: "For Coming back: no plan or pass in this many months. Empty: 1.",
      min: 1,
      max: WHO_AWAY_MAX,
      step: 1,
      personApproves: true,
    },
    whoPostcodes: {
      type: "text",
      label: "Postcodes",
      description: "For Locals: 2261, 2260, 2250.",
      personApproves: true,
    },
    whoProofs: {
      type: "relation",
      label: "Proof of",
      to: PROOF_OBJECT,
      many: true,
      description: "For People with proof: any one of these. Empty: any kind.",
      personApproves: true,
    },
  } as const satisfies Record<string, FieldSpec>;
}

/** The declaration that goes with `whoFields`. */
export const WHO_CAN_FIELDS: WhoCanSpec = {
  who: "whoCan",
  away: "whoAway",
  postcodes: "whoPostcodes",
  proofs: "whoProofs",
  plans: "whoPlans",
};

const own = (o: ObjectManifest, local: string): FieldManifest | undefined =>
  Object.hasOwn(o.fields, local) ? o.fields[local] : undefined;

/** The field a declared part of the pack adds to one of its own objects (ADR 1130), or undefined. */
export function fieldInPart(
  m: ExtensionManifest,
  object: string,
  local: string,
): FieldManifest | undefined {
  for (const part of Object.values(m.parts ?? {})) {
    const fields = part.fields?.[`${m.id}.${object}`] ?? part.fields?.[object];
    if (fields && Object.hasOwn(fields, local)) return fields[local];
  }
  return undefined;
}

/** Reports problems with `objects.<name>.whoCan` and `objects.<name>.joined` through `contract`. */
export function checkObjectWhoCan(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const spec = object.whoCan;
  if (spec) {
    const at = `objects.${name}.whoCan`;
    const who = own(object, spec.who);
    const values = who?.type === "multiSelect" ? (who.options ?? []).map((o) => o.value) : [];
    if (!values.length || values.some((v) => !(WHO_CAN as readonly string[]).includes(v))) {
      contract(
        `${at}.who`,
        `"${spec.who}" must be a multi-select whose options are among ${WHO_CAN.join(", ")}`,
      );
    }
    const away = own(object, spec.away);
    if (away?.type !== "number" || away.step !== 1) {
      contract(`${at}.away`, `"${spec.away}" must be a number field in whole steps`);
    }
    if (own(object, spec.postcodes)?.type !== "text") {
      contract(`${at}.postcodes`, `"${spec.postcodes}" must be a text field`);
    }
    const proofs = own(object, spec.proofs);
    if (proofs?.type !== "relation" || !proofs.many || proofs.to !== PROOF_OBJECT) {
      contract(`${at}.proofs`, `"${spec.proofs}" must be a relation field (many) to proof`);
    }
    if (spec.plans !== undefined) {
      const plans = own(object, spec.plans) ?? fieldInPart(m, name, spec.plans);
      if (plans?.type !== "relation" || !plans.many) {
        contract(`${at}.plans`, `"${spec.plans}" must be a relation field (many) to a plan object`);
      }
    }
  }
  const joined = object.joined;
  if (!joined) return;
  const at = `objects.${name}.joined`;
  const person = own(object, joined.person);
  if (person?.type !== "relation" || person.many || person.to !== "person") {
    contract(`${at}.person`, "person must be a relation field (one record) to person");
  }
  if (joined.unless !== undefined && own(object, joined.unless)?.type !== "boolean") {
    contract(`${at}.unless`, `"${joined.unless}" must be a boolean field`);
  }
  if (joined.until !== undefined) {
    const type = own(object, joined.until)?.type;
    if (type !== "date" && type !== "datetime") {
      contract(`${at}.until`, `"${joined.until}" must be a date or datetime field`);
    }
  }
  if (joined.plan !== undefined) {
    const plan = own(object, joined.plan);
    if (plan?.type !== "relation" || plan.many) {
      contract(`${at}.plan`, `"${joined.plan}" must be a relation field (one record) to a plan`);
    }
  }
  const field = object.states ? own(object, object.states.field) : undefined;
  const states = new Set((field?.options ?? []).map((o) => o.value));
  for (const key of ["states", "live"] as const) {
    for (const [i, state] of (joined[key] ?? []).entries()) {
      if (!states.has(state)) contract(`${at}.${key}.${i}`, `"${state}" is not a state of ${name}`);
    }
  }
}
