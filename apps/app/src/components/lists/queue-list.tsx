// A `work` object's list is its queue (stage 86 Part G; D1 to D6, U30): it opens on what waits,
// oldest first (or as the object's `queue.order` says), grouped by waiting state in the order the
// pack declares them with a count over each ("To pack · 2"), and "6 orders waiting" over it all.
// What is done is behind the Done filter, newest first. Each row says enough to act (its title,
// the choices its actions depend on, how long it has waited) and has its in-place action, the
// `act.inPlace` whose `when` matches it, as the shared `RowAction` with undo (U20); "▾" opens the
// sheet's action. A row opens its sheet, ⤢ the expanded sheet, and only from there its page.
// `?open=<id>` opens a record's sheet on load (a search hit). It refetches when the window comes
// back and every half minute, as no live updates reach the app yet (D6, stage 83). Words from the
// app's message file (U32).
import type { Filter } from "@composable-os/core/client";
import { Button } from "@composable-os/ui/components/button";
import { useHeldAction } from "@composable-os/ui/components/row-action";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import { CheckCheckIcon, InboxIcon, PlusIcon, TableIcon } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { HrefLink } from "#/components/href-link";
import { ActSheet, QueueRowAction, type SheetRecord } from "#/components/slices/act-sheet";
import { runnable } from "#/lib/act";
import { useMessages } from "#/lib/messages";
import { useOpenParam } from "#/lib/open-param";
import { useOp } from "#/lib/query";
import type { ObjectInfo } from "#/lib/schema";
import { actionFor, actOf, choiceLabel, sheetFor } from "#/lib/slice-map";
import { EmptyState, ErrorState } from "../empty-state.tsx";
import { PageLayout } from "../layout/page-layout.tsx";
import {
  daysWaited,
  groupQueue,
  type QueueMode,
  type QueueModel,
  queueQuery,
  rowDetailFields,
} from "./list-model.ts";

/** How many records a queue reads at once: a day's work, and more than a phone scrolls. */
const PAGE = 200;

type QueueRecord = SheetRecord & { createdAt: string | null };

function QueueRow({
  info,
  record,
  details,
  onOpen,
}: {
  info: ObjectInfo;
  record: QueueRecord;
  details: ObjectInfo["fields"];
  onOpen: () => void;
}) {
  const t = useMessages("app");
  const held = useHeldAction(record.id);
  const spec = actOf(info.act);
  const action = actionFor(spec, record.values);
  const sheet = sheetFor(spec, record.values);
  const days = daysWaited(record.createdAt);
  const line = [
    ...details.map((f) => choiceLabel(f, record.values[f.name])),
    days === null ? "" : t("queue.age", { days }),
  ]
    .filter(Boolean)
    .join(" · ");
  const struck = held?.state === "held" || held?.state === "sending";
  return (
    <li
      className="flex min-h-14 items-center gap-3 border-t px-4 py-2 first:border-t-0"
      data-queue-row={record.id}
    >
      {/* The whole text opens the sheet: a 44px target on a phone (D4, U10). */}
      <Button
        variant="ghost"
        className={cn(
          "h-auto min-h-11 min-w-0 flex-1 justify-start px-0 py-1 text-left font-normal whitespace-normal hover:bg-transparent",
          struck && "text-muted-foreground",
        )}
        onClick={onOpen}
      >
        <span className="grid min-w-0 gap-0.5">
          <span className={cn("text-sm break-words", struck && "line-through")}>
            {record.title}
          </span>
          {line && <span className="text-xs text-muted-foreground">{line}</span>}
        </span>
      </Button>
      {action ? (
        <QueueRowAction
          info={info}
          record={record}
          action={action}
          onSheet={sheet ? onOpen : undefined}
        />
      ) : sheet ? (
        <Button variant="outline" size="sm" className="max-sm:h-11" onClick={onOpen}>
          {runnable(sheet, info, record, () => {}).label}
        </Button>
      ) : null}
    </li>
  );
}

/** The record `?open=` names, read when it is not among the rows shown. */
function useOpened(info: ObjectInfo, id: string | null, rows: readonly QueueRecord[]) {
  const shown = id ? rows.find((r) => r.id === id) : undefined;
  const read = useOp(
    "record.get",
    { object: info.name, id: id ?? "" },
    { enabled: Boolean(id) && !shown, retry: false },
  );
  if (shown) return shown;
  const data = read.data;
  return data && data.id === id
    ? { id: data.id, title: data.title ?? data.id, values: data.values, createdAt: data.createdAt }
    : undefined;
}

