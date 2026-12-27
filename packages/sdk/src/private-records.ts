// Records only their customer and the staff who look after them now read (ADR 2030): what an
// object may declare in `customer.private`, checked with the rest of the contract. The host holds
// it (packages/core/src/visibility/private.ts); nothing here reads a record.
import type { ExtensionManifest, ObjectManifest } from "./manifest.ts";

/**
 * Behaviours whose host code reads an object's records for everyone (a counter, the public, a
 * follow-on job): an object that keeps records private takes none of them, so no reader is left
 * to forget the rule.
 */
const NOT_WITH_PRIVATE = [
  "public",
  "publishable",
  "customerVia",
  "access",
  "capacity",
  "claims",
  "sellable",
  "stock",
  "stockMoves",
  "allowance",
  "discount",
  "agreements",
  "recurring",
  "staffed",
  "workedOn",
  "billable",
  "quoted",
  "occupies",
  "located",
  "calendarEntry",
  "intake",
  "checklists",
  "parties",
  "stages",
  "team",
  "circle",
  "limits",
  "gives",
  "keepsHours",
  "personRules",
  "ages",
  "agesOf",
] as const satisfies readonly (keyof ObjectManifest)[];

/** Reports problems with `objects.<name>.customer.private` through `contract`. */
export function checkPrivateRecords(
  m: ExtensionManifest,
  contract: (path: string, message: string) => void,
): void {
  for (const [name, object] of Object.entries(m.objects)) {
    const customer = object.customer;
    const kept = customer?.private;
    if (customer?.delete === "private" && kept === undefined) {
      contract(
        `objects.${name}.customer.delete`,
        `${name} keeps no record private: declare private`,
      );
    }
    for (const key of ["teamWrites", "adults"] as const) {
      if (customer?.[key] && kept === undefined) {
        contract(
          `objects.${name}.customer.${key}`,
          `${name} keeps no record private: declare private`,
        );
      }
    }
    if (customer?.teamWrites && kept === "alone") {
      contract(
        `objects.${name}.customer.teamWrites`,
        "Its customer's alone: nobody who looks after them reads one, so nobody writes one",
      );
    }
    if (!customer || kept === undefined) continue;
    const at = `objects.${name}.customer.private`;
    if (customer.guardians) {
      contract(at, "A private record is its customer's alone: leave guardians out");
    }
    for (const key of NOT_WITH_PRIVATE) {
      if (object[key] !== undefined) {
        contract(at, `An object that keeps records private takes no ${key}`);
      }
    }
    if (kept === true || kept === "alone") {
      if (object.signedIn) {
        contract(at, "Every record is private: signedIn would show them to every customer");
      }
      continue;
    }
    const field = Object.hasOwn(object.fields, kept.field) ? object.fields[kept.field] : undefined;
    if (field?.type !== "select") {
      contract(`${at}.field`, `"${kept.field}" must be a select field of ${name}`);
      continue;
    }
    const known = new Set((field.options ?? []).map((option) => option.value));
    for (const [i, value] of kept.in.entries()) {
      if (!known.has(value)) contract(`${at}.in.${i}`, `"${value}" is not one of its options`);
    }
    if (field.editableOptions) {
      contract(`${at}.field`, `"${kept.field}" decides who reads a record: its options are fixed`);
    }
    // Which records are private is settled when a record is made: one never becomes everyone's,
    // nor one everyone read somebody's own.
    if (customer.write.includes(kept.field) && !customer.createOnly?.includes(kept.field)) {
      contract(
        `${at}.field`,
        `"${kept.field}" is set when the record is made: list it in createOnly or leave it out of write`,
      );
    }
  }
}
