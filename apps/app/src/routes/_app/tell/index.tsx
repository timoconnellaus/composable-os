// Tell members (stage 188, ADR 2480; agreed mock-up: .kim/mockups/gym/community/gym-screens.html,
// "Tell members"): what the business has told its people, newest first, with how many have opened
// it (`notice.list`). Kind: a day's-work list, wide.
import { Badge } from "@composable-os/ui/components/badge";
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
import { MegaphoneIcon, PlusIcon } from "lucide-react";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { type Notice, sentWords, tellTitle } from "#/components/notices/words";
import { useBusinessPlace } from "#/lib/business-place";
import { opensWith, read } from "#/lib/page-reads";
import { useOp } from "#/lib/query";

export const Route = createFileRoute("/_app/tell/")({
  staticData: { pageWidth: "wide", skeleton: "list" },
  loader: (page) => opensWith(page, [read("notice.list", {})]),
  component: TellPage,
});

function TellPage() {
  const list = useOp("notice.list", {});
  const items = list.data?.items ?? [];
  const start = (
    <Button asChild>
      <Link to="/tell/new">
        <PlusIcon aria-hidden="true" />
        New message
      </Link>
    </Button>
  );
  return (
    <PageLayout title={tellTitle()} actions={items.length ? start : undefined}>
      {list.isPending ? (
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : list.isError ? (
        <ErrorState
          title="Could not load what you've told people"
          error={list.error}
          onRetry={() => void list.refetch()}
        />
      ) : items.length ? (
        <ItemGroup className="gap-2" aria-label="What you've told people">
          {items.map((notice) => (
            <NoticeRow key={notice.id} notice={notice} />
          ))}
        </ItemGroup>
      ) : (
        <EmptyState
          icon={MegaphoneIcon}
          title="Nothing sent yet"
          description="Tell people about new hours, a rule, a class or a new price."
          action={start}
        />
      )}
    </PageLayout>
  );
}

function NoticeRow({ notice }: { notice: Notice }) {
  const { zone } = useBusinessPlace();
  return (
    <Item variant="outline" role="listitem" data-cos="row:notice">
      <ItemContent className="min-w-0">
        <ItemTitle>
          <Link
            to="/tell/$id"
            params={{ id: notice.id }}
            className="hover:underline max-sm:flex max-sm:min-h-11 max-sm:items-center"
          >
            {notice.title}
          </Link>
        </ItemTitle>
        <ItemDescription className="line-clamp-none">
          {[notice.who, sentWords(notice, zone)].join(" · ")}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        {notice.state === "sent" ? (
          <span className="text-sm tabular-nums text-muted-foreground">
            {notice.told + notice.sending === 0
              ? "Nobody told yet"
              : `Opened by ${notice.opened} of ${notice.told + notice.sending}`}
          </span>
        ) : (
          <Badge variant="outline">{notice.state === "scheduled" ? "Planned" : "Stopped"}</Badge>
        )}
      </ItemActions>
    </Item>
  );
}
