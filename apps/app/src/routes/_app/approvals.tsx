// Approvals inbox (ADR 0022, stage 2 mockup): change sets agents queued for review, newest first.
// "Awaiting review" lists sets with pending actions; a set stays on screen after it is decided
// so its outcome (cascades, failures) can be read. "History" lists every set, collapsed.
// `?set=chs_…` (from a record's pending badge) outlines and scrolls to one set.

import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { HistoryIcon } from "lucide-react";
import { AwaitingReview } from "#/components/approvals/awaiting-review";
import { ChangeSetCard } from "#/components/approvals/change-set-card";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { useOp } from "#/lib/query";

interface ApprovalsSearch {
  tab?: "history";
  set?: string;
}

export const Route = createFileRoute("/_app/approvals")({
  validateSearch: (search: Record<string, unknown>): ApprovalsSearch => ({
    ...(search.tab === "history" ? { tab: "history" as const } : {}),
    ...(typeof search.set === "string" && /^chs_[\w-]{1,60}$/.test(search.set)
      ? { set: search.set }
      : {}),
  }),
  component: ApprovalsPage,
});

function ApprovalsPage() {
  const { tab = "awaiting", set } = Route.useSearch();
  const navigate = useNavigate({ from: "/approvals" });
  const { isAdmin } = Route.useRouteContext();
  return (
    <PageLayout
      title="Approvals"
      width="lg"
      description="Changes waiting for you. Agents kept working on top of these as if they'd been applied."
      tabs={
        <Tabs
          value={tab}
          onValueChange={(next) =>
            navigate({ search: next === "history" ? { tab: "history" } : {}, replace: true })
          }
        >
          <TabsList>
            <TabsTrigger value="awaiting">Awaiting review</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>
        </Tabs>
      }
    >
      {tab === "history" ? (
        <HistoryTab highlight={set} isAdmin={isAdmin} />
      ) : (
        <AwaitingReview highlight={set} isAdmin={isAdmin} />
      )}
    </PageLayout>
  );
}

function HistoryTab({ highlight, isAdmin }: { highlight?: string; isAdmin: boolean }) {
  const list = useOp("approval.list", { status: "all", limit: 100 }, { staleTime: 0 });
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
  const sets = list.data.items.filter((s) => s.status !== "empty");
  if (!sets.length) {
    return (
      <EmptyState
        icon={HistoryIcon}
        title="No approvals yet"
        noFirstStep="made-elsewhere"
        description="Changes the assistant asks you to approve are kept here, with what you decided."
      />
    );
  }
  return (
    <div className="grid gap-3" data-testid="approval-history">
      {sets.map((s) => (
        <ChangeSetCard
          key={s.id}
          changeSetId={s.id}
          summary={s}
          collapsible
          highlighted={s.id === highlight}
          isAdmin={isAdmin}
        />
      ))}
    </div>
  );
}
