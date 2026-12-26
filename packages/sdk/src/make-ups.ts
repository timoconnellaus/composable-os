// Make-ups (stage 182, ADR 2422): someone who says in time that they can't come gets one more of the
// same, to use by a day the business sets, in place of the use they had. The make-up is a record of
// the extension's own, an allowance holder of one use, so everything that is true of a pass is true
// of it: only its own Person spends it, on what it names, until its last day, once.
import { z } from "zod";
import type { AllowanceSpenderSpec } from "./allowance.ts";
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";
import { resolveFieldPath } from "./states.ts";

/** Which of its kinds can be made up: none, all of them, or those marked (`on.field`). */
export const MAKE_UPS_ON = ["off", "all", "chosen"] as const;
/** What the most are counted over: held and not used yet, or given in this month or this term. */
export const MAKE_UPS_OVER = ["at_once", "month", "term"] as const;
/** The last day to use one. */
export const MAKE_UPS_USE_BY = ["next_month", "term", "days", "never"] as const;

/**
 * Declared on a spender (`allowance.spends.makeUp`). Every setting is one of the extension's own.
 *
 * - `object`: the holder the host makes, of this extension: its `person`, `uses` and `until` are its
 *   own `allowance.holds`. `source` is its relation to the record missed, `kind` its relation (many)
 *   to what it can be used for, and `within` its hours, when it has them.
 * - `in`: the states someone's own cancel enters. The time they said it is what is judged, whatever
 *   the state: one that is late for the pass may still be in time for a make-up.
 * - `kind`: the path to what is made up (`class.classType`), one relation from the record.
 *   `also`, on that record: a relation (many) to the others a make-up may be used for.
 * - `on`: the select setting with the options of MAKE_UPS_ON, and the boolean field of `kind`'s
 *   record that marks it when only some are.
 * - `notice`: a number setting, minutes before its time.
 * - `most`: a number setting (empty: no limit), counted `over` a select setting (MAKE_UPS_OVER).
 * - `useBy`: a select setting (MAKE_UPS_USE_BY), with `days`, a number setting, for `days`.
 * - `within`: a number setting, hours, copied onto each: when classes open to make-ups.
 * - `terms`: an object of this extension holding the business's terms, by its date fields.
 * - `held`: a boolean the holder that paid may give (`windows`): false, and what it pays for is
 *   never made up.
 */
export interface MakeUpSpec {
  object: string;
  source: string;
  kinds: string;
  within?: { field: string; setting: string };
  in: readonly string[];
  kind: string;
  also?: string;
  on: { setting: string; field: string };
  notice: string;
  most: { setting: string; over: string };
  useBy: { setting: string; days: string };
  terms?: { object: string; from: string; until: string };
  held?: string;
}

const name = z.string().min(1).max(40);
export const makeUpSchema = z
  .object({
    object: name,
    source: name,
    kinds: name,
    within: z.object({ field: name, setting: name }).strict().optional(),
    in: z.array(z.string().min(1).max(100)).min(1).max(5),
    kind: z.string().max(81),
    also: name.optional(),
    on: z.object({ setting: name, field: name }).strict(),
    notice: name,
    most: z.object({ setting: name, over: name }).strict(),
    useBy: z.object({ setting: name, days: name }).strict(),
    terms: z.object({ object: name, from: name, until: name }).strict().optional(),
    held: name.optional(),
  })
  .strict();

/** Reports problems with `objects.<name>.allowance.spends.makeUp` through `contract`. */
export function checkMakeUp(
  m: ExtensionManifest,
  objectName: string,
  spends: AllowanceSpenderSpec,
  contract: (path: string, message: string) => void,
): void {
  const up = spends.makeUp;
  if (!up) return;
  const p = `objects.${objectName}.allowance.spends.makeUp`;
  const spender = m.objects[objectName] as ObjectManifest;
  const own = (local: string) => (Object.hasOwn(m.objects, local) ? m.objects[local] : undefined);
  const named = (to: string | undefined) =>
    to?.startsWith(`${m.id}.`) ? to.slice(m.id.length + 1) : to;
  const states = new Set(
    (spender.fields[spender.states?.field ?? ""]?.options ?? []).map((o) => o.value),
  );
  for (const state of up.in) {
    if (!states.has(state)) contract(`${p}.in`, `"${state}" is not a state of ${objectName}`);
  }
  const kind = resolveFieldPath(m, spender, up.kind);
  if (kind?.type !== "relation" || kind.many) {
    contract(`${p}.kind`, `"${up.kind}" must be a relation (one record), one relation away`);
  }
  const kindObject = own(named(kind?.to) ?? "");
  const holder = own(up.object);
  const holds =
    holder?.allowance && "holds" in holder.allowance ? holder.allowance.holds : undefined;
  if (!holder || !holds) {
    contract(`${p}.object`, `"${up.object}" must be an object of ${m.id} that holds uses`);
  } else {
    if (holder.fields[holds.until ?? ""]?.type !== "datetime" || holds.per !== "total") {
      contract(`${p}.object`, `${up.object} must hold its uses in all, until a moment`);
    }
    if (!holder.states || holder.states.initial !== holds.live?.[0]) {
      contract(`${p}.object`, `${up.object} must start in a state it can be spent in`);
    }
    const source = holder.fields[up.source];
    if (source?.type !== "relation" || source.many || named(source.to) !== objectName) {
      contract(`${p}.source`, `"${up.source}" must be a relation (one record) to ${objectName}`);
    }
    const kinds = holder.fields[up.kinds];
    if (kinds?.type !== "relation" || !kinds.many || named(kinds.to) !== named(kind?.to)) {
      contract(`${p}.kinds`, `"${up.kinds}" must be a relation (many) to what is made up`);
    }
    if (up.within && holds.within !== up.within.field) {
      contract(`${p}.within.field`, `"${up.within.field}" must be ${up.object}'s own within`);
    }
  }
  if (kindObject) {
    if (kindObject.fields[up.on.field]?.type !== "boolean") {
      contract(`${p}.on.field`, `"${up.on.field}" must be a boolean field of what is made up`);
    }
    const also = up.also === undefined ? undefined : kindObject.fields[up.also];
    if (up.also !== undefined && (also?.type !== "relation" || !also.many)) {
      contract(`${p}.also`, `"${up.also}" must be a relation (many) of what is made up`);
    }
  }
  const setting = (at: string, local: string, type: string, options?: readonly string[]) => {
    const found = m.settings?.[local];
    if (found?.type !== type) contract(`${p}.${at}`, `"${local}" must be a ${type} setting`);
    else if (options && (found.options ?? []).some((o) => !options.includes(o.value))) {
      contract(`${p}.${at}`, `"${local}"'s options must be among ${options.join(", ")}`);
    }
  };
  setting("on.setting", up.on.setting, "select", MAKE_UPS_ON);
  setting("notice", up.notice, "number");
  setting("most.setting", up.most.setting, "number");
  setting("most.over", up.most.over, "select", MAKE_UPS_OVER);
  setting("useBy.setting", up.useBy.setting, "select", MAKE_UPS_USE_BY);
  setting("useBy.days", up.useBy.days, "number");
  if (up.within) setting("within.setting", up.within.setting, "number");
  if (up.terms) {
    const terms = own(up.terms.object);
    for (const key of ["from", "until"] as const) {
      if (terms?.fields[up.terms[key]]?.type !== "date") {
        contract(`${p}.terms.${key}`, `"${up.terms[key]}" must be a date field of the terms`);
      }
    }
  }
}
