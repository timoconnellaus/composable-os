// The zones of one record's form or page (COS-59): its datetimes' zone, from its zone field, its
// location (ADR 0911) or the business's. The rules are `record-zone.ts`'s.
import { useBusinessPlace } from "./business-place.ts";
import { useOp } from "./query.ts";
import { zoneFieldOf, zoneOfValue } from "./record-zone.ts";
import type { FieldInfo, ObjectInfo } from "./schema.ts";

/** The zones of one record's form or page: each datetime field's, and the business's. */
export interface RecordZones {
  /** The business's zone (null until Settings are read). */
  business: string | null;
  /** The zone an empty zone field means: the record's location's when it is located, else the business's. */
  fallback: string | null;
  /** The zone a datetime field of the record is entered and shown in (null until known). */
  zoneOf: (field: FieldInfo) => string | null;
}

/** The zones of a record of `info` holding `values` (a form's values as they are now). */
export function useRecordZones(
  info: ObjectInfo | undefined,
  values: Record<string, unknown>,
): RecordZones {
  const business = useBusinessPlace().zone;
  const located = info?.located ?? null;
  const viaId = located?.via ? text(values[located.via]) : null;
  const via = useOp(
    "record.get",
    { object: located?.viaObject ?? "", id: viaId ?? "" },
    { enabled: Boolean(located?.viaObject && viaId), staleTime: 60_000 },
  );
  const locationId = !located
    ? null
    : located.via
      ? text(via.data?.values[located.field])
      : text(values[located.field]);
  const location = useOp(
    "location.get",
    { id: locationId ?? "" },
    { enabled: Boolean(locationId), staleTime: 60_000 },
  );
  const fallback = zoneOfValue(location.data?.timezone, business);
  const fields = info?.fields ?? [];
  return {
    business,
    fallback,
    zoneOf: (field) => {
      const zoneField = zoneFieldOf(fields, field);
      return zoneField ? zoneOfValue(values[zoneField], fallback) : business;
    },
  };
}

function text(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}
