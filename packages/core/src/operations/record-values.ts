import { CANCEL_RULE_FIELDS } from "@composable-os/sdk";
import { CompiledQuery } from "kysely";
import { holderTerms, hostFilled } from "../allowance/records.ts";
import { ValidationError } from "../errors.ts";
import { fieldStorage } from "../extensions/schema.ts";
import { FIELD_TYPE_REGISTRY } from "../fields/field-types.ts";
import {
  countryCodeOf,
  isCountryCode,
  postcodeProblem,
  regionCodeOf,
  regionProblem,
} from "../fields/places.ts";
import type { FieldDefinition, ObjectDefinition } from "../fields/types.ts";
import { intakeHostFields } from "../intake/declared.ts";
import { type HandlerContext, personsTool } from "../operation.ts";
import { assertAuthorWrite } from "../records/authored.ts";
import { stageFacts } from "../records/host-facts.ts";
import type { Mover, TransitionOutcome } from "../records/transitions.ts";
import { followedTimeFields, timesFollowed } from "../staffing/index.ts";
import { assertReferences, type ReferenceCache } from "./record-references.ts";
import { extensionFields, manifestOf, type PreparedValue } from "./record-shape.ts";

/** Validates `values` for writing; returns them with their storage. */
export async function prepareValues(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
  mode: "create" | "update",
  options: {
    checkReferences?: boolean;
    references?: ReferenceCache;
    by?: Mover;
    seamSet?: ReadonlySet<string>;
    toolSet?: ReadonlySet<string>;
    /** The write takes back its writer's own message (ADR 2190). */
    takenBack?: boolean;
    /** An update of a record that is its customer's alone to write (`customer.private`). */
    ownPrivate?: boolean;
    /** Read-only fields holding their declared default: nobody named them (`declaredDefaults`). */
    defaulted?: ReadonlySet<string>;
  } = {},
): Promise<PreparedValue[]> {
  const prepared: PreparedValue[] = [];
  for (const [name, value] of Object.entries(values)) {
    const field = object.fields.find((f) => f.name === name);
    if (!field) {
      throw new ValidationError(`Unknown field "${name}" on ${object.name}`, {
        field: name,
        allowed: extensionFields(object)
          .filter((f) => !f.readOnly)
          .map((f) => f.name),
      });
    }
    if (!field.extension) {
      throw new ValidationError(
        `${object.name}.${name} is a core field; change it with ${field.setWith ?? `${object.name}.update`}`,
        { field: name },
      );
    }
    // Read-only fields are maintained by the host, or by the declaring extension's own code
    // (a tool or automation of that extension, ADR 0246): Leads sets a lead's deal on conversion.
    // A holder's terms (its uses, its dates, whose they are) only through a tool only a person
    // with a permission may call (ADR 0513): never any other code of the extension. So too a
    // fact a stage waits on (ADR 0750: a quote's acceptance, a sign-off).
    const term = holderTerms(object).has(name) || stageFacts(object).has(name);
    const ownCode =
      field.fieldType !== "formula" &&
      field.extension !== undefined &&
      ctx.extension?.id === field.extension &&
      (!term || personsTool(ctx, field.extension) !== null);
    // Who made a record for a customer (ADR 0540) is the seam's alone: set by its create, and by
    // no one else, staff, AI, the host's other code and the extension's own tools included.
    if (name === object.customer?.guardians?.madeBy) {
      if (mode === "create" && options.seamSet?.has(name)) {
        // Set by the seam for the caller: stored as given (a relation to a Person).
      } else {
        throw new ValidationError(
          `${object.name}.${name} is set by the host and cannot be written`,
          {
            field: name,
          },
        );
      }
    }
    const seamCode = options.seamSet?.has(name) === true;
    // Platform code making a host move sets them too (a payment's reference and time).
    const hostCode = field.fieldType !== "formula" && (options.by === "host" || seamCode);
    // What a holder's conditions read on a spender is the host's alone, even for the
    // extension's own code (ADR 0493): no actor sets what pays for it.
    // A submission's evidence is the host's alone (ADR 0720): what was answered, to which
    // version, and how sure the host is whose it is. No staff write, AI or import changes it.
    if (!hostCode && intakeHostFields(object).has(name)) {
      throw new ValidationError(`${object.name}.${name} is set by the host and cannot be written`, {
        field: name,
        rule: "intake_host_only",
      });
    }
    // A shift's times that follow a record (ADR 0751: a crew place's visit) are copied from it by
    // the host alone, whoever writes, the declaring extension's own tools included.
    if (!hostCode && followedTimeFields(object).has(name)) {
      throw new ValidationError(
        `${object.name}.${name} is set by the host and cannot be written: it follows ${object.staffed?.timesFrom}`,
        { field: name, rule: "times_follow" },
      );
    }
    // The invoice holding a billable record (ADR 0757) is the host's alone: set and cleared by the
    // invoice operations, never by a write, the declaring extension's own tools included.
    if (!hostCode && object.billable?.invoice === name) {
      throw new ValidationError(
        `${object.name}.${name} is set by the host and cannot be written: it names the invoice holding the line`,
        { field: name, rule: "billable_invoice" },
      );
    }
    // What a late cancel or a no-show came to is the host's alone (ADR 2240), whoever writes, the
    // declaring extension's own tools included: it is money, and a count that stops people booking.
    if (!hostCode && object.cancelRule && CANCEL_RULE_FIELDS.some((f) => f === name)) {
      throw new ValidationError(`${object.name}.${name} is set by the host and cannot be written`, {
        field: name,
        rule: "cancel_rule_host_only",
      });
    }
    if (field.options?.numbered || (!hostCode && hostFilled(object).has(name))) {
      throw new ValidationError(`${object.name}.${name} is set by the host and cannot be written`, {
        field: name,
      });
    }
    // A publishable record's author's fields (ADR 0810): theirs alone, never staff's or an AI's,
    // the declaring extension's own code included.
    assertAuthorWrite(ctx, object, name, hostCode);
    // A read-only field a customer's tool lists in its customerFields (ADR 0414, amended by ADR
    // 0862 for stage 59 step 5), set when the tool makes the customer's record through the seam:
    // the declaring extension's own code writing its own field (customerFields names only that
    // extension's objects), as its staff tools do. Never a holder's term or a fact a stage waits
    // on, and after the record is made only to empty a message its writer takes back (ADR 2190),
    // or on a private record (ADR 2030): nobody else writes one, so its own tool changes it too,
    // all but the field that says it is private.
    const kept = object.customer?.private;
    const toolCode =
      (mode === "create" ||
        options.takenBack === true ||
        (options.ownPrivate === true && !(typeof kept === "object" && kept.field === name))) &&
      options.toolSet?.has(name) === true &&
      field.fieldType !== "formula" &&
      field.extension !== undefined &&
      !term;
    const byDefault = mode === "create" && options.defaulted?.has(name) === true && !term;
    if (field.readOnly && !ownCode && !hostCode && !toolCode && !byDefault) {
      throw new ValidationError(
        field.fieldType === "formula"
          ? `${object.name}.${name} is computed and cannot be set`
          : `${object.name}.${name} is set automatically and cannot be written`,
        { field: name },
      );
    }
    const storage = fieldStorage(object.name, name);
    if (!storage?.column) throw new ValidationError(`${object.name}.${name} cannot be written`);
    const spec = FIELD_TYPE_REGISTRY[storage.type];
    const parsed = spec.schema(manifestOf(field)).safeParse(value);
    if (!parsed.success) {
      // A document's fault is named by its path in the message too (ADR 0445).
      const first =
        [
          "document",
          "richText",
          "image",
          "video",
          "slug",
          "number",
          "currency",
          "percent",
        ].includes(storage.type) || field.options?.format === "timeOfDay"
          ? parsed.error.issues[0]
          : undefined;
      const where = first
        ? `: ${[name, ...first.path.map(String)].join(".")}: ${first.message}`
        : "";
      throw new ValidationError(`Invalid value for ${object.name}.${name}${where}`, {
        field: name,
        issues: parsed.error.issues,
      });
    }
    if (field.required && (parsed.data === null || parsed.data === "")) {
      throw new ValidationError(`${object.name}.${name} is required`, { field: name });
    }
    prepared.push({
      field,
      value: parsed.data,
      stored: spec.toStorage(parsed.data),
      table: storage.table,
      column: storage.column,
      own: storage.own,
    });
  }
  if (mode === "create") {
    for (const field of extensionFields(object)) {
      if (field.required && !prepared.some((p) => p.field.name === field.name)) {
        const storage = fieldStorage(object.name, field.name);
        if (storage?.own) {
          throw new ValidationError(`${object.name}.${field.name} is required`, {
            field: field.name,
          });
        }
      }
    }
  }
  if (options.checkReferences !== false) {
    await assertReferences(ctx, prepared, options.references);
  }
  return prepared;
}

