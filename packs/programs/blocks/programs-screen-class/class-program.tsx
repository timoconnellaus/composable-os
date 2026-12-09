// A class's program on a wall screen (stage 83 step 5): today's class types to pick from, then the
// chosen one's session a page at a time (the warm-up, then each block), large enough to coach from
// across the room. The arrows page through it and pick a class; staff page it from the admin too.
// Each move is the screen choosing new arguments (`select`); the host reads the session for exactly
// them (`x.programs.screenClass`), with only the notes written for everyone.
import { formatClock, todayIn } from "@composable-os/client";
import type { ScreenInfo, ScreenViewProps } from "@composable-os/pack-signage/client";
import { useEffect, useState } from "react";
import {
  useWallKeys,
  useWallNow,
  WALL_DISPLAY,
  WallEmpty,
  WallHeader,
  WallPage,
} from "../ui-wall/wall.tsx";

export interface ClassProgramArgs {
  date?: string;
  classTypeId?: string;
  page?: number;
}

interface Line {
  level: number | null;
  exercise: string;
  sets: string;
  note: string | null;
}
interface Page {
  label: string;
  rounds: number | null;
  text: string | null;
  items: { label: string; lines: Line[] }[];
  notes: string[];
}
export interface ClassProgramData {
  date: string;
  classTypes: { id: string; name: string }[];
  session: {
    classTypeId: string;
    classTypeName: string | null;
    name: string | null;
    focus: string | null;
    programTitle: string | null;
    notes: string[];
    pages: Page[];
  } | null;
  page: number;
}

const VIEW = "programs.class";
const COLUMNS = 3;
/** A page's items side by side, up to three. */
const COLUMNS_OF: Record<number, string> = { 2: "grid-cols-2", 3: "grid-cols-3" };

export function ClassProgramView({
  data,
  args,
  screen,
  select,
  onKey,
}: ScreenViewProps<ClassProgramData, ClassProgramArgs>) {
  const today = todayIn(screen.zone);
  const clock = formatClock(new Date(useWallNow(screen.now)), screen.zone);
  const [focus, setFocus] = useState(0);
  // A screen left on yesterday's class moves to today's list.
  useEffect(() => {
    if (args.date !== today) select(VIEW, { date: today, page: 0 });
  }, [args.date, today, select]);

  const session =
    args.classTypeId && data.session?.classTypeId === args.classTypeId ? data.session : null;
  const pages = session?.pages ?? [];
  const page = Math.min(Math.max(0, args.page ?? 0), Math.max(0, pages.length - 1));
  const types = data.classTypes;
  const at = Math.min(focus, Math.max(0, types.length - 1));

  useWallKeys(onKey, (key) => {
    if (args.classTypeId) {
      if ((key === "left" || key === "right") && pages.length) {
        const next = Math.min(Math.max(0, page + (key === "right" ? 1 : -1)), pages.length - 1);
        if (next !== page) select(VIEW, { ...args, page: next });
        return true;
      }
      if (key === "back") {
        select(VIEW, { date: args.date, page: 0 });
        return true;
      }
      return false;
    }
    const by = { left: -1, right: 1, up: -COLUMNS, down: COLUMNS }[key as "left"];
    if (by !== undefined && types.length) {
      setFocus(Math.min(Math.max(0, at + by), types.length - 1));
      return true;
    }
    if (key === "ok") {
      const type = types[at];
      if (type) select(VIEW, { date: args.date, classTypeId: type.id, page: 0 });
      return true;
    }
    return false;
  });

  if (!args.classTypeId) {
    return (
      <WallPage
        header={<WallHeader kicker="Class program" title="Choose a class" time={clock} />}
        hints={
          types.length
            ? [
                { keys: ["◀", "▶", "▲", "▼"], label: "Choose" },
                { keys: ["OK"], label: "Open" },
                { keys: ["Back"], label: "Menu" },
              ]
            : [{ keys: ["Back"], label: "Menu" }]
        }
      >
        {types.length ? (
          <ul className="grid flex-1 grid-cols-3 content-center gap-[2rem]" data-wall="class-types">
            {types.map((type, i) => (
              <li
                key={type.id}
                aria-current={i === at ? "true" : undefined}
                className={`flex min-h-[12rem] items-end rounded-[1.2rem] border-[0.3rem] p-[2rem] ${
                  i === at
                    ? "border-[var(--wall-text)] bg-[var(--wall-accent)] text-[var(--wall-on-accent)]"
                    : "border-transparent bg-[var(--wall-ink-1)]"
                }`}
              >
                <span className={`${WALL_DISPLAY} text-[4.5rem]`}>{type.name}</span>
              </li>
            ))}
          </ul>
        ) : (
          <WallEmpty title="No class has a program today" />
        )}
      </WallPage>
    );
  }

  const shown = pages[page];
  const title = session?.classTypeName ?? session?.name ?? "Class";
  return (
    <WallPage
      header={
        <WallHeader
          kicker={
            session
              ? [session.programTitle, session.focus].filter(Boolean).join(" · ") || "Today"
              : "Today"
          }
          title={title}
          time={clock}
        />
      }
      hints={[
        { keys: ["◀", "▶"], label: "Block" },
        { keys: ["Back"], label: "Classes" },
      ]}
    >
      {!session ? (
        <WallEmpty
          title={
            data.session === null && data.classTypes.length ? "No program for this class today" : ""
          }
        />
      ) : !shown ? (
        <WallEmpty title="This session has no blocks" />
      ) : (
        <ProgramPage page={shown} index={page} count={pages.length} />
      )}
    </WallPage>
  );
}
ClassProgramView.initialArgs = (screen: ScreenInfo): ClassProgramArgs => ({
  date: todayIn(screen.zone),
  page: 0,
});

