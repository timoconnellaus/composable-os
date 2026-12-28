// Who is due a regular review with the signed-in coach, or overdue, and not booked (stage 174,
// ADR 2347): on Today, and under a coach's own day. No drawing has it; a row each, as the
// waiting asks on Today are. Nobody due shows nothing.
import { formatDay } from "@composable-os/client";
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";

export function DueReviews({ bookings }: { bookings: Pick<BookingsHooks, "useCoachReviews"> }) {
  const reviews = bookings.useCoachReviews().data?.reviews ?? [];
  if (!reviews.length) return null;
  return (
    <QueueGroup
      tone="plain"
      hasNote={false}
      label={t("gym.review.due")}
      count={reviews.length}
      rows={reviews.map((r, i) => (
        <WorkRow
          key={r.id}
          className="self-stretch"
          divider={i > 0}
          title={r.person.name ?? t("gym.coachDay.noName")}
          line={[
            r.service,
            t(r.overdue ? "gym.review.overdue" : "gym.review.weekOf", {
              day: formatDay(r.weekOf, { weekday: "short", year: false }),
            }),
          ]
            .filter(Boolean)
            .join(" · ")}
          hasFact1={false}
          hasFact2={false}
          hasFact3={false}
          hasAction={false}
        />
      ))}
    />
  );
}

/** The same on Today, which gives its parts no padding. */
export function TodayReviews({ bookings }: { bookings: Pick<BookingsHooks, "useCoachReviews"> }) {
  return (
    <section aria-label={t("gym.review.due")} className="px-6 pt-4 empty:hidden">
      <DueReviews bookings={bookings} />
    </section>
  );
}
