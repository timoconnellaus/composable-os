// A class's program on a wall screen (stage 83 step 5): today's class types to pick from, then the
// chosen one's session a page at a time (the warm-up, then each block), to coach from across the
// room. Ported from the first gym's TV (its pages, every level, the remote's keys) with a page of
// its own: one lane per level across the page, its number in the level's colour, the block's
// movements as columns; each exercise's name large, its target as the coach wrote it under it, the
// tempo as a chip, "+" for what is done together and "or" for another choice. The type is as large
// as fits; a block too big for one page at a size read from the back of the room is split into
// parts, stepped through with the arrows before the next block (as the gym's TV split them).
//
// Each move between blocks is the screen choosing new arguments (`select`); the host reads the
// session for exactly them (`x.programs.screenClass`), with only the notes written for everyone.
// OK is the screen's: it opens the timer menu over the program (the strip under it).
import { formatClock, todayIn } from "@composable-os/client";
import type { ScreenInfo, ScreenViewProps } from "@composable-os/pack-signage/client";
import {
  type CSSProperties,
  Fragment,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useWallKeys, useWallNow, WALL_DISPLAY, wallClock } from "../ui-wall/wall.tsx";

export interface ClassProgramArgs {
  date?: string;
  classTypeId?: string;
  page?: number;
}

