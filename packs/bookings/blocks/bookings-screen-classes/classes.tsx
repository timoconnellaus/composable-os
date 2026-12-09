// Today's classes on a wall screen (stage 83 step 5; decision 17): from the booking system's
// timetable as last loaded from a file (`x.bookings.screenClasses`), not this pack's classes. Each
// class's times, name and coach's first name; the one on now and the next stand out, and those
// over are dimmed. Never who is booked, nor places left.
import { formatClock, formatClockRange, formatDay } from "@composable-os/client";
import type { ScreenViewProps } from "@composable-os/pack-signage/client";
import { useWallNow, WALL_DISPLAY, WallEmpty, WallHeader, WallPage } from "../ui-wall/wall.tsx";

export interface ClassesData {
  date: string;
  zone: string;
  loaded: boolean;
  classes: {
    startsAt: string;
    endsAt: string;
    title: string;
    classType: string | null;
    location: string | null;
    coach: string | null;
  }[];
}

/** The most rows a screen shows at once: from the class before the one on now. */
const ROWS = 5;

export function ClassesView({ data, screen }: ScreenViewProps<ClassesData>) {
  const now = useWallNow(screen.now);
  const clock = formatClock(new Date(now), screen.zone);
  const classes = data.classes;
  const nextAt = classes.findIndex((c) => Date.parse(c.endsAt) > now);
  const nowAt = classes.findIndex(
    (c) => Date.parse(c.startsAt) <= now && Date.parse(c.endsAt) > now,
  );
  const upcoming =
    nowAt === -1 ? nextAt : classes.findIndex((c, i) => i > nowAt && Date.parse(c.startsAt) > now);
  const from = Math.max(
    0,
    Math.min((nextAt === -1 ? classes.length : nextAt) - 1, classes.length - ROWS),
  );
  const rows = classes.slice(from, from + ROWS);
  return (
    <WallPage
      header={
        <WallHeader
          kicker={formatDay(data.date, { weekday: "long", month: "long", year: false })}
          title="Today's classes"
          time={clock}
        />
      }
      hints={[{ keys: ["Back"], label: "Menu" }]}
    >
      {!data.loaded ? (
        <WallEmpty title="No timetable is loaded" />
      ) : !classes.length ? (
        <WallEmpty title="No classes today" />
      ) : (
        <ol className="flex flex-1 flex-col gap-[1rem]" data-wall="classes">
          {rows.map((c, i) => {
            const at = from + i;
            const state =
              at === nowAt
                ? "now"
                : at === upcoming
                  ? "next"
                  : Date.parse(c.endsAt) <= now
                    ? "past"
                    : "later";
            return (
              <li
                key={`${c.startsAt}-${c.title}`}
                data-state={state}
                className={`grid grid-cols-[25rem_1fr_auto] items-center gap-[3rem] rounded-[1rem] px-[2rem] py-[0.9rem] ${
                  state === "now"
                    ? "bg-[var(--wall-accent)] text-[var(--wall-on-accent)]"
                    : state === "next"
                      ? "border-[0.25rem] border-[var(--wall-accent)] bg-[var(--wall-ink-1)]"
                      : state === "past"
                        ? "opacity-40"
                        : "bg-[var(--wall-ink-1)]"
                }`}
              >
                <span className="whitespace-nowrap text-[2.4rem] font-semibold tabular-nums">
                  {formatClockRange(c.startsAt, c.endsAt, data.zone)}
                </span>
                <span className="min-w-0">
                  <span className={`${WALL_DISPLAY} block truncate text-[3.6rem]`}>{c.title}</span>
                  {c.location ? (
                    <span className="block truncate text-[1.8rem] opacity-70">{c.location}</span>
                  ) : null}
                </span>
                <span className="flex items-center gap-[1.5rem] text-[2.6rem]">
                  {state === "now" ? (
                    <span className="rounded-[0.4rem] bg-black/25 px-[0.8rem] text-[1.6rem] font-semibold uppercase tracking-[0.12em]">
                      On now
                    </span>
                  ) : state === "next" ? (
                    <span className="text-[1.6rem] font-semibold uppercase tracking-[0.12em] text-[var(--wall-accent)]">
                      Next
                    </span>
                  ) : null}
                  {c.coach ?? ""}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </WallPage>
  );
}
ClassesView.initialArgs = () => ({});
