// Today, the first screen (stage 79 step 8, ADR 1000; one Today across every slice, stage 86 Part
// D, ADR 1080 decision 4): the person's tasks and the changes waiting for their say-so at the top,
// then one group per slice they see, in the product's order, each headed by the slice's name and
// how much waits there, with "Open <slice>". A group shows the waiting items themselves with their
// action in place (owner's answer 1): the first three of the slice's queue, then "N more", which
// opens the queue. A slice where nothing waits but that has numbers ("sold this week") keeps a
// group for them, with no colour (U34.8); the slices with neither are named in one line. Then the numbers across
// the business, and today's checklists. A day's-work screen (docs/screen-standards.md, D1 to D6).
//
// The host decides what each person sees. The numbers are `today.get`'s answer for the caller
// (ADR 0874: a coach's holds only their own items, and no host item), read once with the dots
// across the top; tasks are the caller's own (`task.listMine`); the changes waiting are the
// approvals queue; the checklists are the pack screen the host lists for them (`screens.mine`).
// A fixed-role account (a coach, the door) has no tasks or approvals: the host gives its role
// neither. Words from the app's message file (U32).
import { DISPLAY_LOCALE, todayDayWords } from "@composable-os/client";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Card } from "@composable-os/ui/components/card";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Link } from "@tanstack/react-router";
import { ArrowRightIcon, CheckCheckIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useMessages } from "#/lib/messages";
import { useMyPlaces } from "#/lib/places";
import { useObjectInfo } from "#/lib/schema";
import { listRoute, type MySlice } from "#/lib/slice-map";
import { useToday } from "#/lib/slices";
import { todayGroups } from "#/lib/today-groups";
import { AwaitingReview, useAwaitingReview } from "../approvals/awaiting-review.tsx";
import { EmptyState, ErrorState } from "../empty-state.tsx";
import { PageLayout } from "../layout/page-layout.tsx";
import { RouteLink } from "../places/route-link.tsx";
import { FixedRoleHome } from "../screens/fixed-role-shell.tsx";
import { isBuiltScreen, ScreenView, useMyScreens } from "../screens/screens.tsx";
import { QueueRows } from "../slices/queue-rows.tsx";
import { type TodayItem, TodayItems, WAITING_SECTION_ID } from "./today-items.tsx";
import { TodaySection } from "./today-section.tsx";
import { TodayTasks } from "./today-tasks.tsx";
import { TodaysChecklists } from "./todays-checklists.tsx";

/**
 * The pack screens that are part of Today, shown in it for whoever the host lists them for.
 * Named here until a screen says which place it sits in (stage 79 steps 2 and 5, `places.mine`).
 */
const TODAY_SCREENS = [
  { pack: "bookings", key: "today" },
  { pack: "dailychecks", key: "today" },
] as const;

/** What this person is on now and next: the first thing on Today (stage 86 step 2). */
const UP_NEXT = "bookings/today";

/** How many of a slice's waiting items its group on Today shows (owner's answer 1). */
const FIRST = 3;

function useTodayScreens() {
  const mine = useMyScreens();
  const screens = (mine.data?.screens ?? []).filter(
    (s) =>
      isBuiltScreen(s.pack, s.key) &&
      TODAY_SCREENS.some((t) => t.pack === s.pack && t.key === s.key),
  );
  return { screens, isPending: mine.isPending };
}

/** "Events, Online and Website": names joined as the display locale joins them. */
function joined(names: readonly string[]): string {
  return new Intl.ListFormat(DISPLAY_LOCALE, { type: "conjunction" }).format(names);
}

