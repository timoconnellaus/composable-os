// A coach's own one to ones today, on their phone. Follows the owner's drawing
// (.kim/mockups/gym/coaching/, "a-coachs-day"): the day in order with what is done, one opened,
// marked done or not come, then the same client's next. The host lists only the signed-in
// person's own; under it, who is due a review and the times kept every week (stage 174). Whether one may be marked yet, and what pays for the next, are its answers.
import { formatClock, formatDay } from "@composable-os/client";
import type { BookingsHooks, CoachSession } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { CouldNotLoad, Loading } from "../bookings-one-to-one-parts/parts.tsx";
import { WeeklyTimes } from "../bookings-one-to-one-parts/weekly-times.tsx";
import { Badge } from "../ui-badge/badge.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { DueReviews } from "./due-reviews.tsx";
import { OneSession } from "./one-session.tsx";

export type CoachDayHooks = Pick<
  BookingsHooks,
  | "useCoachOneToOnes"
  | "useCoachOneToOne"
  | "useCoachMark"
  | "useCoachTimes"
  | "useCoachBookNext"
  | "useCoachHoldWeekly"
  | "useCoachWeeklyTimes"
  | "useCoachStopWeekly"
  | "useCoachReviews"
>;

/** "Personal training, 45 min · by video". */
const whatItIs = (s: CoachSession) =>
  [
    `${s.title ?? t("gym.oneToOne.one")}, ${s.minutes} min`,
    s.video ? t("gym.oneToOne.byVideo") : "",
  ]
    .filter(Boolean)
    .join(" · ");

export function CoachDay({ bookings, recordId }: { bookings: CoachDayHooks; recordId?: string }) {
  const day = bookings.useCoachOneToOnes({});
  // One a notice opens (`recordId`), or one pressed here.
  const [opened, setOpened] = useState<string | null>(recordId ?? null);
  const [notice, setNotice] = useState<string | null>(null);
  const weekly = bookings.useCoachWeeklyTimes();
  const stop = bookings.useCoachStopWeekly();
  if (opened) {
    return (
      <OneSession
        key={opened}
        bookings={bookings}
        appointmentId={opened}
        onBack={() => {
          setOpened(null);
          void day.refetch?.();
        }}
        onDone={(said) => {
          setOpened(null);
          setNotice(said);
          void day.refetch?.();
          void weekly.refetch?.();
        }}
      />
    );
  }
  const sessions = day.data?.sessions ?? [];
  const zone = day.data?.timeZone ?? null;
  const done = sessions.filter((s) => s.state === "attended").length;
  return (
    <div>
      <PageHeader
        title={t("gym.coachDay.title")}
        dated
        description={
          day.data
            ? [
                formatDay(day.data.date, { weekday: "short", year: false }),
                sessions.length ? t("gym.coachDay.count", { count: sessions.length, done }) : "",
              ]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
      />
      <div className="grid gap-4 px-4 py-4 sm:px-6">
        {notice ? (
          <p role="status" className="rounded-md border bg-muted px-4 py-3 text-sm">
            {notice}
          </p>
        ) : null}
        {day.error ? (
          <CouldNotLoad onAgain={() => void day.refetch?.()} />
        ) : !day.data ? (
          <Loading />
        ) : sessions.length ? (
          <ul className="grid gap-2" aria-label={t("gym.oneToOne.title")}>
            {sessions.map((s) => (
              <li key={s.id}>
                <ItemButton
                  className="flex-nowrap"
                  onClick={() => {
                    setNotice(null);
                    setOpened(s.id);
                  }}
                >
                  <ItemContent>
                    <ItemTitle>
                      {[formatClock(s.startsAt, zone), s.client?.name].filter(Boolean).join(" · ")}
                    </ItemTitle>
                    <ItemDescription>{whatItIs(s)}</ItemDescription>
                  </ItemContent>
                  {s.state === "attended" || s.state === "no_show" ? (
                    <Badge variant="secondary">
                      {t(s.state === "attended" ? "gym.coachDay.done" : "gym.coachDay.didNotCome")}
                    </Badge>
                  ) : null}
                  <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </ItemButton>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title={t(day.data.profile ? "gym.coachDay.none" : "gym.coachDay.noProfile")}
            description={t(
              day.data.profile ? "gym.coachDay.noneLine" : "gym.coachDay.noProfileLine",
            )}
          />
        )}
        <DueReviews bookings={bookings} />
        <WeeklyTimes
          times={weekly.data?.times ?? []}
          lineOf={(w) =>
            [w.person?.name ?? t("gym.coachDay.noName"), w.service].filter(Boolean).join(" · ")
          }
          busy={stop.isPending}
          onStop={async (weeklyId) => {
            try {
              const answer = await stop.mutateAsync({ weeklyId });
              setNotice(answer.result === "refused" ? answer.message : t("gym.weeklyTime.stopped"));
            } catch {
              setNotice(t("gym.oneToOne.offline"));
            }
            void weekly.refetch?.();
          }}
        />
      </div>
    </div>
  );
}
