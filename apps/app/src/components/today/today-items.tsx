// Today's numbers (`today.get`, ADR 0874): one tile per item the host lists for the person, in the
// host's order (what needs attention first), grouped by slice on Today and a slice's home (stage
// 86 Part D). The host decides which items a person sees, their
// values and what a tap opens; this shows its answer and holds no rule. A tile opens the rows
// behind its number (`today.rows`) in a sheet, the changes waiting further down the page, the
// notice inbox, or the pack screen the host names.
import { todayCompareWords, todayValueWords } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Link } from "@tanstack/react-router";
import { ListIcon, SunIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useMessages } from "#/lib/messages";
import { useOp } from "#/lib/query";
import { recordHref } from "#/lib/schema";
import { EmptyState, ErrorState } from "../empty-state.tsx";

export type TodayItem = CoreOutput<"today.get">["items"][number];

/** A tile is one tap target, at least 44px high (U10), with its words on up to four lines. */
const TILE =
  "h-full min-h-11 w-full flex-col items-start justify-start gap-0.5 px-4 py-3 text-left whitespace-normal";

/** The id of the section a "Waiting for you" tile goes to. */
export const WAITING_SECTION_ID = "today-waiting";

function TileWords({ item }: { item: TodayItem }) {
  const t = useMessages("app");
  const compare = todayCompareWords(item);
  return (
    <>
      <span className="text-sm font-normal text-muted-foreground">{item.label}</span>
      <span className="text-2xl font-semibold tracking-tight tabular-nums" data-today-value>
        {todayValueWords(item)}
      </span>
      {item.detail && (
        <span className="text-xs font-normal text-muted-foreground">{item.detail}</span>
      )}
      {compare && <span className="text-xs font-normal text-muted-foreground">{compare}</span>}
      {item.state === "attention" && (
        <Badge variant="destructive" className="mt-1">
          {t("today.needsAttention")}
        </Badge>
      )}
    </>
  );
}

/** A figure as one quiet line: "Takings today  $420.00 · $380.00 last week". */
const LINE =
  "h-auto min-h-11 w-full justify-start gap-x-2 gap-y-0 px-2 py-2 text-left text-sm font-normal whitespace-normal text-muted-foreground flex-wrap";

function LineWords({ item }: { item: TodayItem }) {
  const compare = todayCompareWords(item);
  return (
    <>
      <span>{item.label}</span>
      <span className="font-medium text-foreground tabular-nums" data-today-value>
        {todayValueWords(item)}
      </span>
      {compare && <span>{compare}</span>}
    </>
  );
}

function Tile({
  item,
  onRows,
  line = false,
}: {
  item: TodayItem;
  onRows: (item: TodayItem) => void;
  line?: boolean;
}) {
  const words = line ? <LineWords item={item} /> : <TileWords item={item} />;
  const shared = line
    ? { variant: "ghost" as const, className: LINE, "data-today-item": item.key }
    : { variant: "outline" as const, className: TILE, "data-today-item": item.key };
  const { target } = item;
  let tile: ReactNode;
  if (target.kind === "screen") {
    tile = (
      <Button asChild {...shared}>
        <Link to="/s/$pack/$screen" params={{ pack: target.pack, screen: target.screen }}>
          {words}
        </Link>
      </Button>
    );
  } else if (target.kind === "notices") {
    tile = (
      <Button asChild {...shared}>
        <Link to="/notifications">{words}</Link>
      </Button>
    );
  } else if (target.kind === "approvals") {
    tile = (
      <Button
        {...shared}
        onClick={() => {
          const section = document.getElementById(WAITING_SECTION_ID);
          section?.scrollIntoView({ block: "start" });
          section?.querySelector<HTMLElement>("h2, h3")?.focus();
        }}
      >
        {words}
      </Button>
    );
  } else {
    tile = (
      <Button {...shared} onClick={() => onRows(item)}>
        {words}
      </Button>
    );
  }
  return <li>{tile}</li>;
}

/** The rows behind one item, read while its sheet is open and kept no longer (they name people). */
function RowsSheet({ item, onClose }: { item: TodayItem; onClose: () => void }) {
  const t = useMessages("app");
  const rows = useOp("today.rows", { key: item.key }, { staleTime: 0, gcTime: 0 });
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-md" data-testid="today-rows">
        <SheetHeader>
          <SheetTitle>{item.label}</SheetTitle>
          <SheetDescription>
            {todayValueWords(item)}
            {item.detail ? ` · ${item.detail}` : ""}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {rows.isPending ? (
            <Skeleton className="h-24" />
          ) : rows.isError ? (
            <ErrorState
              title={t("today.rowsError")}
              error={rows.error}
              onRetry={() => void rows.refetch()}
            />
          ) : !rows.data.items.length ? (
            <EmptyState
              icon={ListIcon}
              title={t("today.noRows")}
              description={t("today.noRowsHelp")}
            />
          ) : (
            <ul className="grid gap-1" aria-label={item.label}>
              {rows.data.items.map((row, index) => {
                const words = (
                  <span className="grid min-w-0 gap-0.5 text-left">
                    <span className="break-words">{row.label}</span>
                    {row.detail && (
                      <span className="text-xs font-normal break-words text-muted-foreground">
                        {row.detail}
                      </span>
                    )}
                  </span>
                );
                return (
                  // Rows have no id of their own and never reorder while the sheet is open.
                  // biome-ignore lint/suspicious/noArrayIndexKey: see above
                  <li key={index}>
                    {row.record ? (
                      <Button
                        asChild
                        variant="ghost"
                        className="h-auto min-h-11 w-full justify-start px-2 py-2 whitespace-normal"
                      >
                        <a href={recordHref(row.record.object, row.record.id)}>{words}</a>
                      </Button>
                    ) : (
                      <div className="flex min-h-11 items-center px-2 py-2 text-sm">{words}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

const COLUMNS = {
  3: "grid grid-cols-2 gap-3 lg:grid-cols-3",
  4: "grid grid-cols-2 gap-3 lg:grid-cols-4",
} as const;

/**
 * The tiles of `items`. With none: the empty state, or nothing when `empty` is false (a slice's
 * group on Today, which says what waits in its own words).
 */
export function TodayItems({
  items,
  columns = 4,
  empty = true,
  lines = false,
}: {
  items: readonly TodayItem[];
  columns?: keyof typeof COLUMNS;
  empty?: boolean;
  /** One quiet line a figure instead of a tile: the day's takings on Today (stage 86 step 2). */
  lines?: boolean;
}) {
  const t = useMessages("app");
  const [open, setOpen] = useState<TodayItem | null>(null);
  if (!items.length) {
    if (!empty) return null;
    return (
      <EmptyState
        icon={SunIcon}
        title={t("today.noNumbers")}
        description={t("today.noNumbersHelp")}
        className="py-8"
      />
    );
  }
  return (
    <>
      <ul
        className={lines ? "grid" : COLUMNS[columns]}
        data-testid={lines ? "today-lines" : "today-items"}
      >
        {items.map((item) => (
          <Tile key={item.key} item={item} onRows={setOpen} line={lines} />
        ))}
      </ul>
      {open && <RowsSheet item={open} onClose={() => setOpen(null)} />}
    </>
  );
}