/**
 * Checks `values` for writing exactly as a create or an update would (types, schemas, required
 * fields, rules of choices, and, unless `checkReferences` is false, that relations, users and
 * document refs name live records), and returns each value as the record will hold it: what a
 * read of the record gives back. Writes nothing. The import door (ADR 0470) compares by these.
 */
export async function checkRecordValues(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
  mode: "create" | "update",
  options: { checkReferences?: boolean } = {},
): Promise<Record<string, unknown>> {
  const prepared = await prepareValues(ctx, object, values, mode, options);
  return Object.fromEntries(
    prepared.map((p) => {
      const type = fieldStorage(object.name, p.field.name)?.type ?? "text";
      return [p.field.name, FIELD_TYPE_REGISTRY[type].fromStorage(p.stored)];
    }),
  );
}

/** Values the host sets (a lifecycle's): validated by type; read-only fields allowed. */
export function hostValues(
  object: ObjectDefinition,
  values: Record<string, unknown>,
): PreparedValue[] {
  return Object.entries(values).map(([name, value]) => {
    const field = object.fields.find((f) => f.name === name);
    const storage = fieldStorage(object.name, name);
    if (!field || !storage?.column) throw new Error(`${object.name}.${name} cannot be set`);
    const spec = FIELD_TYPE_REGISTRY[storage.type];
    const parsed = spec.schema(manifestOf(field)).parse(value);
    return {
      field,
      value: parsed,
      stored: spec.toStorage(parsed),
      table: storage.table,
      column: storage.column,
      own: storage.own,
    };
  });
}