export function QueueList({
  info,
  model,
  extra,
  newButton,
  tableHref,
}: {
  info: ObjectInfo;
  model: QueueModel;
  /** The URL's filter (a link to some of them), with the queue's own. */
  extra?: Filter | undefined;
  /** Opens the object's form, when it has one a person makes here. */
  newButton?: { label: string; onClick: () => void } | undefined;
  /** The same records as the generic table (D5: every action, import, export). */
  tableHref: string;
}) {
  const t = useMessages("app");
  const [mode, setMode] = useState<QueueMode>("waiting");
  const query = queueQuery(model, mode, info.fields, extra);
  const records = useOp(
    "record.list",
    { object: info.name, limit: PAGE, filter: query.filter, sort: query.sort },
    { refetchOnWindowFocus: true, refetchInterval: 30_000 },
  );
  const rows: QueueRecord[] = useMemo(
    () =>
      (records.data?.items ?? []).map((r) => ({
        id: r.id,
        title: r.title ?? r.id,
        values: r.values,
        createdAt: r.createdAt,
      })),
    [records.data],
  );
  const groups = useMemo(() => groupQueue(rows, model), [rows, model]);
  const details = useMemo(() => rowDetailFields(info), [info]);
  const { open, setOpen } = useOpenParam();
  const [expanded, setExpanded] = useState(false);
  const opened = useOpened(info, open, rows);
  const things = (info.plural ?? info.label).toLowerCase();
  const thing = info.label.toLowerCase();
  const capped = Boolean(records.data?.nextCursor);

  let body: ReactNode;
  if (records.isPending) {
    body = (
      <div className="grid gap-2">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    );
  } else if (records.isError) {
    body = (
      <ErrorState
        title={t("queue.error")}
        error={records.error}
        onRetry={() => void records.refetch()}
      />
    );
  } else if (!rows.length) {
    body =
      mode === "waiting" ? (
        <EmptyState
          icon={InboxIcon}
          title={t("queue.empty")}
          description={t("queue.emptyHelp")}
          action={
            newButton ? (
              <Button onClick={newButton.onClick}>
                <PlusIcon />
                {newButton.label}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <EmptyState
          icon={CheckCheckIcon}
          title={t("queue.list.noneDone")}
          description={t("queue.list.noneDoneHelp")}
        />
      );
  } else {
    body = (
      <div className="grid gap-4">
        {groups.map((group) => (
          <section
            key={group.value}
            className="overflow-hidden rounded-lg border bg-card"
            aria-labelledby={`queue-group-${group.value}`}
            data-testid={`queue-group-${group.value}`}
          >
            <h2
              id={`queue-group-${group.value}`}
              className="border-b px-4 py-3 text-sm font-semibold"
            >
              {t("queue.list.group", { state: group.label, count: group.rows.length })}
            </h2>
            <ul>
              {group.rows.map((record) => (
                <QueueRow
                  key={record.id}
                  info={info}
                  record={record}
                  details={details}
                  onOpen={() => {
                    setExpanded(false);
                    setOpen(record.id);
                  }}
                />
              ))}
            </ul>
          </section>
        ))}
        {capped && (
          <p className="text-xs text-muted-foreground">{t("list.capped", { count: PAGE })}</p>
        )}
      </div>
    );
  }

  const count = rows.length;
  return (
    <PageLayout
      title={info.plural ?? info.label}
      width="lg"
      description={
        records.isPending ? undefined : (
          <span data-testid="queue-count">
            {mode === "waiting"
              ? `${t("queue.list.count", { count, thing, things })} · ${t(
                  model.order.direction === "asc" ? "queue.oldestFirst" : "queue.newestFirst",
                )}`
              : t("queue.list.doneCount", { count })}
          </span>
        )
      }
      actions={
        <>
          <Button variant="outline" size="icon" asChild>
            <HrefLink href={tableHref} aria-label={t("list.tableHelp", { thing })}>
              <TableIcon />
            </HrefLink>
          </Button>
          {newButton && (
            <Button onClick={newButton.onClick}>
              <PlusIcon />
              <span className="max-sm:sr-only">{newButton.label}</span>
            </Button>
          )}
        </>
      }
      toolbar={
        <ToggleGroup
          type="single"
          variant="outline"
          value={mode}
          onValueChange={(next) => next && setMode(next as QueueMode)}
          aria-label={t("queue.list.show")}
        >
          <ToggleGroupItem value="waiting" className="max-sm:h-11 px-3">
            {t("queue.list.waiting")}
          </ToggleGroupItem>
          <ToggleGroupItem value="done" className="max-sm:h-11 px-3">
            {t("queue.list.done")}
          </ToggleGroupItem>
        </ToggleGroup>
      }
    >
      {body}
      {opened && (
        <ActSheet
          key={opened.id}
          info={info}
          record={opened}
          open
          onOpenChange={(next) => {
            if (!next) setOpen(null);
          }}
          expanded={expanded}
          onExpandedChange={setExpanded}
        />
      )}
    </PageLayout>
  );
}
