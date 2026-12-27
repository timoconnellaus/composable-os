// Credit and gift cards (stage 155): what the business owes in them today, what happened to them
// over the days chosen, what ran out among it (credit.report), and the gift cards bought
// (giftCard.list). No names but a gift card's. A list, so wide.
import { creditName } from "@composable-os/client";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { LoadMore } from "@composable-os/ui/components/load-more";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link } from "@tanstack/react-router";
import { GiftIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useCreditAccess } from "#/components/credit/access";
import { GiftCardsTable } from "#/components/credit/gift-cards";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { localDay } from "#/lib/format";
import { formatMoney } from "#/lib/money";
import { opensWith, read, readFirst } from "#/lib/page-reads";
import { useInfiniteOp, useOp } from "#/lib/query";

export const Route = createFileRoute("/_app/orders/credit")({
  staticData: { pageWidth: "wide", skeleton: "cards" },
  loader: (page) =>
    opensWith(page, [
      page.context.navPermissions.includes("finance:read") &&
        read("credit.report", { from: daysAgo("30") }),
      readFirst("giftCard.list", GIFT_CARDS),
    ]),
  component: CreditPage,
});

const PERIODS = { "30": "Last 30 days", "90": "Last 90 days", "365": "Last 12 months" } as const;
type Period = keyof typeof PERIODS;
const daysAgo = (period: Period) => localDay(new Date(Date.now() - Number(period) * 86_400_000));
const GIFT_CARDS = { limit: 50 };

function CreditPage() {
  const { reports } = useCreditAccess();
  return (
    <PageLayout
      title="Credit and gift cards"
      back={{ to: "/orders", label: "Orders" }}
      description="What people have paid or been given and not spent yet."
    >
      <div className="grid grid-cols-1 gap-6">
        {reports && <Report />}
        <GiftCards />
      </div>
    </PageLayout>
  );
}

function Report() {
  const [period, setPeriod] = useState<Period>("30");
  const report = useOp("credit.report", { from: daysAgo(period) });
  if (report.isError) {
    return (
      <ErrorState
        title="Could not load what is owed in credit"
        error={report.error}
        onRetry={() => void report.refetch()}
      />
    );
  }
  if (report.isPending) return <Skeleton className="h-48" />;
  const { currency, owed, during } = report.data;
  if (!currency) {
    return <EmptyState icon={GiftIcon} title="Set your currency in Settings, Orders first" />;
  }
  const money = (amount: number) => formatMoney(amount, currency);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>You owe today</CardTitle>
        </CardHeader>
        <CardContent>
          <Figures>
            <Figure label={`${creditName()} people have`}>{money(owed.credit)}</Figure>
            <Figure label="Left on gift cards">{money(owed.giftCards)}</Figure>
            <Figure label="Together" strong>
              {money(owed.credit + owed.giftCards)}
            </Figure>
            <Figure label="People with credit">{owed.people}</Figure>
          </Figures>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>What happened</CardTitle>
          <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
            <SelectTrigger size="sm" aria-label="Which days">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(PERIODS) as Period[])
                .sort((a, b) => Number(a) - Number(b))
                .map((p) => (
                  <SelectItem key={p} value={p}>
                    {PERIODS[p]}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent>
          <Figures>
            <Figure label="Given by your team">{money(during.given)}</Figure>
            <Figure label="Gift cards sold">{money(during.sold)}</Figure>
            <Figure label="Put back by refunds">{money(during.refunded)}</Figure>
            <Figure label="Spent">{money(during.used)}</Figure>
            <Figure label="Taken back">{money(during.takenBack)}</Figure>
            <Figure label="Ran out">{money(during.ranOut)}</Figure>
          </Figures>
        </CardContent>
      </Card>
    </div>
  );
}

function Figures({ children }: { children: ReactNode }) {
  return <dl className="grid gap-2 text-sm">{children}</dl>;
}

function Figure({
  label,
  strong = false,
  children,
}: {
  label: string;
  strong?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? "border-t pt-2 font-semibold" : ""}`}>
      <dt className={strong ? undefined : "text-muted-foreground"}>{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  );
}

function GiftCards() {
  const cards = useInfiniteOp("giftCard.list", GIFT_CARDS);
  const items = cards.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <section aria-labelledby="gift-cards" className="grid grid-cols-1 gap-3">
      <h2 id="gift-cards" className="text-lg font-semibold">
        Gift cards
      </h2>
      {cards.isPending ? (
        <Skeleton className="h-32" />
      ) : cards.isError && !items.length ? (
        <ErrorState
          title="Could not load gift cards"
          error={cards.error}
          onRetry={() => void cards.refetch()}
        />
      ) : !items.length ? (
        <EmptyState
          icon={GiftIcon}
          title="No gift cards sold yet"
          description={
            <>
              Turn them on in{" "}
              <Link to="/settings/orders" className="underline underline-offset-4">
                Settings, Orders
              </Link>
              .
            </>
          }
        />
      ) : (
        <div className="rounded-md border">
          <GiftCardsTable cards={items} withOrder />
        </div>
      )}
      {cards.hasNextPage && (
        <div>
          <LoadMore
            fetching={cards.isFetchingNextPage}
            onClick={() => void cards.fetchNextPage()}
          />
        </div>
      )}
    </section>
  );
}