export function withHostValues(
  prepared: PreparedValue[],
  outcome: TransitionOutcome,
  object: ObjectDefinition,
) {
  const extra = hostValues(object, outcome.values);
  return [...prepared.filter((p) => !Object.hasOwn(outcome.values, p.field.name)), ...extra];
}

/** A create's defaults less the times a shift takes from its record (ADR 0751: a zone's). */
export function withoutFollowedDefaults(
  object: ObjectDefinition,
  given: Record<string, unknown>,
  values: Record<string, unknown>,
): Record<string, unknown> {
  const followed = followedTimeFields(object);
  if (!followed.size) return values;
  return Object.fromEntries(
    Object.entries(values).filter(([name]) => !followed.has(name) || Object.hasOwn(given, name)),
  );
}

/**
 * A shift whose times follow a record (ADR 0751) with that record's start, end, zone and kind in
 * place of any given, read from the record its values name; other values are left as they are.
 */
export async function followedValues(
  ctx: HandlerContext,
  object: ObjectDefinition,
  prepared: PreparedValue[],
): Promise<PreparedValue[]> {
  if (!object.staffed?.timesFrom) return prepared;
  const followed = await timesFollowed(ctx, object, valuesOf(prepared));
  if (!Object.keys(followed).length) return prepared;
  return [
    ...prepared.filter((p) => !Object.hasOwn(followed, p.field.name)),
    ...hostValues(object, followed),
  ];
}

/** A lifecycle outcome with more host values (the allowance's) on top of its own. */
export function withValues(
  outcome: TransitionOutcome,
  values: Record<string, unknown>,
): TransitionOutcome {
  return Object.keys(values).length
    ? { ...outcome, values: { ...outcome.values, ...values } }
    : outcome;
}

export const valuesOf = (prepared: PreparedValue[]) =>
  Object.fromEntries(prepared.map((p) => [p.field.name, p.value]));

/**
 * Select choices may require other fields (ADR 0058): a record holding the choice must have a
 * value in each. `values` is the record as it will be after the write. Refuses with the first
 * missing field named in `details.field`, so a board drag can ask for it.
 */
export function assertChoiceRequirements(
  object: ObjectDefinition,
  prepared: readonly { field: FieldDefinition; value: unknown }[],
  values: Record<string, unknown>,
): void {
  for (const p of prepared) {
    const choice = p.field.options?.choices?.find((c) => c.value === p.value);
    if (!choice?.requires?.length) continue;
    const prefix = p.field.name.includes(".") ? `${p.field.name.split(".")[0]}.` : "";
    const missing = choice.requires
      .map((name) => object.fields.find((f) => f.name === name || f.name === `${prefix}${name}`))
      .filter((f): f is FieldDefinition => Boolean(f))
      .filter((f) => {
        const value = values[f.name];
        return (
          value === null ||
          value === undefined ||
          value === "" ||
          (Array.isArray(value) && value.length === 0)
        );
      });
    const first = missing[0];
    if (first) {
      throw new ValidationError(
        `${p.field.label} “${choice.label}” needs ${missing.map((f) => f.label).join(", ")}`,
        {
          field: first.name,
          fields: missing.map((f) => f.name),
          reason: "required_by_choice",
          choiceField: p.field.name,
          choice: choice.value,
        },
      );
    }
  }
}

/** Upserts side-table values (one statement per side table). */
export function sideWrites(id: string, prepared: PreparedValue[]): CompiledQuery[] {
  const byTable = new Map<string, PreparedValue[]>();
  for (const p of prepared.filter((x) => !x.own)) {
    byTable.set(p.table, [...(byTable.get(p.table) ?? []), p]);
  }
  return [...byTable].map(([table, values]) => {
    const columns = values.map((v) => v.column);
    return CompiledQuery.raw(
      `INSERT INTO ${table} (id, ${columns.join(", ")}) VALUES (?, ${columns.map(() => "?").join(", ")}) ON CONFLICT (id) DO UPDATE SET ${columns.map((c) => `${c} = excluded.${c}`).join(", ")}`,
      [id, ...values.map((v) => v.stored)],
    );
  });
}

