// The `keepsHours` declaration (stage 145, ADR 2051): a record that is open at some times (a room).
// Its manifest schema and contract checks live here; the host's side (the location's hours, the
// special days and the answer to "is it open now") is packages/core/src/opening/.
import { z } from "zod";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";

/**
 * When a record of this object is open (ADR 2051), by a select field a person sets on it:
 *
 * - `business`: whenever the business is. An empty field reads as this.
 * - `staffed`: only while someone is on.
 * - `own`: its own weekly hours, which the host keeps beside the business's opening hours
 *   (`openingHours.set`), cut to the business's own on a special day.
 *
 * The field's options are those three values, no others, not editable, in the pack's words. The
 * host answers whether a record is open (`openingHours.now`); it refuses nothing by itself.
 */
export interface KeepsHoursSpec {
  field: string;
}

/** The choices a `keepsHours` field offers. */
export const KEEPS_HOURS = ["business", "staffed", "own"] as const;
export type KeepsHours = (typeof KEEPS_HOURS)[number];

export const keepsHoursManifestSchema = z.object({ field: z.string().max(40) }).strict();
export type KeepsHoursManifest = z.infer<typeof keepsHoursManifestSchema>;

/** Reports problems with `objects.<name>.keepsHours` through `contract`. */
export function checkObjectKeepsHours(
  _m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const declared = object.keepsHours;
  if (!declared) return;
  const at = `objects.${name}.keepsHours.field`;
  const field: FieldManifest | undefined = Object.hasOwn(object.fields, declared.field)
    ? object.fields[declared.field]
    : undefined;
  if (field?.type !== "select") {
    contract(at, `"${declared.field}" must be a select field of ${name}`);
    return;
  }
  const options = field.options ?? [];
  const values = options.map((o) => o.value);
  if (values.length !== KEEPS_HOURS.length || !KEEPS_HOURS.every((v) => values.includes(v))) {
    contract(at, `"${declared.field}" must offer exactly ${KEEPS_HOURS.join(", ")}`);
  } else if (field.editableOptions) {
    contract(at, `the options of "${declared.field}" cannot be edited: the host reads them`);
  }
}
