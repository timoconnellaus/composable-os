// A class as a row of a day's work (stage 86 step 2, U34, U35): its time, its name, who takes it
// and where, and how full it is ("12 / 16"). Two lines at any width. Pressing it opens its roll
// in a sheet (U30). The same row is a day of the timetable on a phone, today's list, and the
// classes offered when booking someone in.
import { formatClock } from "@composable-os/client";
import type { StaffClass } from "@composable-os/pack-bookings/client";
import { classFill } from "@composable-os/pack-bookings/client";
import { WorkFlag, WorkRow } from "../ui-work-row/work-row.tsx";
import type { Words } from "./words.ts";

/** A class's own zone is the zone its times are read in (ADR 0460). */
export const startOf = (klass: StaffClass) => formatClock(klass.startsAt, klass.timeZone);

export const titleOf = (t: Words, klass: StaffClass) => klass.title ?? t("class.untitled");

/** "12 / 16", or "12 booked" where places are not limited. */
export function countOf(t: Words, klass: StaffClass): string {
  const fill = classFill(klass);
  return fill.kind === "open" ? t("class.countOpen", fill) : t("class.count", fill);
}

/** The same for a screen reader: "12 of 16 booked". */
export function countLabelOf(t: Words, klass: StaffClass): string {
  const fill = classFill(klass);
  return fill.kind === "open" ? t("class.countOpenLabel", fill) : t("class.countLabel", fill);
}

/** Who takes it and where: "Sam Rivera · Studio 1". */
export const whereOf = (klass: StaffClass) => [klass.coach, klass.room].filter(Boolean).join(" · ");

export const isCancelled = (klass: StaffClass) => klass.state === "cancelled";

export function ClassRow({
  t,
  klass,
  onOpen,
  quiet = false,
  action,
}: {
  t: Words;
  klass: StaffClass;
  onOpen?: () => void;
  /** Over: drawn quiet. */
  quiet?: boolean;
  action?: React.ReactNode;
}) {
  const cancelled = isCancelled(klass);
  const where = whereOf(klass);
  return (
    <WorkRow
      data-class={klass.id}
      leading={
        <span className="w-[4.25rem] text-sm text-muted-foreground tabular-nums">
          {startOf(klass)}
        </span>
      }
      title={titleOf(t, klass)}
      detail={
        <>
          {where}
          {klass.waiting > 0 && !cancelled ? (
            <>
              {where ? " · " : ""}
              <WorkFlag>{t("class.waiting", { count: klass.waiting })}</WorkFlag>
            </>
          ) : null}
        </>
      }
      meta={
        cancelled ? (
          t("class.cancelled")
        ) : (
          <>
            <span aria-hidden>{countOf(t, klass)}</span>
            <span className="sr-only">{countLabelOf(t, klass)}</span>
          </>
        )
      }
      quiet={quiet || cancelled}
      struck={cancelled}
      {...(onOpen ? { onOpen } : {})}
      action={action}
    />
  );
}
