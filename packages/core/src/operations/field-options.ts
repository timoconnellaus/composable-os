// fieldOptions.* (ADR 0246 amendment): admins edit the options of extension select fields declared
// with `editableOptions` (a lead's status and source). The edit replaces the declared options in
// the field registry, so validation, filters, boards and forms all use it. Options the extension
// marks `fixed` (its code relies on them) can be relabelled, recoloured and reordered, not removed.
// fieldOptions.add appends one option from a field's picker (UI rule U4) inside the write, so it
// never undoes an edit made since the picker loaded.
import { dialectSql } from "@composable-os/db";
import { sql } from "kysely";
import { z } from "zod";
import { ValidationError } from "../errors.ts";
import { type FieldOption, fieldStorage, mergeOptions } from "../extensions/schema.ts";
import { getObject, listObjects, optionLabel, optionValue } from "../fields/index.ts";
import { defineOperation } from "../operation.ts";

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
    const json = JSON.stringify(option);
    // One statement: the first edit stores the options in use plus this one; a later one appends
    // to the stored list inside the write, so an admin's edit made meanwhile is never undone, and
    // a value someone added meanwhile is not added twice.
    const first = JSON.stringify([
      ...current.options.map((o) => ({
        value: o.value,
        label: o.label,
        ...(o.color ? { color: o.color } : {}),
      })),
      option,
    ]);
    ctx.write(
      ctx.db
        .insertInto("core_field_options")
        .values({
          object_type: object.name,
          field: field.name,
          options: first,
          updated_at: ctx.now,
          updated_by: ctx.user.id,
        })
        .onConflict((oc) =>
          oc
            .columns(["object_type", "field"])
            .doUpdateSet({
              options: dialectSql(ctx.db, {
                postgres: () =>
                  sql<string>`core_field_options.options || jsonb_build_array(CAST(${json} AS jsonb))`,
                sqlite: () =>
                  sql<string>`json_insert(core_field_options.options, '$[#]', json(${json}))`,
              }),
              updated_at: ctx.now,
              updated_by: ctx.user.id,
            })
            .where(
              dialectSql(ctx.db, {
                postgres: () =>
                  sql<boolean>`not exists (select 1 from jsonb_array_elements(core_field_options.options) as o(value) where o.value ->> 'value' = ${value})`,
                sqlite: () =>
                  sql<boolean>`not exists (select 1 from json_each(core_field_options.options) where json_extract(json_each.value, '$.value') = ${value})`,
              }),
            ),
        ),
    );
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

export const fieldOptionsOperations = [
  fieldOptionsList,
  fieldOptionsUpdate,
  fieldOptionsAdd,
] as const;
