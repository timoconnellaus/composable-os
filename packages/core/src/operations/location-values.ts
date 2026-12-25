// What is different at a location (stage 168, ADR 2280): a setting's or a record field's own value
// there, in place of the usual one. The usual value stays where it is changed today (the
// extension's settings, the record); this is only what differs, for every field and setting its
// pack declared `byLocation`.
//
//   location.values.list    staff              what differs, of one setting's extension or record
//   location.values.at      anyone who reads them  some records' own values at one location
//   location.values.set     settings:manage    one location's own value, or null for the usual one
import { z } from "zod";
import { NotFoundError, ValidationError } from "../errors.ts";
import { FIELD_TYPE_REGISTRY } from "../fields/field-types.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { FieldDefinition } from "../fields/types.ts";
import { homeOf } from "../locations/home.ts";
import {
  byLocationFields,
  everyValue,
  type LocationValue,
  writeValueAt,
} from "../locations/values.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { visibleObject, visibleSource } from "../visibility/index.ts";
import { ownOrDependant, requireSeen } from "./ages.ts";
import { activeManifests, settingAccepts } from "./extension-ui.ts";
import { listLocations } from "./location.ts";
import { manifestOf } from "./record-shape.ts";

const value = z.union([z.string().max(1000), z.number(), z.boolean()]);
const of = z
  .union([
    z.object({ extension: z.string().min(1).max(40) }).strict(),
    z.object({ object: z.string().min(1).max(81), id: z.string().min(1).max(64) }).strict(),
  ])
  .describe("Whose value: an extension's setting, or a field of one record");

const valueOut = z.object({
  of,
  title: z.string().describe("The record's title, or the extension's name"),
  field: z.string().describe("The setting's or the field's name"),
  label: z.string(),
  location: z.string(),
  value,
});

type Of = z.infer<typeof of>;
const ownerOf = (o: Of) =>
  "extension" in o ? { owner: o.extension, record: "" } : { owner: o.object, record: o.id };

/** A field's words and its check, or a refusal when it is the same everywhere. */
async function differing(
  ctx: HandlerContext,
  o: Of,
  field: string,
): Promise<{ label: string; accepts: (v: LocationValue) => boolean }> {
  if ("extension" in o) {
    const ext = (await activeManifests(ctx)).find((e) => e.id === o.extension);
    if (!ext) throw new ValidationError(`No active extension ${o.extension}`, { field: "of" });
    const setting = ext.manifest.settings?.[field];
    if (!setting?.byLocation) throw notByLocation(field);
    return { label: setting.label, accepts: (v) => settingAccepts(setting, v) };
  }
  const object = getObject(o.object);
  const found = object?.fields.find((f) => f.name === field);
  if (!object || !found?.options?.byLocation) throw notByLocation(field);
  const seen = await ctx.db
    .selectFrom(visibleSource(ctx, object))
    .select("id")
    .where("id", "=", o.id)
    .executeTakeFirst();
  if (!seen) throw new NotFoundError(object.name, o.id);
  return { label: found.label, accepts: (v) => fieldAccepts(found, v) };
}

const notByLocation = (field: string) =>
  new ValidationError(`${field} is the same at every location`, {
    rule: "not_by_location",
    field: "field",
  });

function fieldAccepts(field: FieldDefinition, v: LocationValue): boolean {
  const type = field.fieldType as keyof typeof FIELD_TYPE_REGISTRY | undefined;
  const spec = type ? FIELD_TYPE_REGISTRY[type] : undefined;
  return spec ? spec.schema(manifestOf(field)).safeParse(v).success : false;
}

