// The changes waiting for review, newest first: each change set as a card with Approve and Reject
// (the Approvals page's "Awaiting review" tab, and Today's "Waiting for you"). A set stays on
// screen after it is decided, so its outcome (cascades, failures) can be read.
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { CheckCheckIcon } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { EACH_OPENING_MS, useOp } from "#/lib/query";
import { EmptyState, ErrorState } from "../empty-state.tsx";
import { ChangeSetCard } from "./change-set-card.tsx";

/** The change sets with actions waiting. Read again on focus and every minute (D6). */
/** The queue's input, shared with the loaders of the pages that show it. */
export const AWAITING_REVIEW = { status: "awaiting_review", limit: 50 } as const;

export function useAwaitingReview() {
  return useOp("approval.list", AWAITING_REVIEW, {
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    staleTime: EACH_OPENING_MS,
  });
}

export function AwaitingReview({
  highlight,
  isAdmin,
  empty,
}: {
  /** Outline and scroll to this set (opened from a record's pending badge). */
  highlight?: string | undefined;
  isAdmin: boolean;
  /** Shown when nothing waits; the Approvals page's own words by default. */
  empty?: ReactNode;
}) {
  const list = useAwaitingReview();
  // Sets seen while this is open stay listed once decided, showing their outcome.
  const [seen, setSeen] = useState<string[]>(highlight ? [highlight] : []);
  useEffect(() => {
    const ids = list.data?.items.map((s) => s.id) ?? [];
    setSeen((current) => {
      const next = [...new Set([...current, ...ids])].sort().reverse();
      return next.length === current.length && next.every((id, i) => id === current[i])
        ? current
        : next;
    });
  }, [list.data]);

  if (list.isPending) return <Skeleton className="h-40 rounded-xl" />;
  if (list.isError) {
    return (
      <ErrorState
        title="Could not load approvals"
        error={list.error}
        onRetry={() => void list.refetch()}
      />
    );
  }
  if (!seen.length) {
    return (
      empty ?? (
        <EmptyState
          icon={CheckCheckIcon}
          title="Nothing waiting for review"
          description="When an agent queues a change that needs a person, it shows up here."
        />
      )
    );
  }
  return (
    <div className="grid gap-4" data-testid="awaiting-review">
      {seen.map((id) => {
        const summary = list.data.items.find((s) => s.id === id);
        return (
          <ChangeSetCard
            key={id}
            changeSetId={id}
            {...(summary ? { summary } : {})}
            highlighted={id === highlight}
            isAdmin={isAdmin}
          />
        );
      })}
    </div>
  );
}
