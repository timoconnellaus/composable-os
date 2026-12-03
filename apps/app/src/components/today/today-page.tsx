// Today, the first screen (stage 79 step 8, ADR 1000): what is on, the person's tasks, what waits
// for them and today's checklists. A day's-work screen (docs/screen-standards.md, D1 to D6).
//
// The host decides what each person sees. The numbers are `today.get`'s answer for the caller
// (ADR 0874: a coach's holds only their own items, and no host item); tasks are the caller's own
// (`task.listMine`); the changes waiting are the approvals queue; the checklists are the pack
// screen the host lists for them (`screens.mine`), absent where it is not installed. A fixed-role
// account (a coach, the door) has no tasks or approvals: the host gives its role neither.
import { todayDayWords } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Link } from "@tanstack/react-router";
import { CheckCheckIcon } from "lucide-react";
import { useOp } from "#/lib/query";
import { AwaitingReview, useAwaitingReview } from "../approvals/awaiting-review.tsx";
import { EmptyState, ErrorState } from "../empty-state.tsx";
import { PageLayout } from "../layout/page-layout.tsx";
import { FixedRoleHome } from "../screens/fixed-role-shell.tsx";
import { isBuiltScreen, ScreenView, useMyScreens } from "../screens/screens.tsx";
import { TodayItems, WAITING_SECTION_ID } from "./today-items.tsx";
import { TodaySection } from "./today-section.tsx";
import { TodayTasks } from "./today-tasks.tsx";

/**
 * The pack screens that are part of Today, shown in it for whoever the host lists them for.
 * Named here until a screen says which place it sits in (stage 79 steps 2 and 5, `places.mine`).
 */
const TODAY_SCREENS = [{ pack: "dailychecks", key: "today" }] as const;

/** The day's numbers, read again every minute and on focus (the host keeps them for 60 seconds). */
function useToday() {
  return useOp("today.get", {}, { refetchOnWindowFocus: true, refetchInterval: 60_000 });
}

function useTodayScreens() {
  const mine = useMyScreens();
  const screens = (mine.data?.screens ?? []).filter(
    (s) =>
      isBuiltScreen(s.pack, s.key) &&
      TODAY_SCREENS.some((t) => t.pack === s.pack && t.key === s.key),
  );
  return { screens, isPending: mine.isPending };
}

export function TodayPage({ isAdmin, fixedRole }: { isAdmin: boolean; fixedRole: boolean }) {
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
      width="xl"
      scrollId="today"
      description={today.data ? todayDayWords(today.data) : <Skeleton className="h-5 w-40" />}
    >
      <div className="grid gap-8 pb-6" data-testid="today">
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
        {screens.map((screen) => (
          // Today names each screen it holds, as the page holding a screen does (a screen does not
          // name itself, so on its own page its name is said once); the screen brings its loading
          // line and empty state.
          <TodaySection
            key={`${screen.pack}/${screen.key}`}
            id={`today-${screen.pack}-${screen.key}`}
            title={screen.label}
          >
            <ScreenView screen={screen} />
          </TodaySection>
        ))}
      </div>
    </PageLayout>
  );
}

/** The changes waiting for a person's say-so, approved or rejected here. */
function Waiting({ isAdmin }: { isAdmin: boolean }) {
  const list = useAwaitingReview();
  const waiting = list.data?.items.length;
  return (
    <TodaySection
      id={WAITING_SECTION_ID}
      title="Waiting for you"
      count={waiting === undefined ? undefined : `${waiting} to review`}
      action={
        <Button asChild variant="ghost" className="min-h-11">
          <Link to="/approvals" search={{ tab: "history" }}>
            History
          </Link>
        </Button>
      }
    >
      <AwaitingReview
        isAdmin={isAdmin}
        empty={
          <EmptyState
            icon={CheckCheckIcon}
            title="Nothing is waiting for you"
            noFirstStep="all-done"
            description="A change that needs your say-so before it happens shows here, to approve or reject."
            className="py-8"
          />
        }
      />
    </TodaySection>
  );
}
