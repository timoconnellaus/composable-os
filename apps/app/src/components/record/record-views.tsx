// Record tabs and side panels that extensions declare (ADR 0058, `recordTabs` / `recordPanels`):
// each is a view spec of another object, filtered to records whose relation field points at the
// record being shown, rendered with our own table, board, calendar and gallery components. Which
// tab each is a section of is record-tabs.tsx's (stage 79 step 10). A table its pack declares
// `link` on offers "Link a <record>": search the object's records the person may change
// (`access.mine`) and point the picked one's relation at this record.
import { Button } from "@composable-os/ui/components/button";
import { Popover, PopoverContent, PopoverTrigger } from "@composable-os/ui/components/popover";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@composable-os/ui/components/table";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { LinkIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "#/components/empty-state";
import { LoadMoreSentinel } from "#/components/layout/infinite";
import { type PickedRecord, RecordSearch } from "#/components/record-picker";
import { BoardView } from "#/components/views/board-view";
import { CalendarView } from "#/components/views/calendar-view";
import { GalleryView } from "#/components/views/gallery-view";
import {
  andFilters,
  CardValue,
  fetchRecords,
  RecordTitleLink,
  viewKey,
} from "#/components/views/records";
import { callOp } from "#/lib/operations";
import { pointAt } from "#/lib/point";
import { errorMessage, invalidateOps, useOp } from "#/lib/query";
import { type ObjectInfo, useObjectInfo } from "#/lib/schema";

type RecordViewsOutput = Awaited<
  ReturnType<typeof import("#/lib/operations").callOp<"view.recordViews">>
>;
export type RecordView = RecordViewsOutput["tabs"][number];

/**
 * "Link a <record>": offered when the pack declares `link` on the table, its relation is a single
 * field and the person may write the object (the host's `access.mine`), searching only the
 * records they may change.
 */
