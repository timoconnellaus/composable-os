// Bringing a guest (stage 181, ADR 2410): somebody with a plan or a pass brings a person who has none
// to what they book. Declared on the record that is booked. The host makes the guest's place with the
// member's, both or neither, counts how often anybody has been brought, and gives the place back when
// the member's goes.
import { z } from "zod";
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";

/**
 * Declared as `guests` on an object with states, `personRules` (with `came`) and a customer.
 *
 * - `place: "own"`: a guest has a record of their own beside the member's (a class booking). `mark`
 *   is a read-only relation to a person, which the host sets to who brought them. The object's
 *   `allowance.spends.waived` must be set: a guest spends nothing of a plan's.
 * - `place: "inside"`: a guest is one of those the member's record is for already (a room for two).
 *   `people` is the number field that says how many.
 */
export type GuestsSpec = { place: "own"; mark: string } | { place: "inside"; people: string };

const name = z.string().min(1).max(40);

export const guestsManifestSchema = z.discriminatedUnion("place", [
  z.object({ place: z.literal("own"), mark: name }).strict(),
  z.object({ place: z.literal("inside"), people: name }).strict(),
]);
export type GuestsManifest = z.infer<typeof guestsManifestSchema>;

/** Reports problems with `objects.<name>.guests` through `contract`. */
export function checkGuests(
  _m: ExtensionManifest,
  objectName: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const spec = object.guests;
  if (!spec) return;
  const p = `objects.${objectName}.guests`;
  const rules = object.personRules;
  if (!object.states || !object.customer || !rules?.came || !rules.what?.length) {
    contract(p, `${objectName} must declare states, customer, and personRules with what and came`);
    return;
  }
  if (spec.place === "inside") {
    if (object.fields[spec.people]?.type !== "number") {
      contract(`${p}.people`, `"${spec.people}" must be a number field`);
    }
    return;
  }
  const mark = object.fields[spec.mark];
  if (mark?.type !== "relation" || mark.to !== "person" || mark.many || !mark.readOnly) {
    contract(`${p}.mark`, `"${spec.mark}" must be a read-only relation to one person`);
  }
  const { allowance } = object;
  if (!allowance || !("spends" in allowance) || !allowance.spends.waived) {
    contract(p, `${objectName}'s allowance must name a waived field: a guest spends nothing of it`);
  }
  if (!rules.at.includes(".")) {
    contract(p, `${objectName}'s personRules.at must be read through what is booked`);
  }
}
