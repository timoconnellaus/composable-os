// Parties (stage 89 step 5, ADR 1141): people and organisations on a record of an object, each in
// a role the object declares (`parties: { roles }`). The record is core's (`core_party`), read the
// same way across objects; the declaration says only which roles an object's records may have,
// and, for one upgrade, which retired object of the pack moves onto it (`movedFrom`).
import { z } from "zod";
import type { ExtensionManifest } from "./manifest.ts";

/** A role's stored value: camelCase, as a select option's. */
const ROLE_VALUE_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
/** The most roles an object declares. */
export const MAX_PARTY_ROLES = 20;

export const partiesManifestSchema = z
  .object({
    roles: z
      .array(z.object({ value: z.string().max(40), label: z.string().min(1).max(60) }).strict())
      .min(1)
      .max(MAX_PARTY_ROLES),
    movedFrom: z
      .object({
        object: z.string().max(40),
        record: z.string().max(40),
        party: z.string().max(40),
        role: z.string().max(40),
        note: z.string().max(40).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type PartiesManifest = z.infer<typeof partiesManifestSchema>;

/**
 * `parties` on each object: roles named (a camelCase value and words) and unique by value and by
 * words; a `movedFrom` naming another of this pack's objects that it no longer declares (the
 * reconciler reads its fields from what is installed).
 */
export function checkParties(
  m: ExtensionManifest,
  contract: (path: string, message: string) => void,
): void {
  for (const [name, object] of Object.entries(m.objects)) {
    const parties = object.parties;
    if (!parties) continue;
    const at = `objects.${name}.parties`;
    const values = new Set<string>();
    const labels = new Set<string>();
    parties.roles.forEach((role, i) => {
      if (!ROLE_VALUE_RE.test(role.value)) {
        contract(`${at}.roles.${i}.value`, `Role "${role.value}" must be camelCase`);
      }
      if (values.has(role.value)) {
        contract(`${at}.roles.${i}.value`, `Role "${role.value}" is declared twice`);
      }
      const words = role.label.trim().toLowerCase();
      if (!words) contract(`${at}.roles.${i}.label`, "A role needs its words");
      else if (labels.has(words)) {
        contract(`${at}.roles.${i}.label`, `Two roles are called "${role.label}"`);
      }
      values.add(role.value);
      labels.add(words);
    });
    const moved = parties.movedFrom;
    if (moved) {
      if (moved.object === name || Object.hasOwn(m.objects, moved.object)) {
        contract(
          `${at}.movedFrom.object`,
          `"${moved.object}" is still declared: only a retired object's records move onto parties`,
        );
      }
      for (const key of ["object", "record", "party", "role", "note"] as const) {
        const field = moved[key];
        if (field !== undefined && !ROLE_VALUE_RE.test(field)) {
          contract(`${at}.movedFrom.${key}`, `"${field}" must be a camelCase name`);
        }
      }
    }
  }
}
