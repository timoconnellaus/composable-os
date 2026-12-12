import { sql } from "kysely";
import { z } from "zod";
import { ValidationError } from "../errors.ts";
import { type FieldOption, fieldStorage, mergeOptions } from "../extensions/schema.ts";
import { getObject, listObjects, optionLabel, optionValue } from "../fields/index.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { visibleSource } from "../visibility/index.ts";

const optionSchema = z.object({
  value: z.string().trim().min(1).max(100),
  label: z.string().trim().min(1).max(100),
  color: z.string().max(20).optional(),
});

const declaredSchema = optionSchema.extend({ fixed: z.boolean() });

const editableFieldSchema = z.object({
  object: z.string(),
  objectLabel: z.string(),
  field: z.string(),
  label: z.string(),
  extension: z.string().nullable(),
  /** The options in use (edited, or the declared defaults). */
  options: z.array(declaredSchema),
  /** What the extension declares: the defaults "Reset" goes back to. */
  defaults: z.array(declaredSchema),
  edited: z.boolean(),
});

function shape(options: readonly FieldOption[]) {
  return options.map((o) => ({
    value: o.value,
    label: o.label,
    ...(o.color ? { color: o.color } : {}),
    fixed: Boolean(o.fixed),
  }));
}

function editableFields() {
  return listObjects().flatMap((object) =>
    object.fields
      .filter((f) => f.options?.editableOptions)
      .map((field) => {
        const storage = fieldStorage(object.name, field.name);
        const declared = (storage?.definition.declaredOptions ??
          storage?.definition.options ??
          []) as FieldOption[];
        return {
          object: object.name,
          objectLabel: object.label,
          field: field.name,
          label: field.label,
          extension: field.extension ?? null,
          options: shape((field.options?.choices ?? []) as FieldOption[]),
          defaults: shape(declared),
          edited: Boolean(storage?.definition.declaredOptions),
        };
      }),
  );
}