/** One page: its label and where it is, then each item's exercises, large. */
function ProgramPage({ page, index, count }: { page: Page; index: number; count: number }) {
  return (
    <section
      className="flex min-h-0 flex-1 flex-col gap-[2rem]"
      data-wall="program-page"
      data-page={index}
    >
      <div className="flex items-baseline justify-between gap-[2rem] border-b border-[var(--wall-line)] pb-[1rem]">
        <h2 className={`${WALL_DISPLAY} text-[5.5rem] text-[var(--wall-accent)]`}>
          {page.label}
          {page.rounds ? (
            <span className="text-[var(--wall-muted)]"> · {page.rounds} rounds</span>
          ) : null}
        </h2>
        <p className="shrink-0 text-[2rem] text-[var(--wall-dim)] tabular-nums">
          {index + 1} of {count}
        </p>
      </div>
      {page.text ? <p className="text-[2.6rem] leading-snug">{page.text}</p> : null}
      <div
        className={`grid min-h-0 flex-1 content-start gap-x-[4rem] gap-y-[2rem] overflow-hidden ${COLUMNS_OF[Math.min(page.items.length, 3)] ?? "grid-cols-1"}`}
      >
        {page.items.map((item) => (
          <div
            key={`${item.label}:${item.lines.map((l) => l.exercise).join(",")}`}
            className="flex flex-col gap-[0.8rem]"
          >
            {item.label ? (
              <p className={`${WALL_DISPLAY} text-[3.2rem] text-[var(--wall-muted)]`}>
                {item.label}
              </p>
            ) : null}
            <ul className="flex flex-col gap-[0.6rem]">
              {item.lines.map((line) => (
                <li
                  key={`${line.level ?? ""}:${line.exercise}:${line.sets}`}
                  className="flex flex-wrap items-baseline gap-x-[1.2rem] text-[2.6rem] leading-tight"
                >
                  {line.level !== null ? (
                    <span className="shrink-0 rounded-[0.4rem] bg-[var(--wall-ink-2)] px-[0.6rem] text-[1.8rem] font-semibold text-[var(--wall-muted)]">
                      L{line.level}
                    </span>
                  ) : null}
                  <span className="font-semibold">{line.exercise}</span>
                  <span className="whitespace-nowrap text-[var(--wall-muted)]">{line.sets}</span>
                  {line.note ? (
                    <span className="basis-full text-[2rem] text-[var(--wall-dim)]">
                      {line.note}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {page.notes.length ? (
        <ul className="flex flex-col gap-[0.4rem] text-[2.2rem] text-[var(--wall-muted)]">
          {page.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
