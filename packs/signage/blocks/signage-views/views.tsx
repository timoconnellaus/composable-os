// Signage's views on a wall screen (stage 83 step 5): home (the menu), a message, a timer, the
// slides and the quiet page. Each is drawn by the screen's page (signage-tv) with its read's answer
// and the arguments the screen shows, and answers the remote's keys through `onKey`. A timer is
// its arguments (when it started and paused): the screen counts it, and each start, pause or stop
// is a new choice of arguments (`select`), so a reload or a second screen shows the same clock.
import { formatClock, todayIn } from "@composable-os/client";
import {
  computeTimer,
  configOf,
  durationStep,
  formatDuration,
  formatShort,
  MODE_NAMES,
  menuOrder,
  type RemoteKey,
  type RotatingSlide,
  type ScreenInfo,
  type ScreenViewProps,
  setTimer,
  slideAt,
  slideDocument,
  slidesOn,
  TIMER_DEFAULTS,
  TIMER_LIMITS,
  TIMER_PRESETS,
  type TimerArgs,
  type TimerConfig,
  type TimerMode,
  timerStop,
  timerTitle,
  timerToggle,
} from "@composable-os/pack-signage/client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  useWallKeys,
  useWallNow,
  WALL_DISPLAY,
  WallClock,
  WallEmpty,
  WallHeader,
  WallPage,
} from "../ui-wall/wall.tsx";

const nowIso = (screen: ScreenInfo) => new Date(screen.now()).toISOString();

// --- Home ----------------------------------------------------------------------------------------

/** How many tiles a row of the menu holds. */
const MENU_ROW = 3;