function LinkRecord({
  info,
  view,
  recordId,
  linked,
}: {
  info: ObjectInfo;
  view: RecordView;
  recordId: string;
  linked: readonly string[];
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const field = info.fields.find((f) => f.name === view.relation);
  const settable = Boolean(
    view.link && field && field.fieldType === "relation" && !field.multi && !field.readOnly,
  );
  const access = useOp(
    "access.mine",
    { operations: [], records: [{ object: info.name, ids: [] }] },
    { enabled: settable },
  );
  if (!field || !settable || !access.data?.records[0]?.create) return null;
  const noun = info.label.toLowerCase();
  const changeable = async (hits: PickedRecord[]) => {
    if (!hits.length) return hits;
    const mine = await callOp("access.mine", {
      operations: [],
      records: [{ object: info.name, ids: hits.map((h) => h.id) }],
    });
    const may = new Set(mine.records[0]?.change ?? []);
    return hits.filter((h) => may.has(h.id));
  };
  async function link(hit: PickedRecord) {
    setOpen(false);
    try {
      await callOp("record.update", {
        object: info.name,
        id: hit.id,
        values: { [view.relation]: recordId },
      });
      await invalidateOps(client, "record.");
      toast.success(`${hit.title} linked`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <LinkIcon />
          Link {/^[aeiou]/.test(noun) ? "an" : "a"} {noun}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(22rem,calc(100vw-2rem))] p-0" align="start">
        <RecordSearch
          object={info.name}
          {...(info.titleField ? { titleField: info.titleField } : {})}
          exclude={linked}
          only={changeable}
          label={`Search for ${noun}`}
          autoFocus
          onSelect={link}
        />
      </PopoverContent>
    </Popover>
  );
}

function RecordViewTable({
  info,
  view,
  filter,
  recordId,
}: {
  info: ObjectInfo;
  view: RecordView;
  filter: ReturnType<typeof andFilters>;
  recordId: string;
}) {
  const spec = view.spec;
  const columns = spec?.type === "table" ? spec.columns : [];
  const query = useInfiniteQuery({
    queryKey: viewKey(
      info.name,
      "record-table",
      filter ?? null,
      columns,
      spec && "sort" in spec ? spec.sort : null,
    ),
    queryFn: ({ pageParam }) =>
      fetchRecords(info.name, {
        filter,
        sort: spec && "sort" in spec && spec.sort ? spec.sort : undefined,
        limit: 50,
        fields: columns,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const rows = query.data?.pages.flatMap((p) => p.items) ?? [];
  // A pack's declared columns, less the host's own bookkeeping (internal fields, U14).
  const fields = columns
    .map((c) => info.fields.find((f) => f.name === c))
    .filter((f): f is NonNullable<typeof f> => Boolean(f) && !f?.internal);
  if (query.isPending) return <Skeleton className="h-32" />;
  const linking = (
    <LinkRecord info={info} view={view} recordId={recordId} linked={rows.map((r) => r.id)} />
  );
  if (!rows.length) {
    return (
      <EmptyState
        title={`No ${(info.plural ?? info.label).toLowerCase()} yet`}
        action={linking}
        className="py-8"
      />
    );
  }
  return (
    <div className="grid gap-2">
      <div className="flex justify-end">{linking}</div>
      <div className="overflow-x-auto rounded-lg border">
        <Table className="w-full text-sm" aria-label={view.label} data-testid="record-view-table">
          <TableHeader>
            <TableRow className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              {fields.map((f) => (
                <TableHead key={f.name} className="px-3 py-2 font-medium whitespace-normal">
                  {f.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} className="border-b last:border-0">
                {fields.map((f, i) => (
                  <TableCell key={f.name} className="max-w-64 truncate px-3 py-2 whitespace-normal">
                    {i === 0 || f.name === info.titleField ? (
                      <RecordTitleLink info={info} record={row} />
                    ) : (
                      <CardValue field={f} value={row.values[f.name]} />
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <LoadMoreSentinel source={query} label={info.plural ?? info.label} />
    </div>
  );
}

/** One pack's record view, filtered to the record shown: a table, board, calendar or gallery. */
export function RecordViewBody({
  view,
  recordId,
  compact,
}: {
  view: RecordView;
  recordId: string;
  compact?: boolean;
}) {
  const object = view.spec?.object ?? "";
  const { object: info, isPending } = useObjectInfo(object);
  const [mode, setMode] = useState<"month" | "week" | "agenda">(
    view.spec?.type === "calendar" ? view.spec.mode : "month",
  );
  const filter = andFilters(
    { field: view.relation, op: "eq", value: recordId },
    view.spec?.filter ?? null,
  );
  if (view.error || !view.spec) {
    return (
      <p className="text-sm text-muted-foreground">
        {view.label} is unavailable: {view.error}
      </p>
    );
  }
  if (isPending) return <Skeleton className="h-32" />;
  if (!info) return null;
  const spec = view.spec;
  switch (spec.type) {
    case "table":
      return <RecordViewTable info={info} view={view} filter={filter} recordId={recordId} />;
    case "board":
      return (
        <div className={compact ? "h-80" : "h-[32rem]"}>
          <BoardView
            info={info}
            spec={{
              groupBy: spec.groupBy,
              sumField: spec.sumField ?? undefined,
              columnOrder: spec.columnOrder ?? undefined,
              cardFields: spec.cardFields,
              filter,
              sort: spec.sort ?? undefined,
            }}
          />
        </div>
      );
    case "calendar":
      return (
        <CalendarView
          info={info}
          spec={{ dateField: spec.dateField, mode, cardFields: spec.cardFields, filter }}
          onModeChange={setMode}
          filtered={false}
        />
      );
    case "gallery":
      return (
        <GalleryView
          info={info}
          spec={{
            imageField: spec.imageField ?? undefined,
            cardFields: spec.cardFields,
            filter,
            sort: spec.sort ?? undefined,
          }}
          filtered={false}
          empty={
            <EmptyState
              title={`No ${(info.plural ?? info.label).toLowerCase()} yet`}
              noFirstStep="made-elsewhere"
              description={`${info.plural ?? info.label} linked to this record show here.`}
              className="py-8"
            />
          }
        />
      );
  }
}

/** The side panels packs add to a record page that name no tab: cards beside the page. */
export function RecordSidePanels({ panels, recordId }: { panels: RecordView[]; recordId: string }) {
  const shown = panels.filter((view) => view.spec && !view.tab);
  if (!shown.length) return null;
  return (
    <>
      {shown.map((view) => (
        <section
          key={view.id}
          className="grid gap-2 rounded-lg border p-4"
          data-testid={`record-panel-${view.id}`}
          {...pointAt({ kind: "panel", panel: view.id, label: `${view.label} panel` })}
        >
          <h2 className="text-sm font-medium">{view.label}</h2>
          <RecordViewBody view={view} recordId={recordId} compact />
        </section>
      ))}
    </>
  );
}
