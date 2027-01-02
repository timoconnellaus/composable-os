// Subscriptions (stage 32a): every subscription the payment provider runs for this org, newest
// first (subscription.list), in the views staff need: all, trials, failing (past due or unpaid,
// the daily list of failing payments) and ending (set to end with their period). The state is the
// host's mirror of the provider's; nothing here moves one. The view lives in `?view=`, so the
// notifications' links land on it.
import { say } from "@composable-os/client";
import type { CoreInput } from "@composable-os/core";
import { LoadMore } from "@composable-os/ui/components/load-more";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@composable-os/ui/components/table";
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { RepeatIcon } from "lucide-react";
import { useMemo } from "react";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { PersonName } from "#/components/person-name";
import { OffersTable } from "#/components/subscriptions/offers-table";
import { SubscriptionStateBadge } from "#/components/subscriptions/subscription-state-badge";
import { formatDate } from "#/lib/format";
import { formatMoney, paidEvery } from "#/lib/money";
import { opensWith, readFirst } from "#/lib/page-reads";
import { useInfiniteOp } from "#/lib/query";

type SubscriptionsView = "all" | "trials" | "failing" | "ending" | "offers";
const VIEWS: readonly SubscriptionsView[] = ["all", "trials", "failing", "ending", "offers"];

type ListInput = CoreInput<"subscription.list">;
/** The views that list subscriptions; `offers` is the continuation offers report. */
type ListView = Exclude<SubscriptionsView, "offers">;

const FILTERS: Record<ListView, ListInput["filter"] | undefined> = {
  all: undefined,
  trials: { field: "state", op: "eq", value: "trialing" },
  failing: { field: "state", op: "in", value: ["past_due", "unpaid"] },
  ending: {
    and: [
      {
        or: [
          { field: "cancelAtPeriodEnd", op: "eq", value: true },
          { field: "cancelAt", op: "is_not_null" },
        ],
      },
      { field: "state", op: "in", value: ["trialing", "active", "past_due"] },
    ],
  },
};

const EMPTY: Record<ListView, string> = {
  all: "No subscriptions yet",
  trials: "No one is on a trial",
  failing: "No payments are failing",
  ending: "No subscriptions are set to end",
};

export const Route = createFileRoute("/_app/subscriptions/")({
  staticData: { pageWidth: "wide", skeleton: "table" },
  validateSearch: (search: Record<string, unknown>): { view?: SubscriptionsView } =>
    VIEWS.includes(search.view as SubscriptionsView) && search.view !== "all"
      ? { view: search.view as SubscriptionsView }
      : {},
  loaderDeps: ({ search }) => ({ view: search.view ?? "all" }),
  loader: (page) =>
    opensWith(page, [
      page.deps.view !== "offers" &&
        readFirst("subscription.list", subscriptionsInput(page.deps.view)),
    ]),
  component: SubscriptionsPage,
});

function SubscriptionsPage() {
  const { view = "all" } = Route.useSearch();
  const navigate = useNavigate({ from: "/subscriptions/" });
  return (
    <PageLayout
      title="Subscriptions"
      description={say(
        "What {term:customers} pay for every period. The payment provider charges and retries; the state here follows what it confirms.",
      )}
      tabs={
        <Tabs
          value={view}
          onValueChange={(next) =>
            navigate({
              search: next === "all" ? {} : { view: next as SubscriptionsView },
              replace: true,
            })
          }
        >
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="trials">Trials</TabsTrigger>
            <TabsTrigger value="failing">Failing</TabsTrigger>
            <TabsTrigger value="ending">Ending</TabsTrigger>
            <TabsTrigger value="offers">Continuation offers</TabsTrigger>
          </TabsList>
        </Tabs>
      }
    >
      {view === "offers" ? <OffersTable /> : <SubscriptionsTable view={view} />}
    </PageLayout>
  );
}

/** One tab's list input. */
function subscriptionsInput(view: ListView): ListInput {
  const filter = FILTERS[view];
  return {
    ...(filter ? { filter } : {}),
    sort:
      view === "failing"
        ? { field: "failingSince", direction: "asc" }
        : view === "all"
          ? { field: "createdAt", direction: "desc" }
          : { field: "currentPeriodEnd", direction: "asc" },
    limit: 50,
  };
}

function SubscriptionsTable({ view }: { view: ListView }) {
  const list = useInfiniteOp("subscription.list", subscriptionsInput(view));
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);

  if (list.isPending) {
    return (
      <div className="grid gap-2" aria-busy="true">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    );
  }
  if (list.isError && !items.length) {
    return (
      <ErrorState
        title="Could not load subscriptions"
        error={list.error}
        onRetry={() => void list.refetch()}
      />
    );
  }
  if (!items.length) return <EmptyState icon={RepeatIcon} title={EMPTY[view]} />;
  return (
    <div className="grid gap-3">
      <div className="rounded-md border">
        <Table aria-label="Subscriptions">
          <TableHeader>
            <TableRow>
              <TableHead>Plan</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>State</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>{view === "failing" ? "Failing since" : "Period to"}</TableHead>
              <TableHead>Started</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((s) => (
              <TableRow key={s.id} data-testid="subscription-row">
                <TableCell>
                  <Link
                    to="/subscriptions/$id"
                    params={{ id: s.id }}
                    className="font-medium hover:underline"
                  >
                    {s.planTitle}
                  </Link>
                  {s.cancelAtPeriodEnd || s.cancelAt ? (
                    <span className="ml-2 text-xs text-muted-foreground">ending</span>
                  ) : null}
                </TableCell>
                <TableCell>
                  <PersonName id={s.holderPersonId ?? s.payerPersonId} otherwise="" />
                </TableCell>
                <TableCell>
                  <SubscriptionStateBadge subscription={s} />
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {`${formatMoney(s.amount, s.currency)} ${paidEvery(s.interval, s.intervalCount)}`}
                </TableCell>
                <TableCell>{s.email ?? ""}</TableCell>
                <TableCell>
                  {formatDate(
                    (view === "failing" ? s.failingSince : (s.cancelAt ?? s.currentPeriodEnd)) ??
                      null,
                  )}
                </TableCell>
                <TableCell>{formatDate(s.createdAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {list.hasNextPage && (
        <div>
          <LoadMore fetching={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()} />
        </div>
      )}
    </div>
  );
}
