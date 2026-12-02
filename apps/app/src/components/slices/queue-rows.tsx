// A slice's queue, its waiting rows (stage 86 Parts D and F, owner's answers 1 and 3): the `work`
// object a slice's home names, read as `record.list` reads it for this person, filtered to the
// states its `queue` says wait and ordered as it says (oldest first by default). Each row has its
// in-place action, the `act.inPlace` whose `when` matches it, as the shared `RowAction` (U20, U30;
// D2): a reversible one undone by its reverse, a final one held five seconds. Where the object
// has a sheet action the button is split, "▾" opening the sheet; the row's name opens the sheet
// too, and its ⤢ the expanded sheet. A row held to be made is drawn struck through. Today shows
// the first three of each slice's queue, a slice's home all it reads. Words from the app's
// message file (U32).
//
// A thing a person holds (`heldBy`: a membership, a pass; ADR 1080, amended 2026-12-02) queues the
// ones in trouble. Its row is named by the person who holds it, with what they hold and its state
// under, and no age: how long ago it started says nothing about the trouble.
import { Button } from "@composable-os/ui/components/button";
import { useHeldAction } from "@composable-os/ui/components/row-action";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { cn } from "@composable-os/ui/lib/utils";
import { InboxIcon } from "lucide-react";
import { useState } from "react";
import { runnable } from "#/lib/act";
import { useMessages } from "#/lib/messages";
import { useOp } from "#/lib/query";
import { type ObjectInfo, useObjectInfo } from "#/lib/schema";
import { actionFor, actOf, choiceLabel, queueField, sheetFor } from "#/lib/slice-map";
import { EmptyState, ErrorState } from "../empty-state.tsx";
import { ActSheet, QueueRowAction, type SheetRecord } from "./act-sheet.tsx";
import { useHolderName } from "./holder.ts";

/** Whole days from `iso` to now. */
function daysSince(iso: string | null, now = Date.now()): number | null {
  if (!iso) return null;
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.floor((now - at) / 86_400_000));
}

/** The queue's waiting records for this person, as many as `limit`, in its order. */
export function useQueueRecords(info: ObjectInfo | undefined, limit: number) {
  const field = info ? queueField(info) : null;
  const waiting = info?.queue?.waiting ?? [];
  return useOp(
    "record.list",
    {
      object: info?.name ?? "",
      limit,
      ...(field && waiting.length
        ? { filter: { field, op: "in" as const, value: [...waiting] } }
        : {}),
      ...(info?.queue
        ? { sort: { field: info.queue.order.field, direction: info.queue.order.direction } }
        : {}),
    },
    { enabled: Boolean(info?.queue && field), refetchOnWindowFocus: true },
  );
}

function Row({
  info,
  record,
  onOpen,
}: {
  info: ObjectInfo;
  record: SheetRecord & { createdAt: string | null };
  onOpen: (expanded: boolean) => void;
}) {
  const t = useMessages("app");
  const held = useHeldAction(record.id);
  const spec = actOf(info.act);
  const action = actionFor(spec, record.values);
  const sheet = sheetFor(spec, record.values);
  const field = queueField(info);
  const state = field
    ? choiceLabel(
        info.fields.find((f) => f.name === field),
        record.values[field],
      )
    : "";
  const holder = useHolderName(info, record);
  const days = info.heldBy ? null : daysSince(record.createdAt);
  const age = days === null ? "" : t("queue.age", { days });
  const detail = [holder ? record.title : "", state, age].filter(Boolean).join(" · ");
  const struck = held?.state === "held" || held?.state === "sending";
  return (
    <li
      className="flex min-h-14 items-center gap-3 border-t px-2 py-2 first:border-t-0"
      data-queue-row={record.id}
    >
      {/* The whole row opens it where the person is (U30): its sheet, expanded on its details
          when there is no sheet action for it, never the page. It reads as a row, not a link:
          only an arrow ("Open Shop →", "Open … page →") leaves the page. */}
      <Button
        variant="ghost"
        className={cn(
          "h-auto min-h-11 min-w-0 flex-1 justify-start px-2 py-1 text-left font-normal whitespace-normal",
          struck && "text-muted-foreground",
        )}
        onClick={() => onOpen(!sheet)}
      >
        <span className="grid min-w-0 gap-0.5">
          <span className={cn("text-sm break-words", struck && "line-through")}>
            {holder ?? record.title}
          </span>
          {detail && <span className="text-xs text-muted-foreground">{detail}</span>}
        </span>
      </Button>
      {action ? (
        <QueueRowAction
          info={info}
          record={record}
          action={action}
          onSheet={sheet ? () => onOpen(false) : undefined}
        />
      ) : sheet ? (
        <Button variant="outline" size="sm" className="max-sm:h-11" onClick={() => onOpen(false)}>
          {runnable(sheet, info, record, () => {}).label}
        </Button>
      ) : null}
    </li>
  );
}

/**
 * The waiting rows of `queue` (`<pack>.<object>`): `limit` of them, each with its action in place
 * and its sheet. `empty` is drawn when nothing waits (none: nothing is drawn).
 */
export function QueueRows({
  queue,
  limit,
  label,
  empty = true,
}: {
  queue: string;
  limit: number;
  /** The list's name for a screen reader. */
  label: string;
  empty?: boolean;
}) {
  const t = useMessages("app");
  const { object: info, isPending: infoPending } = useObjectInfo(queue);
  const records = useQueueRecords(info, limit);
  const [opened, setOpened] = useState<{ id: string; expanded: boolean } | null>(null);
  if (infoPending || (info?.queue && records.isPending)) {
    return (
      <div className="grid gap-2 p-4">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    );
  }
  if (!info?.queue) return null;
  if (records.isError) {
    return (
      <ErrorState
        title={t("queue.error")}
        error={records.error}
        onRetry={() => void records.refetch()}
        className="py-6"
      />
    );
  }
  const rows = (records.data?.items ?? []).map((r) => ({
    id: r.id,
    title: r.title ?? r.id,
    values: r.values,
    createdAt: r.createdAt,
  }));
  if (!rows.length) {
    return empty ? (
      <EmptyState
        icon={InboxIcon}
        title={t("queue.empty")}
        description={t("queue.emptyHelp")}
        className="py-6"
      />
    ) : null;
  }
  const open = opened ? rows.find((r) => r.id === opened.id) : undefined;
  return (
    <>
      <ul aria-label={label} data-testid={`queue-${queue}`}>
        {rows.map((record) => (
          <Row
            key={record.id}
            info={info}
            record={record}
            onOpen={(expanded) => setOpened({ id: record.id, expanded })}
          />
        ))}
      </ul>
      {open && opened && (
        <ActSheet
          info={info}
          record={open}
          open
          onOpenChange={(next) => !next && setOpened(null)}
          expanded={opened.expanded}
          onExpandedChange={(expanded) => setOpened({ id: open.id, expanded })}
        />
      )}
    </>
  );
}