/** The screen's menu: a tile for each view it may open, the arrows to move, OK to open. */
export function HomeView({ screen, open, onKey }: ScreenViewProps<Record<string, never>>) {
  const clock = formatClock(new Date(useWallNow(screen.now)), screen.zone);
  const tiles = menuOrder(screen.menu);
  const [at, setAt] = useState(0);
  const focus = Math.min(at, Math.max(0, tiles.length - 1));
  useWallKeys(onKey, (key) => {
    const move: Partial<Record<RemoteKey, number>> = {
      left: -1,
      right: 1,
      up: -MENU_ROW,
      down: MENU_ROW,
    };
    const by = move[key];
    if (by !== undefined) {
      setAt(Math.min(Math.max(0, focus + by), tiles.length - 1));
      return true;
    }
    if (key === "ok") {
      const tile = tiles[focus];
      if (tile) open(tile.key);
      return true;
    }
    // Back on the menu stays on the menu.
    return key === "back";
  });
  return (
    <WallPage
      header={<WallHeader kicker={screen.name} title={screen.business ?? "Welcome"} time={clock} />}
      hints={[
        { keys: ["◀", "▶", "▲", "▼"], label: "Choose" },
        { keys: ["OK"], label: "Open" },
      ]}
    >
      {tiles.length ? (
        <ul className="grid flex-1 grid-cols-3 content-center gap-[2rem]" data-wall="menu">
          {tiles.map((tile, i) => (
            <li
              key={tile.key}
              aria-current={i === focus ? "true" : undefined}
              className={`flex min-h-[14rem] flex-col justify-end gap-[0.8rem] rounded-[1.2rem] border-[0.3rem] p-[2rem] ${
                i === focus
                  ? "border-[var(--wall-text)] bg-[var(--wall-accent)] text-[var(--wall-on-accent)]"
                  : "border-transparent bg-[var(--wall-ink-1)]"
              }`}
            >
              <span className={`${WALL_DISPLAY} text-[4rem]`}>{tile.label}</span>
              {tile.description ? (
                <span
                  className={`text-[1.5rem] leading-snug ${i === focus ? "" : "text-[var(--wall-muted)]"}`}
                >
                  {tile.description}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <WallEmpty title="Nothing to show yet" />
      )}
    </WallPage>
  );
}
HomeView.initialArgs = () => ({});

// --- Message -------------------------------------------------------------------------------------

export interface MessageData {
  headline: string;
  sub: string | null;
}

/** A message, as large as it fits: a headline and a line under it. */
export function MessageView({ data, screen }: ScreenViewProps<MessageData>) {
  const clock = formatClock(new Date(useWallNow(screen.now)), screen.zone);
  const long = data.headline.length > 28;
  return (
    <div className="flex h-full w-full flex-col p-[5%]" data-wall="message">
      <div className="flex justify-end">
        <WallClock time={clock} className="text-[var(--wall-muted)]" />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-[3rem] text-center">
        <p className={`${WALL_DISPLAY} ${long ? "text-[9rem]" : "text-[14rem]"} text-balance`}>
          {data.headline}
        </p>
        {data.sub ? (
          <p className="max-w-[80%] text-balance text-[3.5rem] text-[var(--wall-muted)]">
            {data.sub}
          </p>
        ) : null}
      </div>
    </div>
  );
}
/** From the menu: the last message this screen showed (none before staff have put one up). */
MessageView.initialArgs = (_screen: ScreenInfo, last: Record<string, unknown> | null) => last;

// --- Timer ---------------------------------------------------------------------------------------

type Row = "mode" | "preset" | keyof typeof TIMER_LIMITS;

const ROWS: Record<TimerMode, Row[]> = {
  countdown: ["mode", "preset", "countdownSeconds", "leadInSeconds"],
  stopwatch: ["mode", "preset", "capSeconds", "leadInSeconds"],
  intervals: ["mode", "preset", "workSeconds", "restSeconds", "rounds", "leadInSeconds"],
};

const ROW_NAMES: Record<Row, string> = {
  mode: "Timer",
  preset: "Preset",
  countdownSeconds: "Length",
  capSeconds: "Cap",
  workSeconds: "Work",
  restSeconds: "Rest",
  rounds: "Rounds",
  leadInSeconds: "Count-in",
};

const MODES: TimerMode[] = ["intervals", "countdown", "stopwatch"];

function rowValue(row: Row, c: TimerConfig): string {
  switch (row) {
    case "mode":
      return MODE_NAMES[c.mode];
    case "preset":
      return TIMER_PRESETS[c.mode].find((p) => matches(p.config, c))?.name ?? "Your own";
    case "rounds":
      return String(c.rounds);
    case "leadInSeconds":
      return c.leadInSeconds ? `${c.leadInSeconds}s` : "None";
    case "capSeconds":
      return c.capSeconds ? formatShort(c.capSeconds) : "None";
    default:
      return formatShort(c[row]);
  }
}

const matches = (preset: Partial<TimerConfig>, c: TimerConfig) =>
  (Object.keys(preset) as (keyof TimerConfig)[]).every((k) => preset[k] === c[k]);

/** A setting moved one step by the remote's left or right. */
function stepRow(row: Row, c: TimerConfig, dir: 1 | -1): TimerConfig {
  if (row === "mode") {
    const at = MODES.indexOf(c.mode);
    return { ...c, mode: MODES[(at + dir + MODES.length) % MODES.length] as TimerMode };
  }
  if (row === "preset") {
    const presets = TIMER_PRESETS[c.mode];
    const at = presets.findIndex((p) => matches(p.config, c));
    const next = presets[at === -1 ? 0 : (at + dir + presets.length) % presets.length];
    return next ? { ...c, ...next.config } : c;
  }
  const { min, max } = TIMER_LIMITS[row];
  const by = row === "rounds" || row === "leadInSeconds" ? 1 : durationStep(c[row], dir);
  return { ...c, [row]: Math.min(max, Math.max(min, c[row] + dir * by)) };
}

/**
 * A timer: set (the arrows choose its kind and lengths, OK starts it), then running (OK pauses and
 * carries on, Back asks before stopping it, Down sets it again once paused or done).
 */
export function TimerView({ args, screen, select, onKey }: ScreenViewProps<TimerArgs, TimerArgs>) {
  const now = useWallNow(screen.now, 200);
  const t = computeTimer(args, now);
  const clock = formatClock(new Date(now), screen.zone);
  const c = configOf(args);
  const rows = ROWS[c.mode];
  const [rowAt, setRowAt] = useState(0);
  const [asking, setAsking] = useState(false);
  const row = rows[Math.min(rowAt, rows.length - 1)] as Row;
  const put = (next: TimerArgs) => select("signage.timer", next as Record<string, unknown>);
  const set = t.status === "ready";
  useWallKeys(onKey, (key) => {
    if (asking) {
      if (key === "ok") put(timerStop(args));
      setAsking(false);
      return true;
    }
    if (set) {
      if (key === "up" || key === "down") {
        setRowAt(Math.min(Math.max(0, rowAt + (key === "down" ? 1 : -1)), rows.length - 1));
        return true;
      }
      if (key === "left" || key === "right") {
        put(setTimer(stepRow(row, c, key === "right" ? 1 : -1)));
        return true;
      }
      if (key === "ok" || key === "play") {
        put(timerToggle(args, nowIso(screen)));
        return true;
      }
      return false;
    }
    if (key === "ok" || key === "play") {
      put(timerToggle(args, nowIso(screen)));
      return true;
    }
    if (key === "down" && (t.status === "paused" || t.status === "finished")) {
      put(timerStop(args));
      return true;
    }
    if (key === "back") {
      if (t.status === "finished") put(timerStop(args));
      else setAsking(true);
      return true;
    }
    return false;
  });

  if (set) {
    return (
      <WallPage
        header={<WallHeader kicker="Timer" title={timerTitle(c)} time={clock} />}
        hints={[
          { keys: ["▲", "▼"], label: "Setting" },
          { keys: ["◀", "▶"], label: "Change" },
          { keys: ["OK"], label: "Start" },
          { keys: ["Back"], label: "Menu" },
        ]}
      >
        <div className="grid flex-1 grid-cols-[1fr_auto] items-center gap-[4rem]">
          <ul className="flex flex-col gap-[1rem]" data-wall="timer-setup">
            {rows.map((r, i) => (
              <li
                key={r}
                aria-current={r === row ? "true" : undefined}
                className={`flex items-center justify-between rounded-[1rem] px-[2rem] py-[1rem] text-[2.6rem] ${
                  r === row
                    ? "bg-[var(--wall-accent)] text-[var(--wall-on-accent)]"
                    : i % 2
                      ? "bg-[var(--wall-ink-1)]"
                      : "bg-[var(--wall-ink-2)]"
                }`}
              >
                <span>{ROW_NAMES[r]}</span>
                <span className="flex items-center gap-[1.2rem] font-semibold">
                  {r === row ? <span aria-hidden="true">◀</span> : null}
                  {rowValue(r, c)}
                  {r === row ? <span aria-hidden="true">▶</span> : null}
                </span>
              </li>
            ))}
          </ul>
          <p className={`${WALL_DISPLAY} text-[16rem] tabular-nums`}>
            {formatDuration(t.displaySeconds)}
          </p>
        </div>
      </WallPage>
    );
  }

  const rest = t.phase === "rest";
  const work = t.phase === "work" || (t.phase === "count" && t.status !== "paused");
  const tone =
    t.status === "finished"
      ? "bg-[var(--wall-accent)] text-[var(--wall-on-accent)]"
      : rest
        ? "bg-[repeating-linear-gradient(135deg,var(--wall-ink-1)_0_2rem,var(--wall-bg)_2rem_4rem)]"
        : work && t.phase === "work"
          ? "bg-[var(--wall-accent)] text-[var(--wall-on-accent)]"
          : "";
  const phaseName =
    t.status === "finished"
      ? "Done"
      : t.phase === "leadin"
        ? "Get ready"
        : t.phase === "work"
          ? "Work"
          : t.phase === "rest"
            ? "Rest"
            : MODE_NAMES[c.mode];
  return (
    <div
      className={`relative flex h-full w-full flex-col p-[5%] ${tone}`}
      data-wall="timer"
      data-phase={t.phase}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[2rem] font-semibold uppercase tracking-[0.12em] opacity-80">
            {timerTitle(c)}
          </p>
          <p className={`${WALL_DISPLAY} text-[6rem]`}>{phaseName}</p>
        </div>
        {t.rounds ? (
          <p className={`${WALL_DISPLAY} text-[6rem] tabular-nums`}>
            {t.round}
            <span className="opacity-60"> / {t.rounds}</span>
          </p>
        ) : (
          <WallClock time={clock} />
        )}
      </div>
      <div className="flex flex-1 items-center justify-center">
        <p
          className={`${WALL_DISPLAY} tabular-nums ${t.phase === "leadin" ? "text-[30rem]" : "text-[24rem]"} ${
            t.status === "paused" ? "opacity-50" : ""
          }`}
        >
          {t.phase === "leadin" ? t.displaySeconds : formatDuration(t.displaySeconds)}
        </p>
      </div>
      <div className="h-[1.2rem] w-full overflow-hidden rounded-full bg-black/30">
        <div
          className="h-full bg-current"
          style={{ width: `${Math.round(t.progress * 1000) / 10}%` }}
        />
      </div>
      <div className="mt-[2rem] flex items-center justify-between text-[2.2rem]">
        <span>
          {t.status === "paused"
            ? "Paused"
            : t.next && t.next.phase !== "done" && t.status !== "finished"
              ? `Next: ${t.next.phase === "rest" ? "Rest" : "Work"} ${formatShort(t.next.seconds)}`
              : ""}
        </span>
        <span className="opacity-80">
          {t.status === "finished"
            ? "OK Again · ▼ Set"
            : t.status === "paused"
              ? "OK Carry on · ▼ Set · Back Stop"
              : "OK Pause · Back Stop"}
        </span>
      </div>
      {asking ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-[3rem] bg-black/85 text-[var(--wall-text)]">
          <p className={`${WALL_DISPLAY} text-[8rem]`}>Stop the timer?</p>
          <p className="text-[2.6rem]">
            <kbd className="font-semibold">OK</kbd> Stop · <kbd className="font-semibold">Back</kbd>{" "}
            Keep going
          </p>
        </div>
      ) : null}
    </div>
  );
}
/** From the menu: the timer as this screen last set it, or 40 / 20 × 8. */
TimerView.initialArgs = (_screen: ScreenInfo, last: Record<string, unknown> | null) =>
  timerStop(last ? (last as Partial<TimerArgs>) : setTimer(TIMER_DEFAULTS)) as Record<
    string,
    unknown
  >;

// --- Slides --------------------------------------------------------------------------------------

/** One slide, drawn in a sandboxed frame (no script, no same origin), scaled to the screen. */
function SlideFrame({ slide, origin }: { slide: RotatingSlide; origin: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(el.clientWidth / 1920);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={box} className="relative h-full w-full overflow-hidden bg-[var(--wall-bg)]">
      <iframe
        title={slide.title}
        sandbox=""
        srcDoc={slideDocument(slide, origin)}
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute top-0 left-0 origin-top-left border-0"
        style={{ width: 1920, height: 1080, transform: `scale(${scale})` }}
        tabIndex={-1}
      />
    </div>
  );
}

/** The slides that are on, one after another, each for its seconds; the arrows step through. */
export function SlidesView({
  data,
  screen,
  origin,
  onKey,
}: ScreenViewProps<{ slides: RotatingSlide[] }>) {
  const now = useWallNow(screen.now, 500);
  const clock = formatClock(new Date(now), screen.zone);
  const shown = slidesOn(data.slides, todayIn(screen.zone));
  const [since, setSince] = useState(() => screen.now());
  const [shift, setShift] = useState(0);
  const at = slideAt(shown, screen.intervalSeconds, since, now);
  useWallKeys(onKey, (key) => {
    if ((key === "left" || key === "right") && shown.length > 1) {
      setShift((s) => s + (key === "right" ? 1 : -1));
      setSince(screen.now());
      return true;
    }
    return false;
  });
  // A new list starts from its first slide.
  const ids = shown.map((s) => s.id).join(",");
  useEffect(() => {
    void ids;
    setShift(0);
    setSince(screen.now());
  }, [ids, screen]);
  if (!at) {
    return (
      <WallPage header={<WallHeader title="Slides" time={clock} />}>
        <WallEmpty title="No slides are on" />
      </WallPage>
    );
  }
  const index = (((at.index + shift) % shown.length) + shown.length) % shown.length;
  const slide = shown[index] as RotatingSlide;
  return (
    <div className="h-full w-full" data-wall="slides" data-slide={slide.id}>
      <SlideFrame key={slide.id} slide={slide} origin={origin} />
    </div>
  );
}
SlidesView.initialArgs = () => ({});

// --- Quiet ---------------------------------------------------------------------------------------

/** The quiet page: the business's name and the time, dimmed. */
export function IdleView({ screen }: ScreenViewProps<Record<string, never>>) {
  const clock = formatClock(new Date(useWallNow(screen.now)), screen.zone);
  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-[2rem] bg-[var(--wall-bg)] opacity-60"
      data-wall="idle"
    >
      <WallClock
        time={clock}
        className="text-[var(--wall-muted)] [&_span:first-child]:text-[12rem]"
      />
      {screen.business ? (
        <p className={`${WALL_DISPLAY} text-[3rem] text-[var(--wall-dim)]`}>{screen.business}</p>
      ) : null}
    </div>
  );
}
IdleView.initialArgs = () => ({});
