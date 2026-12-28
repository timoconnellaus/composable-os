// Needs (stage 157, ADR 2170): what somebody must have first, a level or a skill. An object declares
// `needs` (a class type, a one to one, a plan, a pass type) and gets one field: a list of things to
// have, all of them or any one, for everyone or for people under an age. The host asks it where it
// asks ages: of the records that declare `agesOf` (a booking, an appointment, a pass), and when
// something is bought.
//
// What can be needed is another pack's to say. An object declares `needed` when a record of it is
// something a person can have (a level, a skill), and names the records that say who has it. So a
// class type can need a level with neither pack knowing the other, and without a pack that declares
// `needed` nothing can be asked for and nothing is.
//
// Its declarations, manifest schemas and contract checks live here; the host's side is
// packages/core/src/needs/; the words, with no schema, are in needs-words.ts.
import { z } from "zod";
import type { FieldSpec } from "./contract.ts";
import type { DocumentSchema } from "./document.ts";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";
import { NEEDS_MAX_ITEMS, NEEDS_MAX_UNDER } from "./needs-words.ts";

/** The rule the host refuses with: they do not have what it needs. */
export const NEEDS_RULE = "needs";

/**
 * What an object with `needs` needs: its document field. `needsField` gives it. `via` (ADR 2350)
 * is its relation to one record of an object of the same extension that has `needs` too: what an
 * event needs is asked of whoever buys any of its ticket types, beside what the ticket type needs.
 */
export interface NeedsSpec {
  field: string;
  via?: string;
}

/**
 * A record of this object is something a person can have, and something else can need (ADR 2170).
 *
 * - `by`: the object of this extension whose record says a person has it (`levels.standing`).
 * - `as`: that object's relation to this one, and `person` its relation to the Person.
 * - `states`: the states of `by` in which they have it.
 * - `until`: `by`'s date field, the first day it no longer counts. Empty: it counts for good.
 * - `in`: this object's relation to what groups it (a level's set), by whose name it is listed.
 * - `order`: with `in`, this object's number field that puts a group in order. A higher one counts
 *   as this one. Left out: only itself counts.
 * - `from`: this object's relation fields, in any part, to where a person gets it (a class type, a
 *   one to one). All empty: they ask.
 * - `called` (ADR 2350): what a person is said to need, in place of a record's own name ("an
 *   invitation"). Its records are the pack's to ask for: they are no choice in `needs.choices`.
 */
export interface NeededSpec {
  by: string;
  as: string;
  person: string;
  states: readonly string[];
  until?: string;
  in?: string;
  order?: string;
  from?: readonly string[];
  called?: string;
}

const fieldName = z.string().min(1).max(40);

export const needsManifestSchema = z
  .object({ field: fieldName, via: fieldName.optional() })
  .strict();
export type NeedsManifest = z.infer<typeof needsManifestSchema>;

export const neededManifestSchema = z
  .object({
    by: z.string().min(1).max(81),
    as: fieldName,
    person: fieldName,
    states: z.array(z.string().min(1).max(100)).min(1).max(20),
    until: fieldName.optional(),
    in: fieldName.optional(),
    order: fieldName.optional(),
    from: z.array(fieldName).min(1).max(5).optional(),
    called: z.string().min(1).max(60).optional(),
  })
  .strict();
export type NeededManifest = z.infer<typeof neededManifestSchema>;

/** The shape of the field. Its ids are another pack's, so the host checks them, not the schema. */
export const NEEDS_SCHEMA: DocumentSchema = {
  root: {
    type: "object",
    fields: {
      match: { type: "choice", options: ["all", "any"], optional: true },
      under: { type: "number", integer: true, min: 1, max: NEEDS_MAX_UNDER, optional: true },
      since: { type: "text", min: 10, max: 10, optional: true },
      items: {
        type: "array",
        min: 1,
        max: NEEDS_MAX_ITEMS,
        of: {
          type: "object",
          fields: {
            of: { type: "text", min: 1, max: 81 },
            id: { type: "text", min: 1, max: 64 },
            upTo: { type: "text", min: 1, max: 64, optional: true },
          },
        },
      },
    },
  },
};

/** The field an object with `needs` has, spread into its `fields`. */
export function needsField() {
  return {
    needs: {
      type: "document",
      label: "Needs",
      description:
        "What someone must have first: levels (this or higher, or no higher than `upTo`) and " +
        "skills, all of them or any one (`match`), for everyone or only people under an age " +
        "(`under`) or new since a day (`since`). needs.choices lists what can be asked for. Empty: nothing.",
      schema: NEEDS_SCHEMA,
      personApproves: true,
    },
  } as const satisfies Record<string, FieldSpec>;
}

