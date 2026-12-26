// Things that can differ at a location (stage 168, ADRs 2280 and 2281): a setting or a field with
// `byLocation`, whose usual value every location has until one is given its own, and the
// `worksAt` declaration, where a plan, a pass or a membership works. Their declarations, manifest
// schemas and contract checks live here; the host's side is packages/core/src/locations/.
import { z } from "zod";
import type { FieldSpec } from "./contract.ts";
import { LOCATION_OBJECT } from "./located.ts";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";

/** The field types a value can be given for one location: one plain value each. */
export const BY_LOCATION_TYPES = ["number", "currency", "boolean", "select", "text"] as const;

/** Where a holder works: every location, its person's home location, or chosen ones. */
export const WORKS_AT = ["every", "home", "chosen"] as const;
export type WorksAt = (typeof WORKS_AT)[number];

/**
 * Where each record of this object works (ADR 2281), by two fields of its own: `worksAtFields`
 * gives them.
 *
 * - `field`: a select of exactly `every`, `home` and `chosen`. Empty: every location.
 * - `locations`: a many relation to `location`, read while `field` is `chosen`.
 * - `follows`: a relation to the record it was made from (a membership's plan, a pass's type),
 *   whose object declares `worksAt` too. A new location is answered once on that record, and the
 *   host carries the answer to everything that follows it (`location.create`).
 */
export interface WorksAtSpec {
  field: string;
  locations: string;
  follows?: string;
}

export const worksAtManifestSchema = z
  .object({
    field: z.string().max(40),
    locations: z.string().max(40),
    follows: z.string().max(40).optional(),
  })
  .strict();
export type WorksAtManifest = z.infer<typeof worksAtManifestSchema>;

/** The two fields an object with `worksAt` has, spread into its `fields`. */
export function worksAtFields(options: { readOnly?: boolean } = {}) {
  return {
    worksAt: {
      type: "select",
      label: "Where it works",
      description:
        "Every location, the location the person calls home, or the ones chosen. Empty: every " +
        "location.",
      options: [
        { value: "every", label: "Every location" },
        { value: "home", label: "Their home location" },
        { value: "chosen", label: "Chosen locations" },
      ] as { value: string; label: string }[],
      ...(options.readOnly ? { readOnly: true } : { personApproves: true }),
    },
    locations: {
      type: "relation",
      label: "Locations",
      to: LOCATION_OBJECT,
      many: true,
      description: "The locations it works at, when they are chosen.",
      ...(options.readOnly ? { readOnly: true } : { personApproves: true }),
    },
  } as const satisfies Record<string, FieldSpec>;
}

/** The declaration that goes with `worksAtFields`. */
export const WORKS_AT_FIELDS: WorksAtSpec = { field: "worksAt", locations: "locations" };

const own = (o: ObjectManifest, local: string): FieldManifest | undefined =>
  Object.hasOwn(o.fields, local) ? o.fields[local] : undefined;

/** Whether a field names several locations: where a closure shuts (ADR 2285). */
export function namesLocations(object: ObjectManifest, local: string): boolean {
  const field = own(object, local);
  return field?.type === "relation" && field.to === LOCATION_OBJECT && field.many === true;
}

/** Whether a field may be declared `byLocation`: one plain value, set by people. */
export function mayDifferByLocation(field: {
  type: string;
  many?: boolean | undefined;
  readOnly?: boolean | undefined;
  restricted?: string | undefined;
}): boolean {
  return (
    (BY_LOCATION_TYPES as readonly string[]).includes(field.type) &&
    !field.many &&
    !field.readOnly &&
    field.restricted === undefined
  );
}

/** Reports problems with `byLocation` fields and `objects.<name>.worksAt` through `contract`. */
export function checkObjectByLocation(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  for (const [local, field] of Object.entries(object.fields)) {
    if (field.byLocation && !mayDifferByLocation(field)) {
      contract(
        `objects.${name}.fields.${local}.byLocation`,
        `Only one ${BY_LOCATION_TYPES.join(", ")} value people set can differ at a location`,
      );
    }
  }
  const declared = object.worksAt;
  if (!declared) return;
  const at = `objects.${name}.worksAt`;
  const field = own(object, declared.field);
  const values = (field?.options ?? []).map((o) => o.value);
  if (
    field?.type !== "select" ||
    field.editableOptions ||
    values.length !== WORKS_AT.length ||
    !WORKS_AT.every((v) => values.includes(v))
  ) {
    contract(
      `${at}.field`,
      `"${declared.field}" must be a select field of ${name} offering exactly ${WORKS_AT.join(", ")}`,
    );
  }
  if (!namesLocations(object, declared.locations)) {
    contract(
      `${at}.locations`,
      `"${declared.locations}" must be a relation of ${name} to many locations`,
    );
  }
  if (declared.follows === undefined) return;
  const follows = own(object, declared.follows);
  const target =
    follows?.type === "relation" && !follows.many && follows.to?.startsWith(`${m.id}.`)
      ? m.objects[follows.to.slice(m.id.length + 1)]
      : undefined;
  if (!target?.worksAt || target.worksAt.follows !== undefined) {
    contract(
      `${at}.follows`,
      `"${declared.follows}" must be a relation to one of this extension's objects that declares worksAt and follows nothing itself`,
    );
  }
}
