// The values a new record starts with when the caller gives none: the object's defaults, the
// host's settings, its time zone and country, and a title. Part of the `record.*` operations
// (record.ts).
import { jsonColumn } from "@composable-os/db";
import { sql } from "kysely";
import { sortedJson } from "../ai/sorted-json.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { defaultZoneOf, withLocationDefault } from "../locations/index.ts";
import type { HandlerContext } from "../operation.ts";
import { loadGeneralSettings } from "../settings.ts";
import { type Reader, visibleSource } from "../visibility/index.ts";

/**
 * The fields of a new record filled from an extension setting (`defaultSetting`) that is not one a
 * person approves: who stands behind them is whoever last wrote the setting (ADR 0590).
 */
export async function settingDefaults(
  ctx: HandlerContext,
  object: ObjectDefinition,
  given: Record<string, unknown>,
  withDefaults: Record<string, unknown>,
): Promise<string[]> {
  const fields = object.fields.filter(
    (f) =>
      f.options?.defaultSetting &&
      (given[f.name] === undefined || given[f.name] === null || given[f.name] === "") &&
      withDefaults[f.name] !== undefined &&
      withDefaults[f.name] !== null &&
      sortedJson(withDefaults[f.name]) !== sortedJson(f.options?.default ?? null),
  );
  if (!fields.length || !object.extension) return [];
  const row = await ctx.db
    .selectFrom("core_extensions")
    .select("manifest")
    .where("id", "=", object.extension)
    .executeTakeFirst();
  let settings: Record<string, { personApproves?: boolean }> = {};
  try {
    settings = (jsonColumn(row?.manifest ?? "{}") as { settings?: typeof settings }).settings ?? {};
  } catch {}
  return fields
    .filter((f) => settings[f.options?.defaultSetting ?? ""]?.personApproves !== true)
    .map((f) => f.name);
}

/**
 * The read-only fields a new record holds the declared default of, because nobody named them: the
 * manifest's choice, whoever makes the record. A customer's tool makes a post without naming its
 * state, which only the pack's own code changes after (stage 149).
 */
export function declaredDefaults(
  object: ObjectDefinition,
  given: Record<string, unknown>,
): ReadonlySet<string> {
  return new Set(
    object.fields
      .filter(
        (f) =>
          f.readOnly &&
          f.options?.default !== undefined &&
          (given[f.name] === undefined || given[f.name] === null),
      )
      .map((f) => f.name),
  );
}

/**
 * Field defaults (ADR 0246) for a new record of an extension object: the declared `default`, or
 * the extension setting named by `defaultSetting` when it has a value. Given values win.
 */
export async function applyDefaults(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  // A located record given no location is at the only open one; its empty zone is its
  // location's (ADR 0911).
  const named = await withCountryDefaults(
    ctx,
    object,
    await withZoneDefaults(
      ctx,
      object,
      await withLocationDefault(ctx, object, await withDefaultTitle(ctx, object, values)),
    ),
  );
  const fields = object.fields.filter(
    (f) =>
      f.extension === object.extension &&
      (f.options?.default !== undefined || f.options?.defaultSetting) &&
      (named[f.name] === undefined || named[f.name] === null),
  );
  if (!fields.length || !object.extension) return named;
  let settings: Record<string, unknown> = {};
  if (fields.some((f) => f.options?.defaultSetting)) {
    const row = await ctx.db
      .selectFrom("core_extension_settings")
      .select("value")
      .where("extension_id", "=", object.extension)
      .executeTakeFirst();
    settings = row ? jsonColumn<Record<string, unknown>>(row.value) : {};
  }
  const out = { ...named };
  for (const field of fields) {
    const setting = field.options?.defaultSetting ? settings[field.options.defaultSetting] : null;
    const value = setting ?? field.options?.default;
    if (value !== undefined && value !== null) out[field.name] = value;
  }
  return out;
}

/**
 * A `timezone` field left empty on a new record, with no default of its own, is the deployment's
 * zone (Settings → General, `timezone`; ADR 0460): an event created in Sydney is in Sydney until
 * someone says it is in Bangkok. A located record's is its location's zone (ADR 0911).
 */
async function withZoneDefaults(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const empty = object.fields.filter(
    (f) =>
      f.fieldType === "timezone" &&
      f.options?.default === undefined &&
      !f.options?.defaultSetting &&
      (values[f.name] === undefined || values[f.name] === null || values[f.name] === ""),
  );
  if (!empty.length) return values;
  const timezone = await defaultZoneOf(ctx, object, values);
  return { ...values, ...Object.fromEntries(empty.map((f) => [f.name, timezone])) };
}

/**
 * A `country` field left empty on a new record, with no default of its own, is the business's
 * country (Settings → General, `country`; ADR 0023, amended 2026-12-01), when one is set: an event
 * made by a gym in Australia is taxed in Australia until someone says it is held elsewhere.
 */
async function withCountryDefaults(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const empty = object.fields.filter(
    (f) =>
      f.fieldType === "country" &&
      f.options?.default === undefined &&
      !f.options?.defaultSetting &&
      (values[f.name] === undefined || values[f.name] === null || values[f.name] === ""),
  );
  if (!empty.length) return values;
  const { country } = await loadGeneralSettings(ctx.db);
  if (!country) return values;
  return { ...values, ...Object.fromEntries(empty.map((f) => [f.name, country])) };
}

/** `titleDefault` (ADR 0246): a record left untitled is named after its first filled relation. */
async function withDefaultTitle(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const { titleDefault, titleField } = object;
  if (!titleDefault || !titleField) return values;
  const given = values[titleField];
  if (given !== undefined && given !== null && given !== "") return values;
  for (const name of titleDefault.from) {
    const to = object.fields.find((f) => f.name === name)?.options?.to;
    const title = await titleOf(ctx, to, values[name]);
    if (title) return { ...values, [titleField]: `${title}${titleDefault.suffix ?? ""}` };
  }
  return values;
}

/** Titles of records by id (relation targets), for timeline labels. */
export async function titleOf(ctx: Reader, to: string | undefined, id: unknown) {
  if (typeof id !== "string" || !to) return null;
  const target = getObject(to);
  const column = target?.titleField
    ? target.fields.find((f) => f.name === target.titleField)?.column
    : target?.name === "organisation"
      ? "name"
      : target?.name === "person"
        ? "display_name"
        : undefined;
  if (!target || !column) return null;
  const row = await sql<{ title: string | null }>`
    SELECT ${sql.ref(column)} AS title FROM ${visibleSource(ctx, target)} WHERE id = ${id}
  `.execute(ctx.db);
  return row.rows[0]?.title ?? null;
}
