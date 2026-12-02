// History tab: field-level diffs from the audit log, newest first.
import { getField, type ObjectDefinition } from "@composable-os/core/client";
import { Badge } from "@composable-os/ui/components/badge";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { HistoryIcon } from "lucide-react";
import { FieldDisplay } from "#/components/fields/field-widgets";
import { diffValue, formatDateTime } from "#/lib/format";
import type { ObjectInfo } from "#/lib/schema";
import { EmptyState, ErrorState } from "../empty-state.tsx";
import { LoadMoreSentinel } from "../layout/infinite.tsx";
import type { HistoryEntry } from "./adapters.ts";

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
  if (!entries.length) {
    return (
      <EmptyState
        icon={HistoryIcon}
        title="No changes yet"
        noFirstStep="made-elsewhere"
        description="Each time someone changes this record, who changed what shows here."
      />
    );
  }
  return (
    <div className="grid gap-3">
      <ol className="grid gap-4" aria-label="Change history">
        {entries.map((entry) => {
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
      {hasMore && onLoadMore && (
        <LoadMoreSentinel
          label="more history"
          source={{
            hasNextPage: true,
            isFetching: Boolean(isLoadingMore),
            isFetchingNextPage: Boolean(isLoadingMore),
            isFetchNextPageError: Boolean(loadMoreFailed),
            fetchNextPage: onLoadMore,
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
