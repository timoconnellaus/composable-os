// The time zone a record's date-and-time is entered and shown in on the generic record form and
// record page (COS-59, ADR 0460 amended 2026-12-08): the record's own zone when it has one, else
// its location's (ADR 0911), else the business's (Settings → General). Never the device's.
// The hook that reads them for a form is `use-record-zones.ts`.
import { clockIn, isTimeZone, momentAt } from "@composable-os/client";
import { zoneCity } from "@composable-os/ui/lib/places";

/**
 * What these rules read of a field (as `schema.objects` gives it): its name, type, field type and
 * options. Kept apart from the schema's types so Node-side tests read it without the Worker's.
 */
export interface ZonedField {
  name: string;
  type: string;
  fieldType: string | null;
  options: Record<string, unknown> | null;
}

/**
 * The `timezone` field whose zone a datetime field's times are in: the one its `zoneField` option
 * names, else the object's only `timezone` field. Null (the business's zone) for an object with
 * none, or with two or more and no `zoneField`.
 */
export function zoneFieldOf(fields: readonly ZonedField[], field: ZonedField): string | null {
  const zones = fields.filter((f) => f.fieldType === "timezone");
  const named = field.options?.zoneField;
  if (typeof named === "string") return zones.some((z) => z.name === named) ? named : null;
  return zones.length === 1 ? (zones[0]?.name ?? null) : null;
}

/** A record's zone from its zone field's value: the value when it is a zone, else `fallback`. */
export function zoneOfValue(value: unknown, fallback: string | null): string | null {
  return typeof value === "string" && isTimeZone(value) ? value : fallback;
}

/** A moment as a `datetime-local` input's value (`2027-03-02T06:30`) in `zone`. */
export function inputIn(value: unknown, zone: string): string {
  if (typeof value !== "string" || !value) return "";
  const wall = clockIn(value, zone);
  if (!wall) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${wall.date}T${pad(wall.hour)}:${pad(wall.minute)}`;
}

/** A `datetime-local` input's value read as `zone`'s clock: the moment (ISO), or null for none. */
export function momentFromInput(input: string, zone: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(input);
  if (!match) return null;
  return momentAt(match[1] ?? "", Number(match[2]), Number(match[3]), zone) || null;
}

/** How a zone is said beside a time (`Bangkok time`): the place the time zone picker shows. */
export function zoneWords(zone: string): string {
  return `${zone === "UTC" ? "UTC" : zoneCity(zone)} time`;
}

/**
 * The datetime values to rewrite when a `timezone` field changes, so each time it governs keeps
 * its clock time: 06:30 in Bangkok becomes 06:30 in Perth. `fallback` is the zone an empty zone
 * field means (the location's or the business's).
 */
export function keepClockTimes(
  fields: readonly ZonedField[],
  values: Record<string, unknown>,
  zoneField: string,
  next: unknown,
  fallback: string | null,
): Record<string, string> {
  const from = zoneOfValue(values[zoneField], fallback);
  const to = zoneOfValue(next, fallback);
  if (!from || !to || from === to) return {};
  const out: Record<string, string> = {};
  for (const field of fields) {
    if (field.type !== "datetime" || zoneFieldOf(fields, field) !== zoneField) continue;
    const input = inputIn(values[field.name], from);
    const moved = input ? momentFromInput(input, to) : null;
    if (moved) out[field.name] = moved;
  }
  return out;
}