export const fieldOptionsList = defineOperation({
  name: "fieldOptions.list",
  description:
    "List the select fields whose options admins can edit (declared by extensions with " +
    "editableOptions, such as a lead's status and source): the options in use and the " +
    "declared defaults. Fixed options cannot be removed. Read-only.",
  input: z.object({ object: z.string().max(80).optional() }),
  output: z.object({ items: z.array(editableFieldSchema) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input) {
    return { items: editableFields().filter((f) => !input.object || f.object === input.object) };
  },
});

export const fieldOptionsUpdate = defineOperation({
  name: "fieldOptions.update",
  description:
    "Set the options of an editable select field (admins): the full list in order, each " +
    "{ value, label, color? }. New values become choices; fixed options must stay. Records " +
    "holding a removed option keep their value. Pass options null to go back to the defaults.",
  input: z.object({
    object: z.string().min(1).max(80),
    field: z.string().min(1).max(80),
    options: z.array(optionSchema).min(1).max(200).nullable(),
  }),
  output: editableFieldSchema,
  permission: "extensions:manage",
  risk: "write",
  async handler(input, ctx) {
    const object = getObject(input.object);
    const field = object?.fields.find((f) => f.name === input.field);
    if (!object || !field?.options?.editableOptions) {
      throw new ValidationError(`${input.object}.${input.field} has no editable options`, {
        field: "field",
      });
    }
    const current = editableFields().find(
      (f) => f.object === input.object && f.field === input.field,
    );
    const defaults = (current?.defaults ?? []) as FieldOption[];
    if (input.options === null) {
      ctx.write(
        ctx.db
          .deleteFrom("core_field_options")
          .where("object_type", "=", object.name)
          .where("field", "=", field.name),
      );
      return {
        ...(current as z.input<typeof editableFieldSchema>),
        options: shape(defaults),
        edited: false,
      };
    }
    const values = input.options.map((o) => o.value);
    if (new Set(values).size !== values.length) {
      throw new ValidationError("Each option needs its own value", { field: "options" });
    }
    const missing = defaults.filter((o) => o.fixed && !values.includes(o.value));
    if (missing.length) {
      throw new ValidationError(
        `${missing.map((o) => o.label).join(", ")} cannot be removed: ${field.extension ?? "the extension"} relies on it`,
        { field: "options", fixed: missing.map((o) => o.value) },
      );
    }
    const options = input.options.map((o) => ({
      value: o.value,
      label: o.label,
      ...(o.color ? { color: o.color } : {}),
    }));
    ctx.write(
      ctx.db
        .insertInto("core_field_options")
        .values({
          object_type: object.name,
          field: field.name,
          options: JSON.stringify(options),
          updated_at: ctx.now,
          updated_by: ctx.user.id,
        })
        .onConflict((oc) =>
          oc.columns(["object_type", "field"]).doUpdateSet({
            options: JSON.stringify(options),
            updated_at: ctx.now,
            updated_by: ctx.user.id,
          }),
        ),
    );
    return {
      ...(current as z.input<typeof editableFieldSchema>),
      options: shape(mergeOptions(defaults, options)),
      edited: true,
    };
  },
});

/**
 * The one statement that adds an option: the first edit stores the options in use plus this one; a
 * later one appends to the stored list inside the write, so an admin's edit made meanwhile is never
 * undone, and a value someone added meanwhile is not added twice.
 */
function appendOption(
  ctx: HandlerContext,
  object: string,
  field: string,
  inUse: readonly { value: string; label: string; color?: string | undefined }[],
  option: { value: string; label: string },
) {
  const json = JSON.stringify(option);
  const first = JSON.stringify([
    ...inUse.map((o) => ({
      value: o.value,
      label: o.label,
      ...(o.color ? { color: o.color } : {}),
    })),
    option,
  ]);
  return ctx.db
    .insertInto("core_field_options")
    .values({
      object_type: object,
      field,
      options: first,
      updated_at: ctx.now,
      updated_by: ctx.user.id,
    })
    .onConflict((oc) =>
      oc
        .columns(["object_type", "field"])
        .doUpdateSet({
          options: sql<string>`core_field_options.options || jsonb_build_array(CAST(${json} AS jsonb))`,
          updated_at: ctx.now,
          updated_by: ctx.user.id,
        })
        .where(
          sql<boolean>`not exists (select 1 from jsonb_array_elements(core_field_options.options) as o(value) where o.value ->> 'value' = ${option.value})`,
        ),
    );
}

export const fieldOptionsAdd = defineOperation({
  name: "fieldOptions.add",
  description:
    "Add one option to an editable select field (admins), from the field's picker: give its " +
    "label; its value is made from the label as Settings makes it. Appends to the stored list, " +
    "so others' edits stay. If an option with that value or label is there already, nothing is " +
    "written and that option is returned (added false). Pick it on the record with record.update.",
  input: z.object({
    object: z.string().min(1).max(80),
    field: z.string().min(1).max(80),
    label: z.string().trim().min(1).max(100),
  }),
  output: editableFieldSchema.extend({
    /** The option added, or the one already there with that value or label. */
    option: declaredSchema,
    added: z.boolean(),
  }),
  permission: "extensions:manage",
  risk: "write",
  async handler(input, ctx) {
    const object = getObject(input.object);
    const field = object?.fields.find((f) => f.name === input.field);
    const current = editableFields().find(
      (f) => f.object === input.object && f.field === input.field,
    );
    if (!object || !field?.options?.editableOptions || !current) {
      throw new ValidationError(`${input.object}.${input.field} has no editable options`, {
        field: "field",
      });
    }
    const label = optionLabel(input.label);
    const value = optionValue(label);
    if (!value || value.length > 100) {
      throw new ValidationError("Give the option a shorter name", { field: "label" });
    }
    const fold = (text: string) => text.toLocaleLowerCase();
    const existing = current.options.find(
      (o) => o.value === value || fold(o.label) === fold(label),
    );
    if (existing) return { ...current, option: existing, added: false };
    if (current.options.length >= 200) {
      throw new ValidationError(`${field.label} has the most options it can hold (200)`, {
        field: "label",
      });
    }
    const option = { value, label };
    ctx.write(appendOption(ctx, object.name, field.name, current.options, option));
    const added = { ...option, fixed: false };
    return {
      ...current,
      options: [...current.options, added],
      edited: true,
      option: added,
      added: true,
    };
  },
});

/** How many records one statement of fieldOptions.carry writes. */
const CARRY_CHUNK = 500;

export const fieldOptionsCarry = defineOperation({
  name: "fieldOptions.carry",
  description:
    "Carry a text field's values into an editable select field of the same object (admins), " +
    "once: a text field cannot become a select in place (a lossy type change, refused by the " +
    "schema check), so a pack adds the select and this copies the old values across. Each " +
    "different text, its spaces trimmed and its case not counted, becomes one option, named as " +
    "most records wrote it; an option already there with that value or name is used, not made " +
    "again. Every record whose select is empty is given its text's option; a record whose select " +
    "is set is left as it is, so running it again changes nothing. Used by a product's setup as " +
    "an upgrade entry (Equipment's Place to Location).",
  input: z.object({
    object: z.string().min(1).max(80),
    from: z.string().min(1).max(80).describe("The text field the values are in"),
    to: z.string().min(1).max(80).describe("The select field with editable options they go to"),
  }),
  output: z.object({
    copied: z.number().describe("Records given an option by this call"),
    options: z.array(
      declaredSchema.extend({
        added: z.boolean().describe("Made by this call; false when the option was there already"),
        records: z.number().describe("Records given this option by this call"),
      }),
    ),
    skipped: z
      .array(z.object({ text: z.string(), records: z.number(), why: z.string() }))
      .describe("Texts that could not be an option (too long, or the list full), left as they are"),
  }),
  permission: "extensions:manage",
  risk: "write",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const object = getObject(input.object);
    const from = fieldStorage(input.object, input.from);
    const to = fieldStorage(input.object, input.to);
    const target = object?.fields.find((f) => f.name === input.to);
    if (!object || !from || (from.type !== "text" && from.type !== "longText") || !from.column) {
      throw new ValidationError(`${input.object}.${input.from} is not a text field`, {
        field: "from",
      });
    }
    if (to?.type !== "select" || !to.column || !target?.options?.editableOptions) {
      throw new ValidationError(
        `${input.object}.${input.to} is not a select field with editable options`,
        { field: "to" },
      );
    }
    if (to.table !== from.table) {
      throw new ValidationError("Both fields must be kept on the same record", { field: "to" });
    }
    const current = editableFields().find((f) => f.object === input.object && f.field === input.to);
    if (!current) {
      throw new ValidationError(`${input.object}.${input.to} has no editable options`, {
        field: "to",
      });
    }
    // Every live record with a text and no option yet, read through the seam (an admin reads
    // them all). One in the Trash keeps its text: a second run after it comes back carries it.
    const source = visibleSource(ctx, object, "r");
    const { rows } = await sql<{ id: string; text: string | null }>`SELECT r.id AS id, r.${sql.ref(
      from.column,
    )} AS text FROM ${source} WHERE r.${sql.ref(to.column)} IS NULL AND r.${sql.ref(
      from.column,
    )} IS NOT NULL ORDER BY r.id`.execute(ctx.db);
    // One option per text, case not counted, named as most records wrote it (of those as many,
    // the first read).
    const groups = new Map<string, { names: Map<string, number>; ids: string[] }>();
    for (const row of rows) {
      const name = optionLabel(row.text ?? "");
      if (!name) continue;
      const key = name.toLocaleLowerCase();
      const group = groups.get(key) ?? { names: new Map<string, number>(), ids: [] };
      group.names.set(name, (group.names.get(name) ?? 0) + 1);
      group.ids.push(row.id);
      groups.set(key, group);
    }
    const fold = (text: string) => text.toLocaleLowerCase();
    const inUse = [...current.options];
    const options: (z.infer<typeof declaredSchema> & { added: boolean; records: number })[] = [];
    const skipped: { text: string; records: number; why: string }[] = [];
    let copied = 0;
    for (const group of groups.values()) {
      let label = "";
      let most = 0;
      for (const [name, count] of group.names) if (count > most) [label, most] = [name, count];
      const value = optionValue(label);
      let option = inUse.find((o) => o.value === value || fold(o.label) === fold(label));
      const added = !option;
      if (!option) {
        if (!value || value.length > 100 || label.length > 100) {
          skipped.push({ text: label, records: group.ids.length, why: "too long for an option" });
          continue;
        }
        if (inUse.length >= 200) {
          skipped.push({ text: label, records: group.ids.length, why: "the list is full (200)" });
          continue;
        }
        option = { value, label, fixed: false };
        ctx.write(appendOption(ctx, object.name, target.name, inUse, { value, label }));
        inUse.push(option);
      }
      for (let i = 0; i < group.ids.length; i += CARRY_CHUNK) {
        const ids = group.ids.slice(i, i + CARRY_CHUNK);
        // Only while still empty: an option a person picks meanwhile is kept.
        ctx.write(
          sql`UPDATE ${sql.table(to.table)} SET ${sql.ref(to.column)} = ${option.value}, updated_at = ${ctx.now}, updated_by = ${ctx.user.id} WHERE id IN (${sql.join(ids)}) AND ${sql.ref(to.column)} IS NULL`.compile(
            ctx.db,
          ),
        );
      }
      copied += group.ids.length;
      options.push({
        value: option.value,
        label: option.label,
        ...(option.color ? { color: option.color } : {}),
        fixed: Boolean(option.fixed),
        added,
        records: group.ids.length,
      });
    }
    return { copied, options, skipped };
  },
});

export const fieldOptionsOperations = [
  fieldOptionsList,
  fieldOptionsUpdate,
  fieldOptionsAdd,
  fieldOptionsCarry,
] as const;
