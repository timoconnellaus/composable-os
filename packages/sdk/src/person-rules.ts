// The `personRules` declaration (stage 146, ADR 2060): an object whose records book a Person into
// something (a class booking, an appointment), so the host asks its shared question about that
// Person before one is made: may they book, and if not, why and until when. Its manifest schema and
// contract checks live here; the host's side is packages/core/src/person-stops/.
import { z } from "zod";
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";
import { resolveFieldPath } from "./states.ts";

/**
 * A record of this object books its Person. The host asks before one enters a state of `enter`
 * (made in it, taken from the waitlist into it, or given to another Person while in it), for a
 * customer, staff, code, an AI and the host's own moves alike, and refuses with one sentence.
 *
 * - `person`: the relation (one record) to the Person it is for.
 * - `enter`: the states that count as booked, a place held or waited for included.
 * - `at`: a datetime path: when what is booked starts (`class.startsAt`). `zone`: a text path to
 *   the time zone its hours are read in; without it, the business's.
 * - `what`: paths ending in a relation: what kind of thing is booked (`class.classType`), which a
 *   limit on one person may list.
 * - `cancel`: the state the host moves a record into when staff put its Person on hold and choose
 *   to cancel what is booked. The host may move into it from the states of `enter`.
 * - `anyway`: read-only text fields that keep the reason a person on the staff gave for booking
 *   anyway, and the rules they passed. Without it nobody may book anyway.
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
  anyway?: { reason: string; rules: string };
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
    anyway: z.object({ reason: local, rules: local }).strict().optional(),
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
    if (rules.cancel !== undefined) {
      const reached = states.moves.some(
        (move) =>
          move.to === rules.cancel &&
          move.by.includes("host") &&
          (Array.isArray(move.from) ? move.from : [move.from]).some((s) => rules.enter.includes(s)),
      );
      if (!reached) {
        contract(`${at}.cancel`, `The host cannot move ${name} into "${rules.cancel}" from enter`);
      }
    }
  }
  const starts = resolveFieldPath(m, object, rules.at);
  if (starts?.type !== "datetime" || starts.many) {
    contract(`${at}.at`, `"${rules.at}" must name a datetime field`);
  }
  if (rules.zone !== undefined && resolveFieldPath(m, object, rules.zone)?.type !== "text") {
    contract(`${at}.zone`, `"${rules.zone}" must name a text field holding a time zone`);
  }
  (rules.what ?? []).forEach((p, i) => {
    const field = resolveFieldPath(m, object, p);
    if (field?.type !== "relation" || field.many) {
      contract(`${at}.what.${i}`, `"${p}" must end in a relation field (one record)`);
    }
  });
  for (const key of ["reason", "rules"] as const) {
    const field = rules.anyway?.[key];
    if (field === undefined) continue;
    const found = own(field);
    if ((found?.type !== "text" && found?.type !== "longText") || !found.readOnly) {
      contract(`${at}.anyway.${key}`, `"${field}" must be a read-only text field of ${name}`);
    }
  }
}
