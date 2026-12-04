// The `parties` declaration (stage 89 step 5, ADR 1141): the roles a person or an organisation
// can have on this object's records (a job's tenant, a deal's decision maker). Parties are a core
// record (`core_party`), not a field or an object of the pack: the host offers `party.add`,
// `party.remove` and `party.list` on every object that declares them, with the object's own read
// and write permissions, and refuses a role the object does not declare. Its manifest schema and
// contract checks live here; the host's side is packages/core/src/records/parties.ts.
import { z } from "zod";
import type { ObjectManifest } from "./manifest.ts";

/** One role a party can have on the object's records: its stored value and its words. */
export interface PartyRoleSpec {
  /** Stored on the party; camelCase, never changed once used (a role's words are its label). */
  value: string;
  label: string;
}

/**
 * A pack data step (ADR 1141): the records of one of this pack's objects that this release
 * retires become parties on this object, once, as the upgrade that hides it is applied. The
 * retired object is named by its local name and is no longer in the manifest; its fields are read
 * from what is installed. `extension.check` (the install's dry run) counts what would be carried
 * first. A fresh install, or an object already retired, carries nothing.
 */
export interface PartiesCarrySpec {
  /** The retired object's local name (`participant` for `deals.participant`). */
  from: string;
  /** Its relation to this object: the record each party is on. */
  record: string;
  /** Its relation to a person (or `organisation`, one of the two): who the party is. */
  person?: string;
  organisation?: string;
  /** Its field holding the role: a value this object declares in `roles`. */
  role: string;
  /** Its text field carried as the party's note, if any. */
  note?: string;
}

export interface PartiesSpec {
  /** The roles, in the order a person picks from. At least one; values unique. */
  roles: readonly PartyRoleSpec[];
  /** A retired object of this pack whose records become parties on this object (a data step). */
  carry?: PartiesCarrySpec;
}

const NAME_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;

export const partiesManifestSchema = z
  .object({
    roles: z
      .array(z.object({ value: z.string().max(40), label: z.string().max(60) }).strict())
      .max(50),
    carry: z
      .object({
        from: z.string().max(40),
        record: z.string().max(40),
        person: z.string().max(40).optional(),
        organisation: z.string().max(40).optional(),
        role: z.string().max(40),
        note: z.string().max(40).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

/** The contract checks of an object's `parties`: roles named and unique; a carry well formed. */
export function checkObjectParties(
  objects: Readonly<Record<string, ObjectManifest>>,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const parties = object.parties;
  if (!parties) return;
  const path = `objects.${name}.parties`;
  if (!parties.roles.length) {
    contract(`${path}.roles`, "Declare at least one role a party can have");
  }
  const seen = new Set<string>();
  parties.roles.forEach((role, i) => {
    if (!NAME_RE.test(role.value)) {
      contract(
        `${path}.roles.${i}.value`,
        `"${role.value}" is not a role's value (camelCase, starting with a letter)`,
      );
    }
    if (!role.label.trim()) contract(`${path}.roles.${i}.label`, "A role needs a label");
    if (seen.has(role.value)) {
      contract(`${path}.roles.${i}.value`, `The role "${role.value}" is declared twice`);
    }
    seen.add(role.value);
  });
  const carry = parties.carry;
  if (!carry) return;
  for (const key of ["from", "record", "person", "organisation", "role", "note"] as const) {
    const value = carry[key];
    if (value !== undefined && !NAME_RE.test(value)) {
      contract(`${path}.carry.${key}`, `"${value}" is not a name`);
    }
  }
  if (Object.hasOwn(objects, carry.from)) {
    contract(
      `${path}.carry.from`,
      `${carry.from} is still declared: a carry takes the records of an object this release retires`,
    );
  }
  if ((carry.person === undefined) === (carry.organisation === undefined)) {
    contract(
      `${path}.carry`,
      "Name the retired object's person or its organisation, one of the two",
    );
  }
}
