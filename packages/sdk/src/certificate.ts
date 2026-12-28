// The `certificate` declaration (stage 175, ADR 2351): a record that says a person reached
// something is a certificate they can open and save. Its manifest schema and contract checks live
// here; the host's side (who may open it, and what it says) is
// packages/core/src/operations/record-certificate.ts, and the page is packages/pdf's.
import { z } from "zod";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";

/**
 * A record of this object is a certificate (ADR 2351), read from the record and its Person each
 * time and never stored, so it has the name they have today. Whoever may read the record may open
 * it: its customer, a guardian while their link is live, and staff.
 *
 * - `what`: its text field with what they reached ("Orange belt").
 * - `on`: its date field, the day.
 * - `by`: its text field with who gave it. Empty: nobody is named.
 * - `colour`: a text path to the colour of what they reached: a field, or a relation and a field
 *   of what it names (`level.color`).
 * - `states`: the states of the object in which there is one.
 * - `when`: a select, by the same kind of path, and the values with which there is one: the
 *   business's own switch (`set.certificate`).
 * - `says`: a select field of the object, and the words for each value that has a certificate
 *   ("has passed the grading for"). A value with no words has none.
 */
export interface CertificateSpec {
  what: string;
  on: string;
  by?: string;
  colour?: string;
  states: readonly string[];
  when?: { path: string; in: readonly string[] };
  says: { field: string; words: Readonly<Record<string, string>> };
}

const fieldName = z.string().min(1).max(40);
const path = z.string().min(1).max(81);
const values = z.array(z.string().min(1).max(100)).min(1).max(20);

export const certificateManifestSchema = z
  .object({
    what: fieldName,
    on: fieldName,
    by: fieldName.optional(),
    colour: path.optional(),
    states: values,
    when: z.object({ path, in: values }).strict().optional(),
    says: z
      .object({
        field: fieldName,
        words: z.record(z.string().min(1).max(100), z.string().min(1).max(80)),
      })
      .strict(),
  })
  .strict();
export type CertificateManifest = z.infer<typeof certificateManifestSchema>;

const own = (o: ObjectManifest | undefined, local: string): FieldManifest | undefined =>
  o && Object.hasOwn(o.fields, local) ? o.fields[local] : undefined;

/** Reports problems with `objects.<name>.certificate` through `contract`. */
export function checkObjectCertificate(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const spec = object.certificate;
  if (!spec) return;
  const at = `objects.${name}.certificate`;
  if (!object.customer) contract(at, "a certificate is its customer's: declare customer");
  /** The field a path ends at: the object's own, or one of another of this extension's objects. */
  const end = (given: string): FieldManifest | undefined => {
    const [first = "", second, ...more] = given.split(".");
    const field = own(object, first);
    if (second === undefined) return field;
    if (more.length || field?.type !== "relation" || field.many) return undefined;
    return field.to?.startsWith(`${m.id}.`)
      ? own(m.objects[field.to.slice(m.id.length + 1)], second)
      : undefined;
  };
  const wants = (key: string, given: string | undefined, type: string) => {
    if (given !== undefined && end(given)?.type !== type) {
      contract(`${at}.${key}`, `"${given}" must name a ${type} field`);
    }
  };
  wants("what", spec.what, "text");
  wants("on", spec.on, "date");
  wants("by", spec.by, "text");
  wants("colour", spec.colour, "text");
  const optionsOf = (field: FieldManifest | undefined) =>
    field?.type === "select" ? new Set(field.options?.map((o) => o.value)) : null;
  const among = (key: string, given: string, wanted: readonly string[], field?: FieldManifest) => {
    const options = optionsOf(field);
    if (!options) contract(`${at}.${key}`, `"${given}" must name a select field`);
    else {
      for (const value of wanted) {
        if (!options.has(value))
          contract(`${at}.${key}`, `"${value}" is not an option of ${given}`);
      }
    }
  };
  const state = object.states?.field;
  if (!state) contract(`${at}.states`, "a certificate's object declares states");
  else among("states", state, spec.states, own(object, state));
  if (spec.when) among("when", spec.when.path, spec.when.in, end(spec.when.path));
  among("says", spec.says.field, Object.keys(spec.says.words), own(object, spec.says.field));
}
