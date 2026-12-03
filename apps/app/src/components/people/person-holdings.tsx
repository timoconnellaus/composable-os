// "What they hold" on a person's page (stage 89 step 3, ADR 1140): every record a person holds for
// a period, from every installed object that took the held archetype (a membership, a pass, a
// course enrolment), in one list, found through each object's mark and its field map, not a tab
// per pack. Each row names what it is and links to it (R5), with its kind, state, from and until.
import { Skeleton } from "@composable-os/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@composable-os/ui/components/table";
import { useQueries } from "@tanstack/react-query";
import { EmptyState } from "#/components/empty-state";
import { CardValue, fetchRecords, RecordTitleLink, viewKey } from "#/components/views/records";
import { type ObjectInfo, useSchemaObjects } from "#/lib/schema";

/** The held archetype's parts, each read through an object's field map. */
const PARTS = ["holder", "status", "from", "until"] as const;
type Part = (typeof PARTS)[number];

const partOf = (info: ObjectInfo, part: Part) => info.archetype?.fields?.[part] ?? part;

/** The installed objects that took the held archetype. */
export function useHeldObjects(): { objects: ObjectInfo[]; isPending: boolean } {
  const schema = useSchemaObjects();
  return {
    objects: (schema.data?.objects ?? []).filter((o) => o.archetype?.name === "held"),
    isPending: schema.isPending,
  };
}

export function PersonHoldings({ personId, held }: { personId: string; held: ObjectInfo[] }) {
  const queries = useQueries({
    queries: held.map((info) => {
      const fields = [info.titleField, ...PARTS.map((p) => partOf(info, p))].filter(
        (f): f is string => Boolean(f),
      );
      const filter = { field: partOf(info, "holder"), op: "eq" as const, value: personId };
      const sort = { field: partOf(info, "from"), direction: "desc" as const };
      return {
        queryKey: viewKey(info.name, "holdings", personId),
        queryFn: () => fetchRecords(info.name, { filter, sort, fields, limit: 50 }),
      };
    }),
  });
  if (queries.some((q) => q.isPending)) return <Skeleton className="h-24" />;
  // An object this person may not read is left out, as a section they may not read is.
  const rows = held
    .flatMap((info, i) => (queries[i]?.data?.items ?? []).map((record) => ({ info, record })))
    .sort((a, b) =>
      String(b.record.values[partOf(b.info, "from")] ?? "").localeCompare(
        String(a.record.values[partOf(a.info, "from")] ?? ""),
      ),
    );
  if (!rows.length) {
    return (
      <EmptyState
        title="Nothing held yet"
        description={`Their ${held
          .map((o) => (o.plural ?? o.label).toLowerCase())
          .join(", ")} show here once they have one.`}
        className="py-8"
      />
    );
  }
  const field = (info: ObjectInfo, part: Part) =>
    info.fields.find((f) => f.name === partOf(info, part));
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table className="w-full text-sm" aria-label="What they hold" data-testid="person-holdings">
        <TableHeader>
          <TableRow className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <TableHead className="px-3 py-2 font-medium">What</TableHead>
            <TableHead className="px-3 py-2 font-medium">Kind</TableHead>
            <TableHead className="px-3 py-2 font-medium">Status</TableHead>
            <TableHead className="px-3 py-2 font-medium">From</TableHead>
            <TableHead className="px-3 py-2 font-medium">Until</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ info, record }) => (
            <TableRow key={`${info.name}:${record.id}`} className="border-b last:border-0">
              <TableCell className="max-w-64 truncate px-3 py-2 whitespace-normal">
                <RecordTitleLink info={info} record={record} />
              </TableCell>
              <TableCell className="px-3 py-2">{info.label}</TableCell>
              {(["status", "from", "until"] as const).map((part) => {
                const f = field(info, part);
                return (
                  <TableCell key={part} className="px-3 py-2 whitespace-normal">
                    {f ? <CardValue field={f} value={record.values[f.name]} /> : null}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
