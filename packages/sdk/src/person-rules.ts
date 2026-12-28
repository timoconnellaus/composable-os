// The `personRules` declaration (stage 146, ADR 2060): an object whose records book a Person into
// something (a class booking, an appointment), so the host asks its shared question about that
// Person before one is made: may they book, and if not, why and until when. Its manifest schema and
// contract checks live here; the host's side is packages/core/src/person-stops/.
import { z } from "zod";
import { PERSON_RULES } from "./anyway.ts";
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";
import { resolveFieldPath, type WindowBound, windowBoundSchema, windowChecks } from "./states.ts";

/**
 * A record of this object books its Person. The host asks before one enters a state of `enter`
 * (made in it, taken from the waitlist into it, or given to another Person while in it), for a
 * customer, staff, code, an AI and the host's own moves alike, and refuses with one sentence.
 *
 * - `person`: the relation (one record) to the Person it is for.
 * - `enter`: the states that count as booked, a place held or waited for included.
 * - `at`: a datetime path: when what is booked starts (`class.startsAt`). `zone`: a path to the
 *   timezone field its hours are read in; without it, the business's.
 * - `what`: paths ending in a relation: what kind of thing is booked (`class.classType`), which a
 *   limit on one person may list.
 * - `cancel`: the state the host moves a record into when staff put its Person on hold and choose
 *   to cancel what is booked. The host may move into it from the states of `enter`.
 * - `lose`: the state the host moves a booked record into when a suspension takes it away (stage 180,
 *   ADR 2401): its place is free for someone else and what it used stays spent. Reached from a state of
 *   `enter`, and left only for `cancel`, when staff take the suspension back.
 * - `again`: the record's own fields copied to a new one when what a suspension took is booked again.
 * - `anyway`: the read-only multi-select that keeps the rules a person on the staff let them past
 *   (`anywayFields`, which keeps the reason beside it). Without it nobody may book anyway.
 * - `came`: the state that says the Person came (stage 169, ADR 2290). A record entering it is a
 *   visit; leaving it takes the visit back. The host may move a record of `enter` into it when its
 *   Person checks in at the door. `ends`: when what is booked is over, a datetime beside `at`. `at`:
 *   the record's own field for when, which the host fills as it moves it. `paid`: the record's own
 *   money and when it was paid; while there is money and no payment, it does not open the door
 *   (ADR 2291), and they may still be marked as here. `closes`: when checking oneself in closes
 *   (stage 173, ADR 2331), the soonest of its moments; one that cannot be worked out (its number
 *   is empty) closes nothing, and with `madeBefore` it is only for a record that was in its state
 *   by then. Staff are not bound: they tick somebody at any time.
 *
 * A shipped pack's declaration only.
 */
export interface PersonRulesSpec {
  person: string;
  enter: readonly string[];
  at: string;
  zone?: string;
  what?: readonly string[];
  cancel?: string;
  lose?: string;
  again?: readonly string[];
  anyway?: string;
  came?: {
    state: string;
    ends: string;
    at?: string;
    paid?: { amount: string; at: string };
    closes?: readonly CheckInCloses[];
  };
}

/** One of the moments checking in closes (see `came`). */
export interface CheckInCloses {
  until: WindowBound;
  madeBefore?: boolean;
}

const path = z.string().min(1).max(122);
const local = z.string().min(1).max(40);
const state = z.string().min(1).max(100);

