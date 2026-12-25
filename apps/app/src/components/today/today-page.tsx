// Today, the first screen (stage 79 step 8, ADR 1000): what is on, the person's tasks, what waits
// for them and today's checklists. A day's-work screen (docs/screen-standards.md, D1 to D6).
//
// The host decides what each person sees. The numbers are `today.get`'s answer for the caller
// (ADR 0874: a coach's holds only their own items, and no host item); tasks are the caller's own
// (`task.listMine`); the changes waiting are the approvals queue; the packs' parts are the screens
// the host puts on Today for them (`places.mine`: the parts of Today's tab, from what the packs
// declare and the product's menu, ADR 1410), so this page names no pack. A fixed-role account (a
// coach, the door) has no tasks or approvals: the host gives its role neither.
import { todayDayWords } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Link } from "@tanstack/react-router";
import { CheckCheckIcon } from "lucide-react";
import { todayScreenRefs, useMyPlaces } from "#/lib/places";
import { useOp } from "#/lib/query";
import { AwaitingReview, useAwaitingReview } from "../approvals/awaiting-review.tsx";
import { EmptyState, ErrorState } from "../empty-state.tsx";
import { useReadsHealth } from "../health/health-access.ts";
import { HealthWaiting, useHealthWaiting } from "../health/health-waiting.tsx";
import { PageLayout } from "../layout/page-layout.tsx";
import { FixedRoleHome } from "../screens/fixed-role-shell.tsx";
import {
  isBuiltScreen,
  type MyScreen,
  ScreenView,
  type ScreenViewer,
  useMyScreens,
  viewerOf,
} from "../screens/screens.tsx";
import { GetStarted } from "./get-started.tsx";
import { TodayItems, WAITING_SECTION_ID } from "./today-items.tsx";
import { TodaySection } from "./today-section.tsx";
import { TodayTasks } from "./today-tasks.tsx";

/** The day's numbers, read again every minute and on focus (the host keeps them for 60 seconds). */
function useToday() {
  return useOp("today.get", {}, { refetchOnWindowFocus: true, refetchInterval: 60_000 });
}

/**
 * The pack screens on Today for this person, in the host's order (`places.mine`: the parts of the
 * tab that holds Today's page), each as `screens.mine` lists it and only where this build can draw
 * it. A screen its pack suggests as leading (`onToday.lead`) sits above the day's numbers.
 */
function useTodayScreens() {
  const places = useMyPlaces();
  const mine = useMyScreens();
  const screens = todayScreenRefs(places.data?.places ?? [])
    .map((ref) => mine.data?.screens.find((s) => `${s.pack}/${s.key}` === ref))
    .filter((s): s is MyScreen => s !== undefined && isBuiltScreen(s.pack, s.key));
  return { screens, isPending: places.isPending || mine.isPending };
}

const leads = (screen: MyScreen) => screen.onToday?.lead === true;

export function TodayPage({
  isAdmin,
  packRole,
}: {
  isAdmin: boolean;
  /** A fixed-role account's role (a coach's `bookings.staffmember`), else null. */
  packRole: string | null;
}) {
  const fixedRole = packRole !== null;
  // Whose Today it is: a screen on it may be drawn for its reader (the owner's, a coach's).
  const viewer: ScreenViewer = viewerOf(packRole, isAdmin);
  const today = useToday();
  const { screens, isPending: screensPending } = useTodayScreens();

  // A fixed-role account with nothing on Today (no number, no checklist) keeps its screens page.
  if (fixedRole) {
    if (today.isPending || screensPending) return <Skeleton className="m-6 h-48" />;
    if (!today.data?.items.length && !screens.length) return <FixedRoleHome />;
  }

  return (
    <PageLayout
      title="Today"
      scrollId="today"
      description={today.data ? todayDayWords(today.data) : <Skeleton className="h-5 w-40" />}
    >
      <div className="grid gap-8 pb-6" data-testid="today">
        {/* After a first setup on the product's own screen, until dismissed: an admin's only. */}
        {isAdmin && !fixedRole && <GetStarted />}
        {screens.filter(leads).map((screen) => (
          <ScreenView key={`${screen.pack}/${screen.key}`} screen={screen} viewer={viewer} />
        ))}
        <TodaySection id="today-on" title="On today">
          {today.isPending ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          ) : today.isError ? (
            <ErrorState
              title="Could not load today's numbers"
              error={today.error}
              onRetry={() => void today.refetch()}
            />
          ) : (
            <TodayItems items={today.data.items} />
          )}
        </TodaySection>
        {!fixedRole && <TodayTasks />}
        {!fixedRole && <Waiting isAdmin={isAdmin} />}
        {screens
          .filter((screen) => !leads(screen))
          .map((screen) => (
            // The screen brings its own heading, loading line and empty state.
            <ScreenView key={`${screen.pack}/${screen.key}`} screen={screen} />
          ))}
      </div>
    </PageLayout>
  );
}

/**
 * What waits for this person: health forms and letters to read, for the people who read them, then
 * the changes waiting for a person's say-so, approved or rejected here.
 */
function Waiting({ isAdmin }: { isAdmin: boolean }) {
  const list = useAwaitingReview();
  // Changes, as the tile and the sidebar count them: each is approved or rejected on its own.
  const waiting = list.data?.pendingCount;
  const reads = useReadsHealth();
  const health = useHealthWaiting(reads).data?.items ?? [];
  const counts = [
    ...(health.length ? [`${health.length} to read`] : []),
    ...(waiting === undefined || (health.length && !waiting)
      ? []
      : [`${waiting} change${waiting === 1 ? "" : "s"}`]),
  ];
  return (
    <TodaySection
      id={WAITING_SECTION_ID}
      title="Waiting for you"
      count={counts.join(" · ") || undefined}
      action={
        <Button asChild variant="ghost" className="min-h-11">
          <Link to="/approvals" search={{ tab: "history" }}>
            History
          </Link>
        </Button>
      }
    >
      <HealthWaiting items={health} />
      <AwaitingReview
        isAdmin={isAdmin}
        empty={
          health.length ? (
            // What waits is above: no line says nothing does.
            <span />
          ) : (
            <EmptyState
              icon={CheckCheckIcon}
              title="Nothing is waiting for you"
              description="A change that needs your say-so before it happens shows here, to approve or reject."
              className="py-8"
            />
          )
        }
      />
    </TodaySection>
  );
}
