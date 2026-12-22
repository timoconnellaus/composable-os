// Today's numbers (`today.get`, ADR 0874): one tile per item the host lists for the person, in the
// host's order (what needs attention first). The host decides which items a person sees, their
// values and what a tap opens; this shows its answer and holds no rule. A tile opens the rows
// behind its number (`today.rows`) in a sheet, the changes waiting further down the page, the
// notice inbox, or the pack screen the host names.
import { todayCompareWords, todayValueWords } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import type { PressProps } from "@composable-os/ui/components/pressable";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { TileRow, TodayTile } from "@composable-os/ui/components/today";
import { ListIcon, SunIcon } from "lucide-react";
import { useState } from "react";
import { useOp } from "#/lib/query";
import { recordHref } from "#/lib/schema";
import { EmptyState, ErrorState } from "../empty-state.tsx";
import { HrefLink } from "../href-link.tsx";

export type TodayItem = CoreOutput<"today.get">["items"][number];

/** The id of the section a "Waiting for you" tile goes to. */
export const WAITING_SECTION_ID = "today-waiting";

/**
 * One number of the day: packages/ui's TodayTile (from the design library), one tap target at
 * least 44px high (U10). It is a link when it opens a page, a button when it opens what is behind
 * its number or goes to the changes waiting further down.
 */
function Tile({ item, onRows }: { item: TodayItem; onRows: (item: TodayItem) => void }) {
  const compare = todayCompareWords(item);
  const { target } = item;
  const press: PressProps =
    target.kind === "screen"
      ? { href: `/s/${target.pack}/${target.screen}`, link: HrefLink }
      : target.kind === "notices"
        ? { href: "/notifications", link: HrefLink }
        : target.kind === "approvals"
          ? {
              onClick: () => {
                const section = document.getElementById(WAITING_SECTION_ID);
                section?.scrollIntoView({ block: "start" });
                section?.querySelector<HTMLElement>("h2")?.focus();
              },
            }
          : { onClick: () => onRows(item) };
  return (
    <li className="grid">
      <TodayTile
        className="h-full min-h-11 w-full"
        rootPress={{ ...press, "data-today-item": item.key }}
        label={item.label}
        value={todayValueWords(item)}
        valueProps={{ "data-today-value": "" }}
        hasDetail={Boolean(item.detail)}
        detail={item.detail ?? ""}
        hasCompare={Boolean(compare)}
        compare={compare ?? ""}
        attention={item.state === "attention"}
        attentionLabel="Needs attention"
      />
    </li>
  );
}

/** The rows behind one item, read while its sheet is open and kept no longer (they name people). */
function RowsSheet({ item, onClose }: { item: TodayItem; onClose: () => void }) {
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
              title="Could not load what is behind this number"
              error={rows.error}
              onRetry={() => void rows.refetch()}
            />
          ) : !rows.data.items.length ? (
            <EmptyState
              icon={ListIcon}
              title="Nothing behind this number"
              description="When it counts something, each one is listed here."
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

export function TodayItems({ items }: { items: readonly TodayItem[] }) {
  const [open, setOpen] = useState<TodayItem | null>(null);
  if (!items.length) {
    return (
      <EmptyState
        icon={SunIcon}
        title="No numbers for today yet"
        description="The day's numbers, such as takings and what needs you, show here as soon as there is one you can see."
        className="py-8"
      />
    );
  }
  return (
    <>
      {/* The row is packages/ui's TileRow: two tiles to a row on a phone, four on a desktop. */}
      <TileRow
        tilesProps={{
          className: "grid grid-cols-2 items-stretch lg:grid-cols-4",
          "data-testid": "today-items",
        }}
        tiles={items.map((item) => <Tile key={item.key} item={item} onRows={setOpen} />)}
      />
      {open && <RowsSheet item={open} onClose={() => setOpen(null)} />}
    </>
  );
}
