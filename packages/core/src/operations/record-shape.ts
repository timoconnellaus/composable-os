import type { FieldManifest } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { z } from "zod";
import { ValidationError } from "../errors.ts";
import {
  ALLOWANCE_FIELDS,
  CAPACITY_FIELDS,
  PUBLISHED_FIELDS,
  STOCK_FIELDS,
} from "../extensions/schema.ts";
import { FIELD_TYPE_REGISTRY, formulaFromStorage } from "../fields/field-types.ts";
import { getObject, isCoreObject } from "../fields/index.ts";
import type { FieldDefinition, ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import type { StaffWarning } from "../staffing/index.ts";
import { type Reader, visibleSource } from "../visibility/index.ts";

export const objectName = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)?$/)
  .describe("Object: an extension object (`<extension>.<object>`) or a core object");

export const recordId = z.string().min(1).max(64).describe("Record id");

export const valuesSchema = z
  .record(z.string().max(80), z.unknown())
  .describe("Field values by registry field name (see schema.objects)");

export const recordSchema = z.object({
  object: z.string(),
  id: z.string(),
  title: z.string().nullable(),
  values: z.record(z.string(), z.unknown()),
  createdAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
});

export type RecordOutput = z.infer<typeof recordSchema>;

/** A warning a write of a shift was made with (stage 45, ADR 0622): it was made, not refused. */
export const staffWarningSchema = z.object({
  code: z.enum([
    "unavailable",
    "not_qualified",
    "uncovered",
    "certificate",
    "outside_hours",
    "client_busy",
  ]),
  object: z.string(),
  id: z.string(),
  account: z.string().nullable(),
  message: z.string(),
});

/** What record.create and record.update answer: the stored record, and any warnings. */
export const recordWriteSchema = recordSchema.extend({
  warnings: z
    .array(staffWarningSchema)
    .optional()
    .describe(
      "A shift's warnings (ADR 0622): its person away or not qualified, or nobody on it. The write was made.",
    ),
});

/** The record as stored, with the warnings this batch's write of it was made with. */
export async function withWarnings(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  warnings: readonly StaffWarning[],
) {
  const record = (await loadRecord(ctx, object, id)) as RecordOutput;
  return warnings.length ? { ...record, warnings: [...warnings] } : record;
}

// biome-ignore lint/suspicious/noExplicitAny: x_* tables and rec_x_* views are not in CoreDatabase; names come from the registry.
export type AnyDb = Kysely<any>;

export function requireObject(name: string): ObjectDefinition {
  const object = getObject(name);
  if (!object) throw new ValidationError(`Unknown object "${name}"`, { object: name });
  return object;
}

export function requireExtensionObject(name: string): ObjectDefinition & { titleField: string } {
  const object = requireObject(name);
  if (isCoreObject(name) || !object.extension || !object.titleField) {
    throw new ValidationError(
      `${name} is a core object; use its own operations (e.g. ${name}.create)`,
      { object: name },
    );
  }
  return object as ObjectDefinition & { titleField: string };
}

/** The extension fields of an object's registry entry (everything but system and core fields). */
export function extensionFields(object: ObjectDefinition): FieldDefinition[] {
  return object.fields.filter((f) => f.extension);
}

export function manifestOf(field: FieldDefinition): FieldManifest {
  return {
    type: field.fieldType as FieldManifest["type"],
    label: field.label,
    ...(field.options?.choices ? { options: [...field.options.choices] } : {}),
    ...(field.options?.to ? { to: field.options.to } : {}),
    ...(field.options?.many !== undefined ? { many: field.options.many } : {}),
    ...(field.options?.min !== undefined ? { min: field.options.min } : {}),
    ...(field.options?.max !== undefined ? { max: field.options.max } : {}),
    ...(field.options?.step !== undefined ? { step: field.options.step } : {}),
    // A member's file is named by its own kind of id (ADR 2100).
    ...(field.options?.members ? { members: field.options.members } : {}),
    // A text time of day is checked as one (COS-61), and a url people are sent to (ADR 2141).
    ...(field.options?.format === "timeOfDay" ? { format: "timeOfDay" as const } : {}),
    ...(field.options?.format === "web" ? { format: "web" as const } : {}),
    ...(field.options?.document
      ? {
          schema: field.options.document.schema,
          ...(field.options.document.maxBytes !== undefined
            ? { maxBytes: field.options.document.maxBytes }
            : {}),
        }
      : {}),
  };
}

