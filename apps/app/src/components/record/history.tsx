// History tab: field-level diffs from the audit log and the automations that ran on the record
// (COS-16: there is no Automations panel), newest first, each with when it happened.
import { getField, type ObjectDefinition } from "@composable-os/core/client";
import { Badge } from "@composable-os/ui/components/badge";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Link } from "@tanstack/react-router";
import { HistoryIcon, ZapIcon } from "lucide-react";
import type { RunData } from "#/components/automations/hooks";
import { RunOutcome } from "#/components/automations/parts";
import type { RecordRuns } from "#/components/automations/record-automations";
import { FieldDisplay } from "#/components/fields/field-widgets";
import { diffValue, formatDateTime } from "#/lib/format";
import type { ObjectInfo } from "#/lib/schema";
import { EmptyState, ErrorState } from "../empty-state.tsx";
import { LoadMoreSentinel } from "../layout/infinite.tsx";
import type { HistoryEntry } from "./adapters.ts";
import { mergeHistory } from "./history-model.ts";

export interface HistoryListProps {
  /** For field labels. */
  object: ObjectDefinition;
  /**
   * An extension object's fields, when the page has them: values show as on the record (a
   * relation by its name, a time as a time) and the host's own bookkeeping is left out (U14).
   */
  info?: ObjectInfo;
  entries: HistoryEntry[];
  isPending?: boolean;
  error?: Error | null;
  hasMore?: boolean;
  onLoadMore?: () => void;
  isLoadingMore?: boolean;
  loadMoreFailed?: boolean;
  /** The automation runs that touched the record, shown among the changes by when they ran. */
  runs?: RecordRuns;
}

const ACTION_LABEL: Record<HistoryEntry["action"], string> = {
  create: "Created",
  update: "Updated",
  delete: "Moved to Trash",
  restore: "Restored",
  erase: "Erased",
  merge: "Merged",
};

const ACTOR_LABEL: Record<HistoryEntry["actor"], string> = {
  human: "",
  assistant: "AI assistant",
  mcp: "MCP client",
  automation: "Automation",
  extension: "Extension",
};

export function HistoryList({
  object,
  info,
  entries,
  isPending,
  error,
  hasMore,
  onLoadMore,
  isLoadingMore,
  loadMoreFailed,
  runs,
}: HistoryListProps) {
  if (isPending) {
    return (
      <div className="grid gap-4" aria-busy="true">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
    );
  }
  if (error) return <ErrorState title="Could not load history" error={error} />;
  const runItems = runs?.items ?? [];
  if (!entries.length && !runItems.length) {
    return <EmptyState icon={HistoryIcon} title="No changes yet" />;
  }
  const rows = mergeHistory(entries, runItems, {
    changesHaveMore: Boolean(hasMore),
    runsHaveMore: Boolean(runs?.hasMore),
  });
  // Load whichever list is behind: the one whose last loaded item is the newer.
  const lastAt = (at: string | undefined) => (at ? Date.parse(at) : Number.POSITIVE_INFINITY);
  const changesNext =
    Boolean(hasMore) &&
    (!runs?.hasMore || lastAt(entries.at(-1)?.at) >= lastAt(runItems.at(-1)?.startedAt));
  const more = changesNext
    ? { has: true, load: onLoadMore, loading: isLoadingMore, failed: loadMoreFailed }
    : runs?.hasMore
      ? { has: true, load: runs.loadMore, loading: runs.isLoadingMore, failed: runs.loadMoreFailed }
      : { has: false, load: undefined, loading: false, failed: false };
  return (
    <div className="grid gap-3">
      <ol className="grid gap-4" aria-label="Change history">
        {rows.map((row) => {
          if (row.kind === "run") return <RunRow key={`run:${row.item.id}`} run={row.item} />;
          const entry = row.item;
          // Neither the host's bookkeeping nor a kept name beside its user or record (U14).
          const changes = Object.entries(entry.diff).filter(([field]) => {
            const spec = info?.fields.find((f) => f.name === field);
            return !spec?.internal && !spec?.options?.snapshotOf;
          });
          const who = [entry.userName, ACTOR_LABEL[entry.actor] ?? entry.actor]
            .filter(Boolean)
            .join(" via ");
          return (
            <li key={entry.id} className="grid gap-1 rounded-md border p-3 text-sm">
              <div className="flex flex-wrap items-baseline gap-2">
                <Badge variant="outline">{ACTION_LABEL[entry.action] ?? entry.action}</Badge>
                {who && <span className="font-medium">{who}</span>}
                <time dateTime={entry.at} className="text-xs text-muted-foreground">
                  {formatDateTime(entry.at)}
                </time>
              </div>
              {changes.length > 0 && (
                <dl className="grid gap-1 sm:grid-cols-[10rem_1fr]">
                  {changes.map(([field, change]) => (
                    <div key={field} className="contents">
                      <dt className="text-muted-foreground">
                        {getField(object, field)?.label ?? field}
                      </dt>
                      <dd className="min-w-0 break-words">
                        <span className="text-muted-foreground line-through">
                          <ChangeValue info={info} field={field} value={change.before} />
                        </span>{" "}
                        → <ChangeValue info={info} field={field} value={change.after} />
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          );
        })}
      </ol>
      {more.has && more.load && (
        <LoadMoreSentinel
          label="more history"
          source={{
            hasNextPage: true,
            isFetching: Boolean(more.loading),
            isFetchingNextPage: Boolean(more.loading),
            isFetchNextPageError: Boolean(more.failed),
            fetchNextPage: more.load,
          }}
        />
      )}
    </div>
  );
}

/** One side of a change: an extension field's value as its record page shows it, else as text. */
function ChangeValue({
  info,
  field,
  value,
}: {
  info: ObjectInfo | undefined;
  field: string;
  value: unknown;
}) {
  const spec = info?.fields.find((f) => f.name === field);
  const truncated =
    value !== null &&
    typeof value === "object" &&
    (value as { $truncated?: unknown }).$truncated === true;
  if (!spec?.fieldType || truncated || value === null || value === undefined || value === "") {
    return <>{diffValue(value)}</>;
  }
  return <FieldDisplay field={spec} value={value} />;
}

/** An automation that ran on the record: what it was, when, and how it went, linked to the run. */
function RunRow({ run }: { run: RunData }) {
  return (
    <li className="grid gap-1 rounded-md border p-3 text-sm" data-testid="history-automation-run">
      <div className="flex flex-wrap items-baseline gap-2">
        <Badge variant="outline">
          <ZapIcon aria-hidden />
          Automation
        </Badge>
        <Link
          to="/automations/$id"
          params={{ id: run.automationId }}
          search={{ tab: "runs", run: run.id }}
          className="font-medium hover:underline"
        >
          {run.automationLabel}
        </Link>
        <time dateTime={run.startedAt} className="text-xs text-muted-foreground">
          {formatDateTime(run.startedAt)}
        </time>
      </div>
      <RunOutcome run={run} className="text-xs" />
    </li>
  );
}