export function TodayPage({ isAdmin, fixedRole }: { isAdmin: boolean; fixedRole: boolean }) {
  const t = useMessages("app");
  const today = useToday();
  const mine = useMyPlaces();
  const { screens, isPending: screensPending } = useTodayScreens();

  // A fixed-role account with nothing on Today (no number, no checklist) keeps its screens page.
  if (fixedRole) {
    if (today.isPending || screensPending) return <Skeleton className="m-6 h-48" />;
    if (!today.data?.items.length && !screens.length) return <FixedRoleHome />;
  }

  const slices = mine.data?.slices ?? [];
  const single = slices.length < 2;
  const waiting = new Map((today.data?.slices ?? []).map((s) => [s.key, s.waiting]));
  const items = today.data?.items ?? [];
  const itemsOf = (key: string) => items.filter((i) => i.slice === key);
  // A group for each slice where something waits or that has numbers of its own (a quiet slice's
  // numbers are never dropped); the slices with neither in one line. Across the business: the
  // host's own figures, and an item of a slice this person does not see.
  const { shown, quiet, across: elsewhere } = todayGroups(slices, waiting, items);
  const shownKeys = new Set(shown.map((s) => s.key));
  // Money (the day's takings) is one quiet line at the foot, not a tile (stage 86 step 2).
  const across = elsewhere.filter((i) => i.format !== "money");
  const money = elsewhere.filter((i) => i.format === "money");
  const upNext = screens.find((s) => `${s.pack}/${s.key}` === UP_NEXT);
  const total = [...waiting.values()].reduce((sum, n) => sum + n, 0);
  // Today's checklists sit in the group of the slice the host files them under (the gym's Team),
  // as short rows opening the checklist in a sheet; a person who sees no such group gets them
  // as a section of their own.
  const checklistScreen = screens.find((s) => s.pack === "dailychecks");
  const checklistSlice =
    items.find((i) => i.key === "host.checklists")?.slice ??
    (slices.some((s) => s.key === "team") ? "team" : null);
  const checklistsInGroup = Boolean(checklistSlice && shownKeys.has(checklistSlice));

  return (
    <PageLayout
      title={t("today.title")}
      width="xl"
      scrollId="today"
      description={
        today.data ? (
          `${todayDayWords(today.data)} · ${t("today.thingsWaiting", { count: total })}`
        ) : (
          <Skeleton className="h-5 w-40" />
        )
      }
    >
      <div className="grid gap-8 pb-6" data-testid="today">
        {/* A coach's next class and shift come first; an owner's, the gym's next classes. */}
        {upNext && <ScreenView screen={upNext} />}
        {!fixedRole && (
          <TodaySection id="today-yours" title={t("today.yours")}>
            <Card className="gap-6 px-4 py-4">
              <TodayTasks />
              <Waiting isAdmin={isAdmin} />
            </Card>
          </TodaySection>
        )}
        {today.isPending || mine.isPending ? (
          <Skeleton className="h-40" />
        ) : today.isError ? (
          <ErrorState
            title={t("today.numbersError")}
            error={today.error}
            onRetry={() => void today.refetch()}
          />
        ) : (
          <>
            {shown.map((slice) => (
              <SliceGroup
                key={slice.key}
                slice={slice}
                waiting={waiting.get(slice.key) ?? 0}
                items={itemsOf(slice.key)}
                single={single}
                extra={
                  slice.key === checklistSlice ? (
                    <TodaysChecklists screen={checklistScreen} />
                  ) : undefined
                }
              />
            ))}
            {quiet.length > 0 && (
              <p className="text-sm text-muted-foreground" data-testid="today-quiet">
                {t("today.nothingIn", { slices: joined(quiet.map((s) => s.label)) })}
              </p>
            )}
            {(across.length > 0 || (shownKeys.size === 0 && money.length === 0)) && (
              <TodaySection id="today-on" title={t("today.acrossTitle")}>
                <TodayItems items={across} />
              </TodaySection>
            )}
          </>
        )}
        {checklistScreen && !checklistsInGroup && (
          <TodaySection id="today-checklists" title={t("today.checklists.title")}>
            <Card className="gap-0 py-0 [&_li:first-child]:border-t-0">
              <TodaysChecklists screen={checklistScreen} />
            </Card>
          </TodaySection>
        )}
        {money.length > 0 && <TodayItems items={money} lines empty={false} />}
      </div>
    </PageLayout>
  );
}

/**
 * One slice's group: its name, how much waits and "Open <slice>"; the first three waiting items
 * of its queue with their actions in place, then "N more"; then its other numbers.
 */
function SliceGroup({
  slice,
  waiting,
  items,
  single,
  extra,
}: {
  slice: MySlice;
  waiting: number;
  items: readonly TodayItem[];
  single: boolean;
  /** More of the slice's work drawn after its queue: today's checklists in Team's. */
  extra?: ReactNode;
}) {
  const t = useMessages("app");
  const mine = useMyPlaces();
  const queue = slice.home.queue;
  const { object: queued } = useObjectInfo(queue ?? "");
  const more = queue ? Math.max(0, waiting - FIRST) : 0;
  // The rest of a queue is on its list; of a held object's (it has none), on its slice's home.
  const moreRoute = queued?.heldBy
    ? slice.home.route
    : listRoute(mine.data ?? { places: [] }, queue ?? "").route;
  const id = `today-slice-${slice.key}`;
  return (
    <section aria-labelledby={`${id}-title`} data-testid={id}>
      <Card className="gap-0 py-0">
        <div className="flex min-h-14 flex-wrap items-center gap-2 border-b px-4 py-2">
          <h2 id={`${id}-title`} className="text-lg font-semibold">
            {slice.label}
          </h2>
          {waiting > 0 && (
            <Badge
              variant="secondary"
              className="bg-amber-100 text-amber-900 tabular-nums dark:bg-amber-900/40 dark:text-amber-100"
              aria-label={t("frame.waiting", { label: slice.label, count: waiting })}
            >
              {waiting}
            </Badge>
          )}
          {!single && (
            <RouteLink
              route={slice.home.route}
              className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-sm hover:bg-accent"
              data-testid={`${id}-open`}
            >
              {t("today.open", { slice: slice.label })}
              <ArrowRightIcon className="size-4" aria-hidden />
            </RouteLink>
          )}
        </div>
        {queue && (
          <QueueRows
            queue={queue}
            limit={FIRST}
            empty={false}
            label={t("today.waitingIn", { slice: slice.label })}
          />
        )}
        {more > 0 && queue && (
          <div className="border-t px-4 py-2">
            <RouteLink
              route={moreRoute}
              className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground"
              data-testid={`${id}-more`}
            >
              {t("today.more", { count: more })}
            </RouteLink>
          </div>
        )}
        {extra}
        {items.length > 0 && (
          <div className="border-t p-4">
            <TodayItems items={items} empty={false} />
          </div>
        )}
      </Card>
    </section>
  );
}

/** The changes waiting for a person's say-so, approved or rejected here. */
function Waiting({ isAdmin }: { isAdmin: boolean }) {
  const t = useMessages("app");
  const list = useAwaitingReview();
  const waiting = list.data?.items.length;
  return (
    <TodaySection
      id={WAITING_SECTION_ID}
      title={t("today.waitingTitle")}
      level={3}
      count={waiting === undefined ? undefined : t("today.toReview", { count: waiting })}
      action={
        <Button asChild variant="ghost" className="min-h-11">
          <Link to="/approvals" search={{ tab: "history" }}>
            {t("today.history")}
          </Link>
        </Button>
      }
    >
      <AwaitingReview
        isAdmin={isAdmin}
        empty={
          <EmptyState
            icon={CheckCheckIcon}
            title={t("today.nothingWaitingYou")}
            description={t("today.nothingWaitingYouHelp")}
            className="py-8"
          />
        }
      />
    </TodaySection>
  );
}
