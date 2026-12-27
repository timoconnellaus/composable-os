// Owes money (stage 160, ADR 2203): everyone who owes the business, longest first, with how much,
// since when, how often their card was tried and a message to send (`owing.list`). A person's name
// opens their payments, where an amount is taken off or no longer asked for. Kind: a day's-work
// screen, wide, as a list is.
import { formatDay } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@composable-os/ui/components/item";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleCheckIcon } from "lucide-react";
import { useState } from "react";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { PageCount, PageLayout } from "#/components/layout/page-layout";
import { OwingMessageDialog } from "#/components/owing/message-dialog";
import { amountsWords, howLong, type Owing, triedWords } from "#/components/owing/words";
import { opensWith, read } from "#/lib/page-reads";
import { preloadOp, useOp } from "#/lib/query";

export const Route = createFileRoute("/_app/owing")({
  staticData: { pageWidth: "wide", skeleton: "table" },
  loader: (page) => opensWith(page, [read("owing.list", {})]),
  component: OwingPage,
});

function OwingPage() {
  const list = useOp("owing.list", {});
  const [writing, setWriting] = useState<Owing | null>(null);
  const people = list.data?.people ?? [];
  return (
    <PageLayout
      title="Owes money"
      count={
        <PageCount value={list.data?.people.length} isPending={list.isPending} noun="people" />
      }
      description={
        list.data?.total.length ? `${amountsWords(list.data.total)} in all, longest first.` : null
      }
    >
      {list.isPending ? (
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : list.isError ? (
        <ErrorState
          title="Could not load who owes money"
          error={list.error}
          onRetry={() => void list.refetch()}
        />
      ) : people.length ? (
        <ItemGroup className="gap-2" aria-label="Who owes money">
          {people.map((person) => (
            <OwingRow key={person.personId} person={person} onMessage={() => setWriting(person)} />
          ))}
        </ItemGroup>
      ) : (
        <EmptyState icon={CircleCheckIcon} title="No one owes money" />
      )}
      {writing && (
        <OwingMessageDialog
          personId={writing.personId}
          name={writing.name}
          onClose={() => setWriting(null)}
        />
      )}
    </PageLayout>
  );
}

function OwingRow({ person, onMessage }: { person: Owing; onMessage: () => void }) {
  const what = [...new Set(person.owed.map((debt) => debt.title).filter(Boolean))].join(", ");
  const facts = [
    what,
    triedWords(person),
    person.messagedAt
      ? `Emailed ${formatDay(person.messagedAt, { weekday: "short", year: false })}`
      : null,
  ].filter(Boolean);
  const long = howLong(person.since);
  return (
    <Item variant="outline" role="listitem" data-cos="row:owing">
      <ItemContent className="min-w-0 max-sm:basis-full">
        <ItemTitle>
          <Link
            to="/people/$id"
            params={{ id: person.personId }}
            search={{ tab: "payments" }}
            className="hover:underline max-sm:flex max-sm:min-h-11 max-sm:items-center"
          >
            {person.name}
          </Link>
        </ItemTitle>
        <ItemDescription className="line-clamp-none">{facts.join(" · ")}</ItemDescription>
      </ItemContent>
      <ItemActions className="max-sm:w-full max-sm:justify-between">
        <span className="grid justify-items-start sm:justify-items-end">
          <span className="font-medium tabular-nums">{amountsWords(person.total)}</span>
          <span className="text-xs text-muted-foreground">
            {long === "today" ? "since today" : `for ${long}`}
          </span>
        </span>
        <Button
          variant="outline"
          size="sm"
          className="max-sm:h-11"
          aria-label={`Email ${person.name}`}
          onClick={onMessage}
        >
          Email
        </Button>
      </ItemActions>
    </Item>
  );
}