export const personRulesManifestSchema = z
  .object({
    person: local,
    enter: z.array(state).min(1).max(20),
    at: path,
    zone: path.optional(),
    what: z.array(path).min(1).max(4).optional(),
    cancel: state.optional(),
    lose: state.optional(),
    again: z.array(local).min(1).max(20).optional(),
    anyway: local.optional(),
    came: z
      .object({
        state,
        ends: path,
        at: local.optional(),
        paid: z.object({ amount: local, at: local }).strict().optional(),
        closes: z
          .array(
            z.object({ until: windowBoundSchema, madeBefore: z.boolean().optional() }).strict(),
          )
          .min(1)
          .max(4)
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type PersonRulesManifest = z.infer<typeof personRulesManifestSchema>;

/** The contract checks of an object's `personRules` declaration. */
export function checkObjectPersonRules(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const rules = object.personRules;
  if (!rules) return;
  const at = `objects.${name}.personRules`;
  const own = (field: string) =>
    Object.hasOwn(object.fields, field) ? object.fields[field] : undefined;

  const person = own(rules.person);
  if (person?.type !== "relation" || person.many || person.to !== "person") {
    contract(`${at}.person`, "person must be a relation field (one record) to person");
  }
  const states = object.states;
  if (!states) {
    contract(`${at}.enter`, `${name} must declare states: a person is booked in some of them`);
  } else {
    const names = new Set((own(states.field)?.options ?? []).map((o) => o.value));
    for (const s of rules.enter) {
      if (!names.has(s)) contract(`${at}.enter`, `"${s}" is not a state of ${name}`);
    }
    const hostReaches = (to: string) =>
      states.moves.some(
        (move) =>
          move.to === to &&
          move.by.includes("host") &&
          (Array.isArray(move.from) ? move.from : [move.from]).some((s) => rules.enter.includes(s)),
      );
    if (rules.cancel !== undefined && !hostReaches(rules.cancel)) {
      contract(`${at}.cancel`, `The host cannot move ${name} into "${rules.cancel}" from enter`);
    }
    if (rules.lose !== undefined) {
      const { lose, cancel } = rules;
      const comesBack = states.moves.some(
        (move) =>
          move.to === cancel &&
          move.by.includes("host") &&
          (Array.isArray(move.from) ? move.from : [move.from]).includes(lose),
      );
      if (!hostReaches(lose) || !comesBack) {
        contract(
          `${at}.lose`,
          `The host must be able to move ${name} into "${lose}" from enter, and from it into cancel`,
        );
      }
    }
    if (rules.came && !hostReaches(rules.came.state)) {
      contract(`${at}.came`, `The host cannot move ${name} into "${rules.came.state}" from enter`);
    }
  }
  if (rules.again && !rules.again.includes(rules.person)) {
    contract(`${at}.again`, `again must copy "${rules.person}": who it is for`);
  }
  for (const field of rules.again ?? []) {
    if (!own(field)) contract(`${at}.again`, `"${field}" is not a field of ${name}`);
  }
  const starts = resolveFieldPath(m, object, rules.at);
  if (starts?.type !== "datetime" || starts.many) {
    contract(`${at}.at`, `"${rules.at}" must name a datetime field`);
  }
  if (rules.came) {
    const ends = resolveFieldPath(m, object, rules.came.ends);
    if (ends?.type !== "datetime" || ends.many) {
      contract(`${at}.came.ends`, `"${rules.came.ends}" must name a datetime field`);
    }
    // One query finds what is on now, so both times are on the record or on one it names.
    const beside = (path: string) => path.split(".").slice(0, -1).join(".");
    if (beside(rules.came.ends) !== beside(rules.at) || beside(rules.at).includes(".")) {
      contract(`${at}.came.ends`, "ends must be beside at, on the record or one relation away");
    }
    if (rules.came.at !== undefined && own(rules.came.at)?.type !== "datetime") {
      contract(`${at}.came.at`, `"${rules.came.at}" must be a datetime field of ${name}`);
    }
    const { checkBound } = windowChecks(m, object, name, contract);
    (rules.came.closes ?? []).forEach((one, i) => {
      checkBound(one.until, `${at}.came.closes.${i}.until`);
    });
    const { paid } = rules.came;
    if (paid && own(paid.amount)?.type !== "currency") {
      contract(`${at}.came.paid`, `"${paid.amount}" must be a currency field of ${name}`);
    }
    if (paid && own(paid.at)?.type !== "datetime") {
      contract(`${at}.came.paid`, `"${paid.at}" must be a datetime field of ${name}`);
    }
  }
  if (rules.zone !== undefined && resolveFieldPath(m, object, rules.zone)?.type !== "timezone") {
    contract(`${at}.zone`, `"${rules.zone}" must name a timezone field`);
  }
  (rules.what ?? []).forEach((p, i) => {
    const field = resolveFieldPath(m, object, p);
    if (field?.type !== "relation" || field.many) {
      contract(`${at}.what.${i}`, `"${p}" must end in a relation field (one record)`);
    }
  });
  if (rules.anyway !== undefined) {
    const field = own(rules.anyway);
    const values = field?.type === "multiSelect" ? (field.options ?? []).map((o) => o.value) : [];
    if (!field?.readOnly || !PERSON_RULES.every((rule) => values.includes(rule))) {
      contract(
        `${at}.anyway`,
        `"${rules.anyway}" must be a read-only multi-select with ${PERSON_RULES.join(" and ")}`,
      );
    }
  }
}