/** The declaration that goes with `needsField`. */
export const NEEDS: NeedsSpec = { field: "needs" };

/** The shape as an operation or a tool takes it. */
export const needsSchema = z
  .object({
    match: z.enum(["all", "any"]).default("all").describe("All of the items, or any one"),
    under: z
      .number()
      .int()
      .min(1)
      .max(NEEDS_MAX_UNDER)
      .nullable()
      .default(null)
      .describe("Only people under this age need it; null: everyone"),
    since: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe("Only people who had not been here before this day need it; left out: everyone"),
    items: z
      .array(
        z
          .object({
            of: z.string().min(1).max(81).describe("The object: levels.level, levels.skill"),
            id: z.string().min(1).max(64),
            upTo: z
              .string()
              .min(1)
              .max(64)
              .optional()
              .describe("For a level: no higher than this one"),
          })
          .strict(),
      )
      .min(1)
      .max(NEEDS_MAX_ITEMS),
  })
  .strict();

const own = (o: ObjectManifest, local: string): FieldManifest | undefined =>
  Object.hasOwn(o.fields, local) ? o.fields[local] : undefined;

/** A field of the object, or one a declared part of the pack adds to it (ADR 1130). */
function ownOrInPart(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  local: string,
): FieldManifest | undefined {
  const field = own(object, local);
  if (field) return field;
  for (const part of Object.values(m.parts ?? {})) {
    const fields = part.fields?.[`${m.id}.${name}`] ?? part.fields?.[name];
    if (fields && Object.hasOwn(fields, local)) return fields[local];
  }
  return undefined;
}

/** Reports problems with `objects.<name>.needs` and `objects.<name>.needed` through `contract`. */
export function checkObjectNeeds(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  if (object.needs && own(object, object.needs.field)?.type !== "document") {
    contract(
      `objects.${name}.needs.field`,
      `"${object.needs.field}" must be the document field needsField() gives`,
    );
  }
  if (object.needs?.via !== undefined) {
    const via = own(object, object.needs.via);
    const to = via?.to?.startsWith(`${m.id}.`)
      ? m.objects[via.to.slice(m.id.length + 1)]
      : undefined;
    if (via?.type !== "relation" || via.many || !to?.needs || to.needs.via !== undefined) {
      contract(
        `objects.${name}.needs.via`,
        `"${object.needs.via}" must be a relation (one record) to an object of this extension ` +
          "that has `needs` with no `via`",
      );
    }
  }
  const spec = object.needed;
  if (!spec) return;
  const at = `objects.${name}.needed`;
  const by = spec.by.startsWith(`${m.id}.`) ? m.objects[spec.by.slice(m.id.length + 1)] : undefined;
  if (!by) {
    contract(`${at}.by`, `"${spec.by}" must be an object of this extension`);
    return;
  }
  const relation = (on: ObjectManifest, local: string, to: string) => {
    const field = own(on, local);
    return field?.type === "relation" && !field.many && field.to === to;
  };
  if (!relation(by, spec.as, `${m.id}.${name}`)) {
    contract(`${at}.as`, `"${spec.as}" must be ${spec.by}'s relation (one record) to ${name}`);
  }
  if (!relation(by, spec.person, "person")) {
    contract(`${at}.person`, `"${spec.person}" must be ${spec.by}'s relation (one) to person`);
  }
  const states = by.states ? own(by, by.states.field)?.options?.map((o) => o.value) : undefined;
  for (const [i, state] of spec.states.entries()) {
    if (!states?.includes(state)) {
      contract(`${at}.states.${i}`, `"${state}" is not a state of ${spec.by}`);
    }
  }
  if (spec.until !== undefined && own(by, spec.until)?.type !== "date") {
    contract(`${at}.until`, `"${spec.until}" must be a date field of ${spec.by}`);
  }
  if (spec.in !== undefined) {
    const group = own(object, spec.in);
    if (group?.type !== "relation" || group.many) {
      contract(`${at}.in`, `"${spec.in}" must be a relation field (one record)`);
    }
  }
  if (spec.order !== undefined) {
    if (own(object, spec.order)?.type !== "number") {
      contract(`${at}.order`, `"${spec.order}" must be a number field`);
    }
    if (spec.in === undefined) contract(`${at}.order`, "order needs in: what it is an order of");
  }
  for (const [i, local] of (spec.from ?? []).entries()) {
    const field = ownOrInPart(m, name, object, local);
    if (field?.type !== "relation" || field.many) {
      contract(`${at}.from.${i}`, `"${local}" must be a relation field (one record)`);
    }
  }
}