interface LaneExercise {
  name: string;
  rx: string;
  tempo: string;
  note: string;
}
interface LaneMovement {
  label: string;
  name: string;
  kind: "all" | "levels" | "setup";
  everyone: LaneExercise[];
  levels: {
    level: number;
    exercises: LaneExercise[];
    alternatives: LaneExercise[];
    notes: string[];
  }[];
  notes: string[];
}
interface Page {
  label: string;
  warmup: boolean;
  rounds: string | null;
  roundsNote: string | null;
  loading: {
    title: string;
    rounds: { round: number; count: string; unit: string }[];
    note: string;
  } | null;
  loadingText: string | null;
  text: string | null;
  drills: LaneExercise[];
  groups: {
    kind: "all" | "levels";
    movements: LaneMovement[];
    rows: { level?: number; gap?: number[] }[];
  }[];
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
/** Type sizes are written times --k: 1 is a lane's exercise name at 2.3rem (44 px on a 1080p TV). */
const MIN_K = 0.86;
const MAX_K = 1.6;
const MAX_K_WARMUP = 2;
const MAX_K_SINGLE = 2.2;
/** The last resort for one enormous movement: smaller rather than cut off. */
const FLOOR_K = 0.4;
/** The page's key hints show this long after a key, then fade. */
const HINTS_MS = 6_000;

const STAGE = "absolute inset-y-[2.8125rem] inset-x-[5rem] flex flex-col";
const k = (rem: number) => `calc(${rem}rem * var(--k))`;
/** The wall has five level colours; a sixth level starts them again (its number tells it apart). */
const LEVEL_COLOURS = 5;
const colourOf = (n: number) => `--wall-level-${((n - 1) % LEVEL_COLOURS) + 1}`;
const level = (n: number): CSSProperties => ({
  background: `var(${colourOf(n)})`,
  color: `var(${colourOf(n)}-ink)`,
});

/** The time, small, at the header's right. */
function Clock({ screen, size }: { screen: ScreenInfo; size: string }) {
  const { digits, meridiem } = wallClock(
    formatClock(new Date(useWallNow(screen.now)), screen.zone),
  );
  return (
    <span
      className={`${WALL_DISPLAY} inline-flex flex-none items-baseline whitespace-nowrap leading-none tabular-nums`}
      style={{ fontSize: size }}
    >
      {screen.offline ? (
        <span className="mr-[1rem] rounded-[0.4rem] border-[0.2rem] border-dashed border-white bg-[#3a3a3a] px-[0.7rem] py-[0.4rem] font-bold font-sans text-[1.7rem] tracking-[0.1em]">
          Offline
        </span>
      ) : null}
      {digits}
      {meridiem ? (
        <span className="ml-[0.15em] text-[0.5em] text-[var(--wall-muted)]">
          {meridiem.replace(/\./g, "")}
        </span>
      ) : null}
    </span>
  );
}

function Hints({ hints, className = "" }: { hints: [string, string][]; className?: string }) {
  return (
    <footer
      className={`flex flex-none items-center gap-[3rem] font-bold text-[1.9rem] text-[var(--wall-dim)] leading-none ${className}`}
      data-wall="hints"
    >
      {hints.map(([key, label]) => (
        <span key={label} className="inline-flex items-center gap-[0.8rem] whitespace-nowrap">
          <b className="rounded-[0.4rem] border-[0.15rem] border-white/45 px-[0.8rem] py-[0.5rem] text-[1.5rem] text-[var(--wall-text)] tracking-[0.08em]">
            {key}
          </b>
          {label}
        </span>
      ))}
    </footer>
  );
}

export function ClassProgramView({
  data,
  args,
  screen,
  select,
  onKey,
}: ScreenViewProps<ClassProgramData, ClassProgramArgs>) {
  const today = todayIn(screen.zone);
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
  // A long block's parts: which one shows, of how many (measured), and whether to open at the last.
  const [part, setPart] = useState({ page, at: 0, of: 1, fromEnd: false });
  const current = part.page === page ? part : { page, at: 0, of: 1, fromEnd: false };
  const [hintAt, setHintAt] = useState(() => Date.now());

  useWallKeys(onKey, (key) => {
    setHintAt(Date.now());
    if (args.classTypeId) {
      if (key === "left" || key === "right") {
        if (key === "right") {
          if (current.at < current.of - 1) setPart({ ...current, at: current.at + 1 });
          else if (page < pages.length - 1) {
            setPart({ page: page + 1, at: 0, of: 1, fromEnd: false });
            select(VIEW, { ...args, page: page + 1 });
          }
        } else if (current.at > 0) setPart({ ...current, at: current.at - 1 });
        else if (page > 0) {
          setPart({ page: page - 1, at: 0, of: 1, fromEnd: true });
          select(VIEW, { ...args, page: page - 1 });
        }
        return true;
      }
      if (key === "back") {
        select(VIEW, { date: args.date, page: 0 });
        return true;
      }
      // OK is the screen's: the timer menu over the program.
      return false;
    }
    if ((key === "up" || key === "down") && types.length) {
      setFocus(Math.min(Math.max(0, at + (key === "down" ? 1 : -1)), types.length - 1));
      return true;
    }
    if (key === "ok" && types.length) {
      const type = types[at];
      if (type) select(VIEW, { date: args.date, classTypeId: type.id, page: 0 });
      return true;
    }
    return false;
  });

  if (!args.classTypeId) {
    return (
      <div className={STAGE} data-wall="class-types">
        <header className="flex min-h-[7rem] flex-none items-center justify-between gap-[3rem]">
          <div className="flex items-baseline gap-[2.4rem]">
            <h1 className={`${WALL_DISPLAY} text-[5rem] leading-none`}>Program</h1>
            <span className="font-bold text-[2.2rem] text-[var(--wall-muted)]">Choose a class</span>
          </div>
          <Clock screen={screen} size="3.6rem" />
        </header>
        {types.length ? (
          <ol className="mt-[1rem] flex min-h-0 flex-1 flex-col justify-center gap-[0.7rem] overflow-hidden">
            {types.map((type, i) => (
              <li
                key={type.id}
                aria-current={i === at ? "true" : undefined}
                className={`flex h-[5.4rem] flex-none items-center rounded-[0.8rem] border-[0.35rem] px-[2.4rem] ${
                  i === at
                    ? "border-white bg-[var(--wall-accent)] text-[var(--wall-on-accent)]"
                    : "border-transparent bg-[var(--wall-ink-2)]"
                }`}
              >
                <span className={`${WALL_DISPLAY} whitespace-nowrap text-[3.5rem] leading-none`}>
                  {type.name}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p
            className={`${WALL_DISPLAY} m-auto text-center text-[6rem] text-[var(--wall-muted)] leading-[1.1]`}
          >
            No class has a program today
          </p>
        )}
        <Hints
          hints={
            types.length
              ? [
                  ["▲ ▼", "Choose"],
                  ["OK", "Open"],
                  ["BACK", "Home"],
                ]
              : [["BACK", "Home"]]
          }
          className="pt-[1.6rem]"
        />
      </div>
    );
  }

  const shown = pages[page];
  const hintsOn = Date.now() - hintAt < HINTS_MS;
  return (
    <div className={STAGE} data-wall="program-page" data-page={page} data-part={current.at}>
      <PageHeader
        page={shown ?? null}
        pages={pages}
        index={page}
        part={current}
        title={session?.classTypeName ?? session?.name ?? "Class"}
        sub={session?.name ?? null}
        screen={screen}
      />
      {!session ? (
        <p className={`${WALL_DISPLAY} m-auto text-center text-[6rem] text-[var(--wall-muted)]`}>
          {data.classTypes.length ? "No program for this class today" : ""}
        </p>
      ) : !shown ? (
        <p className={`${WALL_DISPLAY} m-auto text-center text-[6rem] text-[var(--wall-muted)]`}>
          This session has no blocks
        </p>
      ) : (
        <PageBody
          key={`${page}`}
          page={shown}
          part={current}
          onParts={(of) =>
            setPart((p) => {
              const base = p.page === page ? p : current;
              if (base.of === of) return base;
              return {
                page,
                of,
                at: base.fromEnd ? of - 1 : Math.min(base.at, of - 1),
                fromEnd: false,
              };
            })
          }
          sessionNotes={page === 0 ? (session?.notes ?? []) : []}
        />
      )}
      <div
        className={`absolute right-0 -bottom-[2.5rem] z-[3] transition-opacity ${hintsOn ? "opacity-100 duration-100" : "opacity-0 duration-700"}`}
      >
        <Hints
          hints={[
            ["◀ ▶", "Block"],
            ["OK", "Timer"],
            ["BACK", "Classes"],
          ]}
          className="gap-[1.6rem] text-[1.35rem] [&_b]:px-[0.5rem] [&_b]:py-[0.25rem] [&_b]:text-[1.1rem]"
        />
      </div>
    </div>
  );
}
ClassProgramView.initialArgs = (screen: ScreenInfo): ClassProgramArgs => ({
  date: todayIn(screen.zone),
  page: 0,
});
/** Its home tile's picture: a barbell. */
ClassProgramView.icon = '<path d="M4 24h40M9 16v16M14 12v24M34 12v24M39 16v16" />';
/** A timer started over it runs as the strip under it, and OK opens the timer's menu. */
ClassProgramView.timerStrip = true as const;

/** The page's header: the block and its rounds on the left; the blocks, the class and the time on the right. */
function PageHeader({
  page,
  pages,
  index,
  part,
  title,
  sub,
  screen,
}: {
  page: Page | null;
  pages: Page[];
  index: number;
  part: { at: number; of: number };
  title: string;
  sub: string | null;
  screen: ScreenInfo;
}) {
  return (
    <header className="flex min-h-[5.4rem] flex-none items-center gap-[1.6rem]">
      {page ? (
        <div
          className={`${WALL_DISPLAY} grid h-[5.4rem] min-w-[5.4rem] flex-none place-items-center rounded-[0.6rem] bg-white px-[1.2rem] text-[4.2rem] text-black leading-none`}
          data-wall="block"
        >
          {page.label}
        </div>
      ) : null}
      {part.of > 1 ? (
        <span className="flex-none whitespace-nowrap rounded-[0.5rem] bg-[var(--wall-accent)] px-[1.1rem] py-[0.5rem] font-bold text-[1.6rem] text-[var(--wall-on-accent)] uppercase tracking-[0.1em]">
          Part {part.at + 1} of {part.of}
        </span>
      ) : null}
      {page?.rounds || page?.roundsNote ? (
        <div className="flex min-w-0 flex-col justify-center">
          {page.rounds ? (
            <div className={`${WALL_DISPLAY} text-[3.4rem] leading-none`}>{page.rounds}</div>
          ) : null}
          {page.roundsNote ? (
            <div className="mt-[0.4rem] font-medium text-[1.8rem] text-[#d0d0d6] leading-tight">
              {page.roundsNote}
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="ml-auto flex min-w-0 flex-col items-end gap-[0.6rem]">
        {pages.length > 1 ? (
          <div className="flex items-center gap-[0.5rem]" data-wall="blocks">
            {pages.map((p, i) => (
              <span
                key={p.label}
                className={`${WALL_DISPLAY} rounded-[0.4rem] px-[0.8rem] pt-[0.45rem] pb-[0.35rem] text-[1.6rem] leading-none ${
                  i === index
                    ? "bg-white text-black"
                    : "text-[#b4b4bc] shadow-[inset_0_0_0_0.12rem_#5a5a62]"
                }`}
              >
                {p.warmup ? "W" : p.label}
              </span>
            ))}
          </div>
        ) : null}
        <div className="flex items-baseline gap-[0.6em] whitespace-nowrap font-bold text-[1.35rem] text-[#9a9aa2] uppercase tracking-[0.14em]">
          <span>{title}</span>
          {sub && sub !== title ? <span>· {sub}</span> : null}
        </div>
      </div>
      <Clock screen={screen} size="2.9rem" />
    </header>
  );
}

/** A movement of a block, with the kind of lanes it is drawn in. */
type Unit = LaneMovement;

/** A block's movements split into `parts` runs as even as can be, never splitting a movement. */
function splitUnits(units: Unit[], parts: number): Unit[][] {
  const out: Unit[][] = [];
  const size = Math.ceil(units.length / parts);
  for (let i = 0; i < units.length; i += size) out.push(units.slice(i, i + size));
  return out;
}

/** Runs of the same kind, drawn together: levelled movements share their lanes. */
function regroup(units: Unit[]): Page["groups"] {
  const groups: Page["groups"] = [];
  for (const m of units) {
    const kind = m.kind === "levels" ? "levels" : "all";
    const last = groups.at(-1);
    if (last && last.kind === kind) last.movements.push(m);
    else groups.push({ kind, movements: [m], rows: [] });
  }
  for (const g of groups) {
    if (g.kind !== "levels") continue;
    const present = new Set(g.movements.flatMap((m) => m.levels.map((l) => l.level)));
    const max = Math.max(0, ...present);
    for (let n = 1; n <= max; n++) {
      const last = g.rows.at(-1);
      if (present.has(n)) g.rows.push({ level: n });
      else if (last?.gap) last.gap.push(n);
      else g.rows.push({ gap: [n] });
    }
  }
  return groups;
}

/** The page's body, its type as large as fits; a block too big at MIN_K is split into parts. */
function PageBody({
  page,
  part,
  onParts,
  sessionNotes,
}: {
  page: Page;
  part: { at: number; of: number };
  onParts: (of: number) => void;
  sessionNotes: string[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const units = page.groups.flatMap((g) => g.movements);
  const parts = Math.max(1, Math.min(part.of, units.length || 1));
  const chunk = parts > 1 ? (splitUnits(units, parts)[Math.min(part.at, parts - 1)] ?? []) : units;
  const groups = parts > 1 ? regroup(chunk) : page.groups;
  const single = chunk.length === 1;
  const max = page.warmup ? MAX_K_WARMUP : single ? MAX_K_SINGLE : MAX_K;
  const [scale, setScale] = useState(1);

  // biome-ignore lint/correctness/useExhaustiveDependencies: part.at: another part's movements are measured afresh
  useLayoutEffect(() => {
    const b = box.current;
    const c = content.current;
    if (!b || !c) return;
    const fits = (value: number) => {
      c.style.setProperty("--k", String(value));
      return c.scrollHeight <= b.clientHeight + 1 && c.scrollWidth <= b.clientWidth + 1;
    };
    // The size chosen, written back: fits() leaves the last size it tried.
    const settle = (value: number) => {
      c.style.setProperty("--k", String(value));
      setScale(value);
    };
    const fit = () => {
      // Not laid out yet (no room measured): nothing to decide.
      if (b.clientHeight < 40 || b.clientWidth < 40) return;
      if (fits(max)) return settle(max);
      if (!fits(MIN_K)) {
        // Too much for one page at a size read from across the room: another part, if it can split.
        if (parts < units.length) return onParts(parts + 1);
        let lo = FLOOR_K;
        let hi = MIN_K;
        for (let i = 0; i < 10; i++) {
          const mid = (lo + hi) / 2;
          if (fits(mid)) lo = mid;
          else hi = mid;
        }
        return settle(Math.floor(lo * 100) / 100);
      }
      let lo = MIN_K;
      let hi = max;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) lo = mid;
        else hi = mid;
      }
      settle(Math.floor(lo * 100) / 100);
    };
    fit();
    const observer = new ResizeObserver(() => fit());
    observer.observe(b);
    // A font that arrives later changes every measurement.
    let live = true;
    document.fonts?.ready.then(() => live && fit());
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [max, parts, units.length, onParts, part.at]);

  return (
    <div
      ref={box}
      className="relative mt-[1.4rem] min-h-0 flex-1 overflow-hidden"
      data-wall="page-body"
    >
      <div
        ref={content}
        className="flex min-h-full flex-col gap-[1.2rem]"
        style={{ "--k": scale } as CSSProperties}
      >
        {page.loading ? <LoadingPanel loading={page.loading} /> : null}
        {page.loadingText ? (
          <p
            className="rounded-[0.6rem] bg-[var(--wall-ink-2)] px-[1.6rem] py-[1rem] font-semibold leading-snug"
            style={{ fontSize: k(1.9) }}
          >
            {page.loadingText.replace(/\n+/g, " · ")}
          </p>
        ) : null}
        {sessionNotes.map((n) => (
          <p
            key={n}
            className="font-medium text-[#e6e6ea] leading-snug"
            style={{ fontSize: k(1.9) }}
          >
            {n}
          </p>
        ))}
        {page.warmup ? <WarmUp page={page} /> : null}
        {groups.map((g, i) =>
          g.kind === "levels" ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: groups are a page's in order
            <LevelLanes key={i} movements={g.movements} rows={g.rows} />
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: groups are a page's in order
            <Fragment key={i}>
              {g.movements.map((m) => (
                <AllLane key={m.label} movement={m} />
              ))}
            </Fragment>
          ),
        )}
        {page.notes.map((n) => (
          <p
            key={n}
            className="font-medium text-[#d0d0d6] leading-snug"
            style={{ fontSize: k(1.7) }}
          >
            {n}
          </p>
        ))}
      </div>
    </div>
  );
}

/** A target as the coach wrote it, with the tempo kept beside it. */
function Target({ rx, tempo }: { rx: string; tempo: string }) {
  return (
    <>
      {rx ? (
        <span className="font-normal text-[#c9c9d0]" style={{ fontSize: "0.86em" }}>
          {rx}
        </span>
      ) : null}
      {tempo ? (
        <span
          className="whitespace-nowrap rounded-[0.3em] px-[0.35em] pt-[0.08em] pb-[0.02em] font-bold text-[var(--wall-text)] tabular-nums tracking-[0.06em] shadow-[inset_0_0_0_0.1em_rgba(255,255,255,.55)]"
          style={{ fontSize: "0.8em" }}
        >
          {tempo}
        </span>
      ) : null}
    </>
  );
}

/** One exercise on a line: its name, then its target and tempo (wrapping only when they must); one done together with the last starts with "+". */
function Exercise({ e, then, size = 2.3 }: { e: LaneExercise; then: boolean; size?: number }) {
  return (
    <div className="leading-[1.12]" style={{ fontSize: k(size) }}>
      <span className="inline-flex flex-wrap items-baseline gap-x-[0.45em] gap-y-[0.1em]">
        <span className="font-bold">
          {then ? <span className="mr-[0.3em] text-[var(--wall-muted)]">+</span> : null}
          {e.name}
        </span>
        <Target rx={e.rx} tempo={e.tempo} />
      </span>
      {e.note ? (
        <span
          className="mt-[0.15em] block font-medium text-[#c9c9d0] leading-snug"
          style={{ fontSize: "0.7em" }}
        >
          {e.note}
        </span>
      ) : null}
    </div>
  );
}

function Cell({ lv }: { lv: LaneMovement["levels"][number] | undefined }) {
  if (!lv) {
    return (
      <div
        className="flex items-center px-[1.2rem] text-[var(--wall-dim)]"
        style={{ fontSize: k(2.3) }}
      >
        –
      </div>
    );
  }
  return (
    <div className="flex flex-col justify-center gap-[0.3rem] px-[1.2rem] py-[0.6rem]">
      {lv.exercises.map((e, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a level may list one exercise twice; the list is the coach's, in order
        <Exercise key={`${e.name}${i}`} e={e} then={i > 0} />
      ))}
      {lv.alternatives.map((e) => (
        <span
          key={e.name}
          className="font-semibold text-[var(--wall-muted)] leading-snug"
          style={{ fontSize: k(1.7) }}
        >
          or {e.name}
          {e.rx ? ` · ${e.rx}` : ""}
        </span>
      ))}
      {lv.notes.map((n) => (
        <span
          key={n}
          className="font-medium text-[#c9c9d0] leading-snug"
          style={{ fontSize: k(1.6) }}
        >
          {n}
        </span>
      ))}
    </div>
  );
}

/** A movement's label and name, over its column (or at the head of its ALL lane). */
function MovementHead({ m, children }: { m: LaneMovement; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-[0.4rem]">
      <div className="flex items-baseline gap-[0.6em]">
        <span
          className={`${WALL_DISPLAY} flex-none rounded-[0.3em] bg-[var(--wall-ink-2)] px-[0.35em] pt-[0.15em] pb-[0.05em] text-[var(--wall-muted)] leading-none`}
          style={{ fontSize: k(1.7) }}
        >
          {m.label}
        </span>
        {m.name ? (
          <span className={`${WALL_DISPLAY} leading-none`} style={{ fontSize: k(2.6) }}>
            {m.name}
          </span>
        ) : null}
      </div>
      {children}
      {m.notes.map((n) => (
        <span
          key={n}
          className="font-medium text-[#c9c9d0] leading-snug"
          style={{ fontSize: k(1.6) }}
        >
          {n}
        </span>
      ))}
    </div>
  );
}

/** Levelled movements side by side: their heads, then a lane per level (a run of missing ones as one thin row). */
function LevelLanes({
  movements,
  rows,
}: {
  movements: LaneMovement[];
  rows: Page["groups"][number]["rows"];
}) {
  const columns = {
    gridTemplateColumns: `calc(5.4rem * min(var(--k), 1.25)) repeat(${movements.length}, minmax(0, 1fr))`,
  };
  return (
    <section className="flex flex-1 flex-col gap-[0.45rem]" data-wall="lanes">
      <div className="grid items-end pb-[0.2rem]" style={columns}>
        <span />
        {movements.map((m) => (
          <div key={m.label} className="px-[1.2rem]">
            <MovementHead m={m}>
              {m.everyone.length ? (
                <div className="flex flex-col gap-[0.3em]">
                  {m.everyone.map((e, i) => (
                    <Exercise key={e.name} e={e} then={i > 0} />
                  ))}
                </div>
              ) : null}
            </MovementHead>
          </div>
        ))}
      </div>
      {rows.map((row) =>
        row.gap ? (
          <div
            key={`gap${row.gap.join("")}`}
            className="grid h-[2.4rem] items-center gap-x-[0.5rem] rounded-[0.5rem] bg-[var(--wall-ink-1)]"
            style={columns}
          >
            <span className="flex justify-center gap-[0.6rem] font-bold text-[1.6rem]">
              {row.gap.map((n) => (
                <b key={n} style={{ color: `var(${colourOf(n)})` }}>
                  {n}
                </b>
              ))}
            </span>
          </div>
        ) : (
          <div
            key={row.level}
            className="grid flex-1 items-stretch overflow-hidden rounded-[0.6rem] divide-x divide-white/10"
            style={{
              ...columns,
              background: `color-mix(in srgb, var(${colourOf(row.level ?? 1)}) 13%, #141418)`,
            }}
            data-level={row.level}
          >
            <span
              className={`${WALL_DISPLAY} grid place-items-center leading-none`}
              style={{ ...level(row.level ?? 1), fontSize: "calc(3.6rem * min(var(--k), 1.25))" }}
            >
              {row.level}
            </span>
            {movements.map((m) => (
              <Cell key={m.label} lv={m.levels.find((l) => l.level === row.level)} />
            ))}
          </div>
        ),
      )}
    </section>
  );
}

/** A movement for everyone: an ALL lane; a set-up choice per level beside it, each by its level's colour. */
function AllLane({ movement }: { movement: LaneMovement }) {
  const setup = movement.kind === "setup" ? movement.levels : [];
  return (
    <section
      className="grid flex-1 items-stretch overflow-hidden rounded-[0.6rem] bg-[var(--wall-ink-2)]"
      style={{ gridTemplateColumns: "calc(5.4rem * min(var(--k), 1.25)) minmax(0, 1fr)" }}
      data-wall="all-lane"
    >
      <span
        className={`${WALL_DISPLAY} grid place-items-center bg-white text-black leading-none`}
        style={{ fontSize: "calc(2rem * min(var(--k), 1.25))" }}
      >
        All
      </span>
      <div className="flex items-center gap-x-[1.2rem] px-[1.2rem] py-[0.6rem]">
        <span
          className={`${WALL_DISPLAY} flex-none text-[var(--wall-accent)] leading-none`}
          style={{ fontSize: k(3) }}
        >
          {movement.label}
        </span>
        <div className="flex min-w-0 flex-col gap-[0.3rem]">
          {movement.name ? (
            <span className={`${WALL_DISPLAY} leading-none`} style={{ fontSize: k(2) }}>
              {movement.name}
            </span>
          ) : null}
          {movement.everyone.map((e, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a level may list one exercise twice; the list is the coach's, in order
            <Exercise key={`${e.name}${i}`} e={e} then={i > 0} size={2.6} />
          ))}
          {movement.notes.map((n) => (
            <span
              key={n}
              className="font-medium text-[#c9c9d0] leading-snug"
              style={{ fontSize: k(1.6) }}
            >
              {n}
            </span>
          ))}
        </div>
        {setup.length ? (
          <div className="ml-auto flex w-[42%] flex-none flex-col gap-[0.4rem] self-stretch py-[0.2rem]">
            {setup.map((l) => (
              <div
                key={l.level}
                className="grid flex-1 grid-cols-[auto_minmax(0,1fr)] items-center overflow-hidden rounded-[0.5rem]"
                style={{
                  background: `color-mix(in srgb, var(${colourOf(l.level)}) 13%, #141418)`,
                }}
                data-level={l.level}
              >
                <span
                  className={`${WALL_DISPLAY} grid h-full place-items-center px-[0.5em] leading-none`}
                  style={{ ...level(l.level), fontSize: k(2.2) }}
                >
                  {l.level}
                </span>
                <span
                  className="px-[0.8rem] py-[0.3rem] font-bold leading-[1.15]"
                  style={{ fontSize: k(2.2) }}
                >
                  {[
                    l.exercises.map((e) => e.name).join(" then "),
                    ...l.alternatives.map((e) => e.name),
                  ].join(" or ")}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** The warm-up: the coach's words, large, then its drills as numbered lanes. */
function WarmUp({ page }: { page: Page }) {
  return (
    <section className="flex flex-col gap-[1rem]" data-wall="warmup">
      {page.text ? (
        <p
          className="max-w-[40em] font-semibold leading-[1.25] [text-wrap:pretty]"
          style={{ fontSize: k(2.8) }}
        >
          {page.text}
        </p>
      ) : null}
      {page.drills.map((d, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: a warm-up may list one drill twice; the list is the coach's, in order
          key={`${d.name}${i}`}
          className="grid items-center gap-x-[1.4rem] overflow-hidden rounded-[0.6rem] bg-[var(--wall-ink-2)]"
          style={{ gridTemplateColumns: "calc(5.6rem * min(var(--k), 1.25)) minmax(0, 1fr) auto" }}
        >
          <span
            className={`${WALL_DISPLAY} grid h-full place-items-center bg-[#3a3a40] leading-none`}
            style={{ fontSize: k(2.4) }}
          >
            {i + 1}
          </span>
          <span className="py-[0.8rem] font-bold" style={{ fontSize: k(2.4) }}>
            {d.name}
            {d.note ? (
              <span className="block font-medium text-[#c9c9d0]" style={{ fontSize: k(1.6) }}>
                {d.note}
              </span>
            ) : null}
          </span>
          <span className="pr-[1.4rem]">
            <Target rx={d.rx} tempo={d.tempo} />
          </span>
        </div>
      ))}
    </section>
  );
}

/** Loading across rounds: one box per round, in a row. */
function LoadingPanel({ loading }: { loading: NonNullable<Page["loading"]> }) {
  return (
    <section
      className="flex items-stretch gap-[0.8rem] rounded-[0.6rem] bg-[var(--wall-ink-2)] p-[0.8rem]"
      data-wall="loading"
    >
      <span
        className={`${WALL_DISPLAY} flex max-w-[6em] flex-none items-center px-[0.6rem] text-[var(--wall-accent)] leading-[1.05]`}
        style={{ fontSize: k(2) }}
      >
        {loading.title}
      </span>
      {loading.rounds.map((r) => (
        <span
          key={r.round}
          className="flex min-w-[6.6rem] flex-none flex-col items-center justify-center rounded-[0.5rem] bg-[var(--wall-ink-1)] px-[1rem] py-[0.5rem]"
        >
          <span
            className="font-bold text-[var(--wall-muted)] uppercase tracking-[0.12em]"
            style={{ fontSize: k(1.1) }}
          >
            Round {r.round}
          </span>
          <span className={`${WALL_DISPLAY} leading-none`} style={{ fontSize: k(3.2) }}>
            {r.count}
          </span>
          {r.unit ? (
            <span className="font-semibold text-[var(--wall-muted)]" style={{ fontSize: k(1.3) }}>
              {r.unit}
            </span>
          ) : null}
        </span>
      ))}
      {loading.note ? (
        <span
          className="flex min-w-0 flex-1 items-center px-[0.8rem] font-medium text-[#d0d0d6] leading-snug"
          style={{ fontSize: k(1.8) }}
        >
          {loading.note}
        </span>
      ) : null}
    </section>
  );
}
