// A record's name for the admin's generic pages (U14: never "(untitled)"). Its title when it has
// one; else the title of the record it is about, read through the relations the object names
// untitled records after (`titleDefault`, ADR 0246) and then its other relations, in the order
// declared; else the object's own label ("Enrolment"). Nothing is written: the host names a new
// record by `titleDefault` when it is made, and this covers records made before or without one.
import { useOp } from "#/lib/query";
import type { ObjectInfo } from "#/lib/schema";

interface Named {
  title?: string | null;
  values: Record<string, unknown>;
}

/** The relation, and the record it points at, that names an untitled record, if any. */
function namingRelation(info: ObjectInfo, record: Named): { to: string; id: string } | null {
  const relations = info.fields.filter(
    (f) => f.fieldType === "relation" && !f.internal && f.options?.many !== true,
  );
  const order = [
    ...info.titleDefaultFrom,
    ...relations.map((f) => f.name).filter((n) => !info.titleDefaultFrom.includes(n)),
  ];
  for (const name of order) {
    const field = relations.find((f) => f.name === name);
    const value = record.values[name];
    const to = field?.options?.to;
    if (typeof to === "string" && typeof value === "string" && value) return { to, id: value };
  }
  return null;
}

/** The record's own title, when it has one. */
function ownTitle(record: Named): string | null {
  const title = record.title ?? record.values.title;
  return typeof title === "string" && title.trim() ? title : null;
}

/** A record's name: its title, else its related record's, else the object's label. */
export function useRecordName(info: ObjectInfo, record: Named): string {
  const own = ownTitle(record);
  const related = own ? null : namingRelation(info, record);
  const query = useOp(
    "record.get",
    { object: related?.to ?? "", id: related?.id ?? "" },
    { enabled: Boolean(related), staleTime: 60_000, retry: false },
  );
  if (own) return own;
  return query.data?.title?.trim() || info.label;
}

/** The record's name as text, for a list cell or a card. */
export function RecordName({ info, record }: { info: ObjectInfo; record: Named }) {
  return <>{useRecordName(info, record)}</>;
}
