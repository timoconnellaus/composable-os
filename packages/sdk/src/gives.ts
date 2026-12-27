// The `gives` declaration (stage 154, ADR 2141): a value kept on the record a claimant points to (a
// class's online link) that its customer is given only while they hold a place, and only between two
// moments. Its manifest schema and contract checks live here; the host's side, which answers it and
// nothing else does, is packages/core/src/visibility/gives.ts.
import { z } from "zod";
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";
import { resolveFieldPath, type WindowBound, windowBoundSchema, windowChecks } from "./states.ts";

/**
 * A choice made on one record or, where it is empty there, on another (ADR 2141): the first of
 * `first` (select fields, each named as a window's `at` is) that has a value holds one of `in`.
 * "Joined online too: the class's own answer, else its class type's": `{ first: ["class.online",
 * "class.classType.online"], in: ["also", "only"] }`.
 */
export interface FirstChoice {
  first: readonly string[];
  in: readonly string[];
}

/**
 * A value the host gives a record's customer (ADR 2141): a booked class's online link.
 *
 * - `value`: text or url fields, each named as a window's `at` is (`class.onlineLink`); the first
 *   with a value is given, an address that isn't https only where no later one is. A url has the
 *   format `web`: it is opened on the customer's own device. None of them may be in any object's
 *   `public`, `signedIn`, `customerVia` or `customer` read: no list, get or search answers it to an outsider.
 * - `live`: the states of this object in which its customer is given it (booked).
 * - `when` (optional): only while this holds (the class can be joined online).
 * - `opens` and `closes`: from `opens` (inclusive) until `closes` (exclusive), by the host's clock.
 *
 * The object declares a `customer` and `states`. `my.given` answers it for one record of the
 * caller's own (or a live dependant's, where the object opens to guardians); `capacity.get` tells
 * anyone who may ask about the places when it opens, never the value.
 */
export interface GivenValueSpec {
  value: readonly string[];
  live: readonly string[];
  when?: FirstChoice;
  opens: string | WindowBound;
  closes: string | WindowBound;
}

/** The values an object gives, each by its key. */
export type GivesSpec = Readonly<Record<string, GivenValueSpec>>;

const path = z.string().min(1).max(122);

export const firstChoiceSchema = z
  .object({
    first: z.array(path).min(1).max(4),
    in: z.array(z.string().min(1).max(100)).min(1).max(20),
  })
  .strict();

export const givesManifestSchema = z.record(
  z.string().regex(/^[a-z][a-zA-Z0-9]{0,39}$/),
  z
    .object({
      value: z.array(path).min(1).max(4),
      live: z.array(z.string().min(1).max(100)).min(1).max(20),
      when: firstChoiceSchema.optional(),
      opens: windowBoundSchema,
      closes: windowBoundSchema,
    })
    .strict(),
);
export type GivesManifest = z.infer<typeof givesManifestSchema>;

/** Reports problems with a `FirstChoice` at `path` through `contract`. */
export function checkFirstChoice(
  m: ExtensionManifest,
  object: ObjectManifest,
  name: string,
  choice: { first: readonly string[]; in: readonly string[] },
  path: string,
  contract: (path: string, message: string) => void,
): void {
  for (const at of choice.first) {
    const field = resolveFieldPath(m, object, at);
    if (field?.type !== "select" || field.many) {
      contract(`${path}.first`, `"${at}" must be a select field reached from ${name}`);
      continue;
    }
    const values = new Set((field.options ?? []).map((o) => o.value));
    for (const value of choice.in) {
      if (!values.has(value)) contract(`${path}.in`, `"${value}" is not an option of "${at}"`);
    }
  }
}

/** The object's full name and the field a path ends at, or null when it names none. */
function endOf(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  at: string,
): { object: string; field: string } | null {
  const parts = at.split(".");
  const field = parts.pop() as string;
  if (!parts.length) return { object: `${m.id}.${name}`, field };
  const to = resolveFieldPath(m, object, parts.join("."))?.to;
  return to ? { object: to.includes(".") ? to : `${m.id}.${to}`, field } : null;
}

/** Reports problems with `objects.<name>.gives` through `contract`. */
export function checkObjectGives(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  if (!object.gives) return;
  const base = `objects.${name}.gives`;
  if (!object.customer) contract(base, `${name} must declare a customer: it is who is given it`);
  const states = object.states;
  if (!states) contract(base, `${name} must declare states: it is given in some of them`);
  const stateField = states ? object.fields[states.field] : undefined;
  const known = new Set((stateField?.options ?? []).map((o) => o.value));
  const windows = windowChecks(m, object, name, contract);
  for (const [key, given] of Object.entries(object.gives)) {
    const at = `${base}.${key}`;
    for (const state of given.live) {
      if (states && !known.has(state)) {
        contract(`${at}.live`, `"${state}" is not a state of ${name}`);
      }
    }
    if (given.when) checkFirstChoice(m, object, name, given.when, `${at}.when`, contract);
    windows.checkBound(given.opens, `${at}.opens`);
    windows.checkBound(given.closes, `${at}.closes`);
    for (const value of given.value) {
      const field = resolveFieldPath(m, object, value);
      if ((field?.type !== "text" && field?.type !== "url") || field.many) {
        contract(`${at}.value`, `"${value}" must be a text or url field reached from ${name}`);
        continue;
      }
      if (field.type === "url" && field.format !== "web") {
        contract(`${at}.value`, `"${value}" must have format "web": customers open it`);
      }
      // The value is answered here alone: a field any outsider reads is no secret.
      const end = endOf(m, name, object, value);
      const target = end?.object.startsWith(`${m.id}.`)
        ? m.objects[end.object.slice(m.id.length + 1)]
        : undefined;
      if (!end || !target) {
        contract(`${at}.value`, `"${value}" must end at a field of this extension's own object`);
        continue;
      }
      for (const [list, read] of [
        ["public", target.public?.read],
        ["signedIn", target.signedIn?.read],
        ["customerVia", target.customerVia?.read],
        ["customer", target.customer?.read],
      ] as const) {
        if (read?.includes(end.field)) {
          contract(
            `${at}.value`,
            `"${value}" is in ${end.object}'s ${list}.read: a value given only to whom it is for cannot be read there`,
          );
        }
      }
    }
  }
}
