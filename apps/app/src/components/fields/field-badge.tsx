// A record's field as the badge beside its name (`recordPage.badge`, ADR 1880): a job's stage.
import { Badge } from "@composable-os/ui/components/badge";
import { FieldDisplay } from "#/components/fields/field-widgets";
import { useOp } from "#/lib/query";
import type { FieldInfo } from "#/lib/schema";

/** The name of the record a relation points at, in words only: the page's own tabs link to it. */
function RelatedBadge({ object, id }: { object: string; id: string }) {
  const record = useOp("record.get", { object, id }, { staleTime: 60_000, retry: false });
  return record.data?.title ? <Badge variant="secondary">{record.data.title}</Badge> : null;
}

export function FieldBadge({ field, value }: { field: FieldInfo; value: unknown }) {
  const to = field.fieldType === "relation" ? field.options?.to : undefined;
  if (typeof to === "string" && typeof value === "string") {
    return <RelatedBadge object={to} id={value} />;
  }
  return <FieldDisplay field={field} value={value} />;
}
