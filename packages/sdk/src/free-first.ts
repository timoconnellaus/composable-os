// A free first one (stage 187, ADR 2470): somebody new books one without paying, once. Declared on
// the record that is booked (a class booking). The host takes it from the business's own website and
// app, decides who has been here before by everything it can match (an address, a mobile, a name with
// its date of birth), and marks the record, which spends nothing.
import { z } from "zod";
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";
import { resolveFieldPath } from "./states.ts";

/** Which kinds can be had free the first time: none, those marked (`on.field`), or all of them. */
export const FREE_FIRST_ON = ["off", "chosen", "all"] as const;
/** Who may have one, of people who have never been: anyone, or those who live nearby. */
export const FREE_FIRST_WHO = ["new", "locals"] as const;

/** The rule every refusal of a free first one carries. */
export const FREE_FIRST_RULE = "free_first";

/**
 * Declared as `freeFirst` on an object with states, a customer's record and `allowance.spends`.
 * Every setting is one of the extension's own.
 *
 * - `mark`: a read-only boolean field, true on one that was free. Only the host writes it.
 * - `given`: a read-only `internal` text field, where the host keeps what was typed to get it, as
 *   codes nobody can read, so the same details typed again are found again.
 * - `on`: the select setting (FREE_FIRST_ON), and the boolean field of the kind that marks it.
 * - `of`: the relation to what is booked (`class`); `kind`: the path to its kind (`class.classType`).
 * - `enter`: the state it is made in. `counts`: the states in which somebody has had theirs.
 * - `most`: a number setting, how many of one class's places go free. Empty: no limit.
 * - `who`: a select setting (FREE_FIRST_WHO), with `postcodes`, a text setting, for locals.
 */
export interface FreeFirstSpec {
  mark: string;
  given: string;
  on: { setting: string; field: string };
  of: string;
  kind: string;
  enter: string;
  counts: readonly string[];
  most: string;
  who: string;
  postcodes: string;
}

const name = z.string().min(1).max(40);
const state = z.string().min(1).max(100);

export const freeFirstManifestSchema = z
  .object({
    mark: name,
    given: name,
    on: z.object({ setting: name, field: name }).strict(),
    of: name,
    kind: z.string().max(81),
    enter: state,
    counts: z.array(state).min(1).max(20),
    most: name,
    who: name,
    postcodes: name,
  })
  .strict();
export type FreeFirstManifest = z.infer<typeof freeFirstManifestSchema>;

/** Reports problems with `objects.<name>.freeFirst` through `contract`. */
export function checkFreeFirst(
  m: ExtensionManifest,
  objectName: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const spec = object.freeFirst;
  if (!spec) return;
  const p = `objects.${objectName}.freeFirst`;
  if (!object.states || !object.customer || !object.allowance || !("spends" in object.allowance)) {
    contract(p, `${objectName} must declare states, customer and allowance.spends`);
    return;
  }
  if (!object.allowance.spends.waived) {
    contract(p, `${objectName}'s allowance must name a waived field: a free one spends nothing`);
  }
  const mark = object.fields[spec.mark];
  if (mark?.type !== "boolean" || !mark.readOnly) {
    contract(`${p}.mark`, `"${spec.mark}" must be a read-only boolean field`);
  }
  const given = object.fields[spec.given];
  if (given?.type !== "text" || !given.readOnly || !given.internal) {
    contract(`${p}.given`, `"${spec.given}" must be a read-only, internal text field`);
  }
  const of = object.fields[spec.of];
  if (of?.type !== "relation" || of.many) {
    contract(`${p}.of`, `"${spec.of}" must be a relation (one record)`);
  }
  const kind = resolveFieldPath(m, object, spec.kind);
  if (kind?.type !== "relation" || kind.many || !spec.kind.startsWith(`${spec.of}.`)) {
    contract(`${p}.kind`, `"${spec.kind}" must be a relation (one record) of "${spec.of}"`);
  }
  const local = kind?.to?.startsWith(`${m.id}.`) ? kind.to.slice(m.id.length + 1) : kind?.to;
  const kindObject = local && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
  if (kindObject && kindObject.fields[spec.on.field]?.type !== "boolean") {
    contract(`${p}.on.field`, `"${spec.on.field}" must be a boolean field of its kind`);
  }
  const states = new Set((object.fields[object.states.field]?.options ?? []).map((o) => o.value));
  for (const one of [spec.enter, ...spec.counts]) {
    if (!states.has(one)) contract(`${p}.counts`, `"${one}" is not a state of ${objectName}`);
  }
  if (!spec.counts.includes(spec.enter)) {
    contract(`${p}.counts`, `must include "${spec.enter}": one that is booked is had`);
  }
  const setting = (at: string, found: string, type: string, options?: readonly string[]) => {
    const declared = m.settings?.[found];
    if (declared?.type !== type) contract(`${p}.${at}`, `"${found}" must be a ${type} setting`);
    else if (options && (declared.options ?? []).some((o) => !options.includes(o.value))) {
      contract(`${p}.${at}`, `"${found}"'s options must be among ${options.join(", ")}`);
    }
  };
  setting("on.setting", spec.on.setting, "select", FREE_FIRST_ON);
  setting("most", spec.most, "number");
  setting("who", spec.who, "select", FREE_FIRST_WHO);
  setting("postcodes", spec.postcodes, "text");
}