export const locationValuesList = defineOperation({
  name: "location.values.list",
  description:
    "What is different at a location: every setting and record field a location has its own " +
    "value of, in place of the usual one. Narrow it to one extension's settings, one record or " +
    "one location. Nothing listed is the same at every location. Read-only.",
  input: z.object({
    of: of.optional(),
    location: z.string().min(1).max(64).optional(),
  }),
  output: z.object({ items: z.array(valueOut) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    let query = ctx.db
      .selectFrom("core_location_value")
      .select(["owner", "record_id", "field", "location_id", "value"]);
    if (input.location) query = query.where("location_id", "=", input.location);
    if (input.of) {
      const { owner, record } = ownerOf(input.of);
      query = query.where("owner", "=", owner).where("record_id", "=", record);
    }
    const rows = await query
      .orderBy("owner")
      .orderBy("record_id")
      .orderBy("field")
      .orderBy("location_id")
      .limit(2000)
      .execute();
    const manifests = await activeManifests(ctx);
    const titles = await titlesOf(ctx, rows);
    return {
      items: rows.flatMap((row): z.infer<typeof valueOut>[] => {
        const base = {
          field: row.field,
          location: row.location_id,
          value: row.value as unknown as LocationValue,
        };
        if (!row.record_id) {
          const ext = manifests.find((e) => e.id === row.owner);
          const setting = ext?.manifest.settings?.[row.field];
          if (!ext || !setting?.byLocation) return [];
          return [
            { ...base, of: { extension: row.owner }, title: ext.label, label: setting.label },
          ];
        }
        const field = getObject(row.owner)?.fields.find((f) => f.name === row.field);
        const title = titles.get(`${row.owner} ${row.record_id}`);
        if (!field?.options?.byLocation || title === undefined) return [];
        return [
          { ...base, of: { object: row.owner, id: row.record_id }, title, label: field.label },
        ];
      }),
    };
  },
});

/** The titles of the records some values belong to, through the seam: one not seen is left out. */
async function titlesOf(
  ctx: HandlerContext,
  rows: readonly { owner: string; record_id: string }[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const object of listObjects()) {
    const ids = [
      ...new Set(
        rows.filter((r) => r.record_id && r.owner === object.name).map((r) => r.record_id),
      ),
    ];
    if (!ids.length) continue;
    const column = object.fields.find((f) => f.name === object.titleField)?.column;
    const seen = await ctx.db
      .selectFrom(visibleSource(ctx, object))
      .selectAll()
      .where("id", "in", ids)
      .execute();
    for (const row of seen) {
      out.set(`${object.name} ${String(row.id)}`, String((column ? row[column] : null) ?? ""));
    }
  }
  return out;
}

export const locationValuesAt = defineOperation({
  name: "location.values.at",
  description:
    "What some records of one object have of their own at a location, in place of what they say " +
    "themselves: a plan's price or a class type's ages there. A signed-in customer who names no " +
    "location is told about their home (or that of someone they act for). Only records and " +
    "fields the caller may read; one with nothing of its own there is left out. Read-only.",
  input: z.object({
    object: z.string().min(1).max(81),
    ids: z.array(z.string().min(1).max(64)).max(500),
    location: z.string().min(1).max(64).optional(),
    personId: z.string().min(1).max(64).optional().describe("Someone the customer acts for"),
  }),
  output: z.object({
    location: z.string().nullable().describe("The location it is about"),
    items: z.array(z.object({ id: z.string(), values: z.record(z.string(), value) })),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const object = visibleObject(ctx, input.object);
    const customer = ctx.principal.kind === "customer";
    if (input.personId && !customer) await requireSeen(ctx, input.personId);
    const person = customer
      ? (await ownOrDependant(ctx, input.personId)).personId
      : (input.personId ?? null);
    const places = new Set((await listLocations(ctx)).map((l) => l.id));
    const location = input.location ?? (await homeOf(ctx.db, person));
    if (input.location && !places.has(input.location)) {
      throw new NotFoundError("location", input.location);
    }
    const fields = new Set(byLocationFields(object));
    if (!location || !places.has(location) || !fields.size || !input.ids.length) {
      return { location, items: [] };
    }
    const seen = await ctx.db
      .selectFrom(visibleSource(ctx, object))
      .select("id")
      .where("id", "in", jsonList(input.ids))
      .execute();
    const own = await everyValue(
      ctx.db,
      object.name,
      seen.map((r) => String(r.id)),
    );
    const items = new Map<string, Record<string, LocationValue>>();
    for (const v of own) {
      if (v.location !== location || !fields.has(v.field)) continue;
      items.set(v.record, { ...items.get(v.record), [v.field]: v.value });
    }
    return { location, items: [...items].map(([id, values]) => ({ id, values })) };
  },
});

export const locationValuesSet = defineOperation({
  name: "location.values.set",
  description:
    "Make one setting or record field different at one location (the cancel notice at Harbour " +
    "Road, a plan's price there), or with null put it back to the usual value. Only what its " +
    "extension says can differ. Every rule reads the location's value from then on. An AI's " +
    "request waits for a person to apply it.",
  input: z.object({
    of,
    field: z.string().min(1).max(81).describe("The setting's or the field's name"),
    location: z.string().min(1).max(64).describe("The location (loc_…)"),
    value: value.nullable().describe("Its value there; null: the same as everywhere"),
  }),
  output: z.object({ of, field: z.string(), location: z.string(), value: value.nullable() }),
  permission: "settings:manage",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  // Prices, ages and booking rules: an AI drafts, a person applies.
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    const { label, accepts } = await differing(ctx, input.of, input.field);
    if (!(await listLocations(ctx)).some((l) => l.id === input.location)) {
      throw new NotFoundError("location", input.location);
    }
    if (input.value !== null && !accepts(input.value)) {
      throw new ValidationError(`Invalid value for ${label}`, { field: "value" });
    }
    const owner = ownerOf(input.of);
    const held = await ctx.db
      .selectFrom("core_location_value")
      .select("value")
      .where("owner", "=", owner.owner)
      .where("record_id", "=", owner.record)
      .where("field", "=", input.field)
      .where("location_id", "=", input.location)
      .executeTakeFirst();
    writeValueAt(ctx, owner, input.field, input.location, input.value);
    ctx.recordChange({
      object: "location",
      id: input.location,
      action: "update",
      before: { [`${owner.owner}.${input.field}`]: held?.value ?? null },
      after: {
        [`${owner.owner}.${input.field}`]: input.value,
        ...(owner.record ? { record: owner.record } : {}),
      },
    });
    return { of: input.of, field: input.field, location: input.location, value: input.value };
  },
});

export const locationValueOperations = [
  locationValuesList,
  locationValuesAt,
  locationValuesSet,
] as const;
