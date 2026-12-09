// Today's classes on a wall screen (stage 83 step 5; decision 17): from the booking system's
// timetable as last loaded from a file (`x.bookings.screenClasses`), not this pack's classes. As the
// first gym's TV lists them: up to six from the first not yet over, each its start time, name and
// coach's first name; the one on now and the next stand out, those over are dimmed, and once all
// are over the last few with "That's all for today". Never who is booked, nor places left.
import { formatClock, formatDay } from "@composable-os/client";
import type { ScreenViewProps } from "@composable-os/pack-signage/client";
import {
  useWallNow,
  WALL_DISPLAY,
  WallEmpty,
  WallHeader,
  WallPage,
  wallClock,
} from "../ui-wall/wall.tsx";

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

/** The most rows a screen shows at once, from the first class not yet over. */
const ROWS = 6;
/** Once every class is over: the last few. */
const LAST = 4;

export function ClassesView({ data, screen }: ScreenViewProps<ClassesData>) {
  const now = useWallNow(screen.now);
  const clock = formatClock(new Date(now), screen.zone);
  const classes = data.classes;
  const firstLive = classes.findIndex((c) => Date.parse(c.endsAt) > now);
  const from =
    firstLive === -1
      ? Math.max(0, classes.length - LAST)
      : Math.max(0, Math.min(firstLive, classes.length - ROWS));
  const rows = classes.slice(from, from + ROWS);
  // The first class not yet started, after any on now: next.
  const nextAt = classes.findIndex((c) => Date.parse(c.startsAt) > now);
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
        <ol
          className="grid min-h-0 flex-1 gap-[0.8rem]"
          // Six rows share the room, whatever the screen: none is ever cut off.
          style={{ gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))` }}
          data-wall="classes"
        >
          {rows.map((c, i) => {
            const at = from + i;
            const state =
              Date.parse(c.endsAt) <= now
                ? "past"
                : Date.parse(c.startsAt) <= now
                  ? "now"
                  : at === nextAt
                    ? "next"
                    : "later";
            const start = wallClock(formatClock(new Date(c.startsAt), data.zone));
            return (
              <li
                key={`${c.startsAt}-${c.title}`}
                data-state={state}
                className={`grid min-h-0 grid-cols-[17rem_1fr_auto] items-center gap-[3rem] overflow-hidden rounded-[1rem] px-[2rem] ${
                  state === "now"
                    ? "bg-[var(--wall-accent)] text-[var(--wall-on-accent)]"
                    : state === "next"
                      ? "border-[0.25rem] border-[var(--wall-accent)] bg-[var(--wall-ink-1)]"
                      : state === "past"
                        ? "opacity-40"
                        : "bg-[var(--wall-ink-1)]"
                }`}
              >
                <span
                  className={`${WALL_DISPLAY} whitespace-nowrap text-[3.6rem] leading-none tabular-nums`}
                >
                  {start.digits}
                  {start.meridiem ? (
                    <span className="ml-[0.2em] text-[0.45em] opacity-70">
                      {start.meridiem.replace(/\./g, "")}
                    </span>
                  ) : null}
                </span>
                <span className="flex min-w-0 items-baseline gap-[1.6rem]">
                  <span className={`${WALL_DISPLAY} min-w-0 truncate text-[3.4rem] leading-[1.15]`}>
                    {c.title}
                  </span>
                  {c.coach ? (
                    <span className="flex-none text-[2.2rem] font-semibold opacity-75">
                      {c.coach}
                    </span>
                  ) : null}
                </span>{" "}
                <span className="text-[1.7rem] font-bold uppercase tracking-[0.12em]">
                  {state === "now" ? (
                    <span className="rounded-[0.4rem] bg-black/25 px-[0.8rem] py-[0.3rem]">
                      On now
                    </span>
                  ) : state === "next" ? (
                    <span className="text-[var(--wall-accent)]">Next</span>
                  ) : null}
                </span>
              </li>
            );
          })}
          {firstLive === -1 ? (
            <li
              className={`${WALL_DISPLAY} px-[2rem] pt-[1rem] text-[3rem] text-[var(--wall-muted)]`}
            >
              That's all for today
            </li>
          ) : null}
        </ol>
      )}
    </WallPage>
  );
}
ClassesView.initialArgs = () => ({});
/** Its home tile's picture: a calendar. */
ClassesView.icon =
  '<rect x="6" y="9" width="36" height="33" rx="2" /><path d="M6 18h36M15 5v8M33 5v8M13 26h6M23 26h6M13 34h6M23 34h6M33 26h2" />';