export function fromRow(object: ObjectDefinition, row: Record<string, unknown>): RecordOutput {
  const values: Record<string, unknown> = {};
  for (const field of extensionFields(object)) {
    const type = field.fieldType as keyof typeof FIELD_TYPE_REGISTRY;
    const column = viewColumnOf(field);
    const rawValue = column ? row[column] : null;
    values[field.name] =
      type === "formula"
        ? formulaFromStorage(field.options?.resultType, rawValue)
        : FIELD_TYPE_REGISTRY[type].fromStorage(rawValue ?? null);
  }
  // The capacity behaviour's read-only values (ADR 0431): held, taken, available.
  if (object.capacity) {
    for (const field of CAPACITY_FIELDS) {
      const raw = field.column ? row[field.column] : null;
      values[field.name] = raw === undefined || raw === null ? null : Number(raw);
    }
  }
  // The stock behaviour's read-only values (ADR 0680): on hand, held, available.
  if (object.stock) {
    for (const field of STOCK_FIELDS) {
      const raw = field.column ? row[field.column] : null;
      values[field.name] = raw === undefined || raw === null ? null : Number(raw);
    }
  }
  // The allowance behaviour's read-only values on a holder (ADR 0493): used and left now.
  if (object.allowance?.kind === "holder") {
    for (const field of ALLOWANCE_FIELDS) {
      const raw = field.column ? row[field.column] : null;
      values[field.name] = raw === undefined || raw === null ? null : Number(raw);
    }
  }
  // The publishable behaviour's read-only values (ADR 0446): the version readers are given.
  if (object.publishable) {
    for (const field of PUBLISHED_FIELDS) {
      const raw = field.column ? row[field.column] : null;
      values[field.name] =
        raw === undefined || raw === null ? null : field.type === "number" ? Number(raw) : raw;
    }
  }
  const titleColumn = object.titleField
    ? object.fields.find((f) => f.name === object.titleField)?.column
    : undefined;
  const titleValue = titleColumn ? row[titleColumn] : (row.name ?? row.display_name ?? row.title);
  return {
    object: object.name,
    id: String(row.id),
    title: titleValue == null ? null : String(titleValue),
    values,
    createdAt: (row.created_at as string | undefined) ?? null,
    updatedAt: (row.updated_at as string | undefined) ?? null,
  };
}

export async function loadRecord(
  reader: Reader,
  object: ObjectDefinition,
  id: string,
): Promise<RecordOutput | null> {
  const row = await (reader.db as AnyDb)
    .selectFrom(visibleSource(reader, object))
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  return row ? fromRow(object, row as Record<string, unknown>) : null;
}

/** The records of `ids` the reader may read, by id, in one query. */
export async function loadRecords(
  reader: Reader,
  object: ObjectDefinition,
  ids: readonly string[],
): Promise<Map<string, RecordOutput>> {
  const rows = await (reader.db as AnyDb)
    .selectFrom(visibleSource(reader, object))
    .selectAll()
    .where("id", "in", ids)
    .execute();
  const records = rows.map((row) => fromRow(object, row as Record<string, unknown>));
  return new Map(records.map((record) => [record.id, record]));
}

export interface PreparedValue {
  field: FieldDefinition;
  value: unknown;
  stored: string | number | null;
  table: string;
  column: string;
  own: boolean;
}

export function snapshot(record: RecordOutput): Record<string, unknown> {
  return { ...record.values };
}