export function searchDoc(object: string, id: string, title: string | null): CompiledQuery[] {
  return [
    CompiledQuery.raw("DELETE FROM core_search_docs WHERE object_type = ? AND record_id = ?", [
      object,
      id,
    ]),
    CompiledQuery.raw(
      "INSERT INTO core_search_docs (object_type, record_id, title, body) VALUES (?, ?, ?, '')",
      [object, id, title ?? ""],
    ),
  ];
}

/**
 * A country or a region written by its name, or in another case, as its code (ADR 0023, note of
 * 2026-12-01): "Australia" or "au" in a `country` field is `AU`, and "New South Wales" or "nsw"
 * in a `region` of an Australian place is `NSW`, so an import, the API or the assistant writing
 * names is understood. What names nothing is left as written, for the checks to refuse. A region
 * from before the lists (a name) is folded too when its country is written.
 */
export function foldPlaceValues(
  object: ObjectDefinition,
  values: Record<string, unknown>,
  before: Record<string, unknown>,
): Record<string, unknown> {
  let out = values;
  const set = (name: string, value: string) => {
    if (out === values) out = { ...values };
    out[name] = value;
  };
  for (const field of object.fields) {
    const value = out[field.name];
    if (field.fieldType !== "country" || typeof value !== "string" || isCountryCode(value)) {
      continue;
    }
    const code = countryCodeOf(value);
    if (code) set(field.name, code);
  }
  for (const field of object.fields) {
    const countryField = field.options?.countryField;
    if (field.options?.format !== "region" || !countryField) continue;
    const written = Object.hasOwn(out, field.name);
    if (!written && !Object.hasOwn(out, countryField)) continue;
    const value = written ? out[field.name] : before[field.name];
    const country = Object.hasOwn(out, countryField) ? out[countryField] : before[countryField];
    if (typeof value !== "string" || typeof country !== "string") continue;
    const code = regionCodeOf(country, value);
    if (code && code !== value) set(field.name, code);
  }
  return out;
}

/**
 * A region or a postcode (formats `region`, `postcode`; ADR 0023, amended 2026-12-01) fits the
 * country its `countryField` holds: a region one of the country's where its list is known, a
 * postcode the country's format where that is known. Checked when either is written, so a value
 * from before the check stays until someone changes it or its country.
 */
export function assertPlaceValues(
  object: ObjectDefinition,
  values: Record<string, unknown>,
  written: ReadonlySet<string>,
): void {
  for (const field of object.fields) {
    const format = field.options?.format;
    const countryField = field.options?.countryField;
    if ((format !== "region" && format !== "postcode") || !countryField) continue;
    if (!written.has(field.name) && !written.has(countryField)) continue;
    const value = values[field.name];
    const country = values[countryField];
    if (typeof value !== "string" || typeof country !== "string" || !isCountryCode(country)) {
      continue;
    }
    const problem =
      format === "region" ? regionProblem(country, value) : postcodeProblem(country, value);
    if (problem) {
      throw new ValidationError(`${field.label}: ${problem}`, {
        field: field.name,
        reason: format === "region" ? "region_of_country" : "postcode_format",
      });
    }
  }
}

/** `requireOneOf` (ADR 0246): each group needs a value in at least one of its fields. */
export function assertOneOf(object: ObjectDefinition, values: Record<string, unknown>): void {
  for (const group of object.requireOneOf ?? []) {
    const filled = group.some((name) => {
      const value = values[name];
      return value !== null && value !== undefined && value !== "";
    });
    if (filled) continue;
    const labels = group.map((name) => object.fields.find((f) => f.name === name)?.label ?? name);
    throw new ValidationError(
      `${object.label} needs ${labels.slice(0, -1).join(", ")} or ${labels.at(-1)}`,
      { field: group[0], fields: [...group], reason: "require_one_of" },
    );
  }
}

/** `differ` (ADR 1270): the two fields of each pair may not hold the same value. */
export function assertDiffer(object: ObjectDefinition, values: Record<string, unknown>): void {
  for (const [a, b] of object.differ ?? []) {
    const x = values[a];
    const y = values[b];
    if (x === null || x === undefined || x === "" || y === null || y === undefined) continue;
    if (JSON.stringify(x) !== JSON.stringify(y)) continue;
    const label = (name: string) => object.fields.find((f) => f.name === name)?.label ?? name;
    throw new ValidationError(`${label(b)} cannot be the same as ${label(a)}`, {
      field: b,
      fields: [a, b],
      reason: "differ",
    });
  }
}
