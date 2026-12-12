// Signage's views on a wall screen (stage 83 step 5), ported from the first gym's TV as it is today:
// its home tiles, the timer's setup and big clock, a message, the slides, and the quiet page; and
// what runs over any view: the timer's strip and chip, its menu, the "are you sure?" dialog and a
// word for a moment. The same layouts, sizes and behaviour; the brand is the host's (its name and
// logo) and the colours are the wall's theme (restyle ui-wall). Sized in rem: the screen's page sets
// the root to a hundredth of its 16:9 frame's width, so 1rem is the gym's --u.
//
// The TV's page (signage-tv) answers the remote for these (client/tv.ts) and hands each its focus
// in `screen.focus`; a view here only draws.
import { dateIn, formatClock, formatDay } from "@composable-os/client";
import {
  computeTimer,
  configOf,
  type RotatingSlide,
  type ScreenInfo,
  type ScreenViewProps,
  SETUP_ROW_LABEL,
  setTimer,
  setupRows,
  setupRowValue,
  setupSummary,
  slideAt,
  slideDocument,
  slidesOn,
  TIMER_DEFAULTS,
  type TimerArgs,
  type TimerView as TimerNow,
  timerTitle,
  totalMs,
} from "@composable-os/pack-signage/client";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useWallNow, WALL_DISPLAY, wallClock } from "../ui-wall/wall.tsx";

// --- Shared parts --------------------------------------------------------------------------------

/** The safe area: 5% in from each side, as a TV may crop its edges. */
const STAGE = "absolute inset-y-[2.8125rem] inset-x-[5rem] flex flex-col";

/** The time, as the gym's header had it: large digits, a small am/pm; "Offline" before it. */
export function TvClock({ screen, className = "" }: { screen: ScreenInfo; className?: string }) {
  const { digits, meridiem } = wallClock(
    formatClock(new Date(useWallNow(screen.now)), screen.zone),
  );
  return (
    <span className={`inline-flex items-center whitespace-nowrap ${className}`} data-wall="clock">
      {screen.offline ? (
        <span className="mr-[1.4rem] rounded-[0.4rem] border-[0.2rem] border-dashed border-[var(--wall-text)] bg-[#3a3a3a] px-[0.9rem] py-[0.55rem] font-bold text-[1.9rem] uppercase leading-none tracking-[0.1em]">
          Offline
        </span>
      ) : null}
      <span className={`${WALL_DISPLAY} text-[4.6rem] leading-none tabular-nums tracking-[0.02em]`}>
        {digits}
      </span>
      {meridiem ? (
        <span
          className={`${WALL_DISPLAY} ml-[0.15em] self-end text-[2.3rem] text-[var(--wall-muted)] tracking-[0.06em]`}
        >
          {meridiem.replace(/\./g, "")}
        </span>
      ) : null}
    </span>
  );
}

/** The business: its logo, or its name in the display face. */
export function TvBrand({ screen, size = "15rem" }: { screen: ScreenInfo; size?: string }) {
  if (screen.logo) {
    return (
      <img
        src={screen.logo}
        alt={screen.business ?? ""}
        style={{ width: size }}
        className="block h-auto"
      />
    );
  }
  return (
    <span className={`${WALL_DISPLAY} text-[4.6rem]`} style={{ maxWidth: `calc(${size} * 3)` }}>
      {screen.business ?? ""}
    </span>
  );
}

/** The header every screen has: a title or the brand on the left; pills and the clock on the right. */
export function TvTop({
  left,
  right,
  screen,
}: {
  left: ReactNode;
  right?: ReactNode;
  screen: ScreenInfo;
}) {
  return (
    <header className="flex min-h-[7rem] flex-none items-center justify-between gap-[3rem]">
      <div className="flex min-w-0 items-baseline gap-[2.4rem]">{left}</div>
      <div className="flex flex-none items-center gap-[2rem]">
        {right}
        <TvClock screen={screen} />
      </div>
    </header>
  );
}

export const TvTitle = ({ children }: { children: ReactNode }) => (
  <h1 className={`${WALL_DISPLAY} text-[6.4rem] leading-[0.95]`}>{children}</h1>
);

export type TvHint = [key: string, label: string];

/** The remote's keys along the foot: small, for whoever holds the remote. */
export function TvHints({
  hints,
  className = "",
}: {
  hints: readonly TvHint[];
  className?: string;
}) {
  return (
    <footer
      className={`flex flex-none items-center gap-[3rem] pt-[1.6rem] font-bold text-[1.9rem] text-[var(--wall-dim)] leading-none ${className}`}
      data-wall="hints"
    >
      {hints.map(([key, label]) => (
        <span
          key={`${key}${label}`}
          className="inline-flex items-center gap-[0.8rem] whitespace-nowrap"
        >
          <b className="rounded-[0.4rem] border-[0.15rem] border-white/45 px-[0.8rem] py-[0.5rem] text-[1.5rem] text-[var(--wall-text)] tracking-[0.08em]">
            {key}
          </b>
          {label}
        </span>
      ))}
    </footer>
  );
}

// --- Home ----------------------------------------------------------------------------------------

/** Pictures for Signage's own tiles (48 by 48, stroked), as the gym's were. */
export const TILE_ICONS: Record<string, string> = {
  "signage.timer":
    '<circle cx="24" cy="27" r="16" /><path d="M24 27V17M19 5h10M24 5v6M36 13l3-3" />',
  "signage.message":
    '<path d="M6 19v10h7l15 9V10l-15 9H6zM36 17c3 4 3 10 0 14M41 12c6 7 6 17 0 24" />',
  "signage.slides":
    '<rect x="4" y="9" width="40" height="26" rx="2" /><path d="M16 42h16M24 35v7M13 22h22" />',
};
const TILE_FALLBACK = '<rect x="6" y="9" width="36" height="30" rx="2" />';

/** The tiles' names: the gym called its slides "Slides" and its timer "Timer". */
const TILE_NAMES: Record<string, string> = { "signage.slides": "Slides" };

/** The screen's home: a tile for each thing it can show, left and right to choose, OK to open. */
export function HomeView({ screen }: ScreenViewProps<Record<string, never>>) {
  const tiles = screen.menu;
  const at = Math.min(screen.focus?.homeIndex ?? 0, Math.max(0, tiles.length - 1));
  return (
    <div className={STAGE} data-wall="home">
      <TvTop screen={screen} left={<TvBrand screen={screen} />} />
      <ul
        className="grid flex-1 content-center gap-[2.4rem] px-[1.6rem]"
        style={{ gridTemplateColumns: `repeat(${Math.max(1, tiles.length)}, minmax(0, 1fr))` }}
        data-wall="tiles"
      >
        {tiles.map((tile, i) => {
          const on = i === at;
          return (
            <li
              key={tile.key}
              aria-current={on ? "true" : undefined}
              className={`relative flex h-[27rem] min-w-0 flex-col justify-between rounded-[1rem] border-[0.35rem] px-[2rem] py-[2.4rem] transition-[transform,background-color,border-color] duration-200 [container-type:inline-size] ${
                on
                  ? "z-[1] scale-[1.06] border-[var(--wall-text)] bg-[var(--wall-accent)] text-[var(--wall-on-accent)]"
                  : "border-[var(--wall-line)] bg-[var(--wall-ink-2)]"
              }`}
            >
              <svg
                viewBox="0 0 48 48"
                aria-hidden="true"
                className={`h-[8rem] w-[8rem] fill-none stroke-current stroke-[3] [stroke-linecap:round] [stroke-linejoin:round] ${on ? "" : "text-[var(--wall-muted)]"}`}
                // biome-ignore lint/security/noDangerouslySetInnerHtml: a pack's own constant drawing, never data
                dangerouslySetInnerHTML={{
                  __html: tile.icon ?? TILE_ICONS[tile.key] ?? TILE_FALLBACK,
                }}
              />
              <span
                className={`${WALL_DISPLAY} min-w-0 leading-[1.05] [overflow-wrap:anywhere]`}
                // As large as the gym's, smaller only when more tiles share the row: never past its tile.
                style={{ fontSize: "min(3.2rem, 22cqi)" }}
              >
                {TILE_NAMES[tile.key] ?? tile.label}
              </span>
            </li>
          );
        })}
      </ul>
      <TvHints
        hints={[
          ["◀ ▶", "Choose"],
          ["OK", "Open"],
        ]}
      />
    </div>
  );
}
HomeView.initialArgs = () => ({});

// --- Message -------------------------------------------------------------------------------------

export interface MessageData {
  headline: string | null;
  sub: string | null;
}

/** The headline as large as it fits its space, found by halving (as the gym's fitMessage). */
function useFit(
  box: React.RefObject<HTMLDivElement | null>,
  head: React.RefObject<HTMLElement | null>,
  maxRem: number,
  key: string,
) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: key: new words are measured afresh
  useLayoutEffect(() => {
    const b = box.current;
    const h = head.current;
    if (!b || !h) return;
    const fit = () => {
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 10;
      let lo = rem * 4;
      let hi = rem * maxRem;
      const ok = (px: number) => {
        h.style.fontSize = `${px}px`;
        return h.scrollWidth <= b.clientWidth && b.scrollHeight <= b.clientHeight;
      };
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2;
        if (ok(mid)) lo = mid;
        else hi = mid;
      }
      h.style.fontSize = `${Math.floor(lo)}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(b);
    return () => observer.disconnect();
  }, [box, head, maxRem, key]);
}

/** A message staff put up: as large as it fits; or a quiet "No message". */
export function MessageView({ data, screen }: ScreenViewProps<MessageData>) {
  const box = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const none = !data.headline;
  useFit(box, head, none ? 9 : 22, `${data.headline}|${data.sub}`);
  return (
    <div className={STAGE} data-wall="message">
      <TvTop screen={screen} left={<TvBrand screen={screen} />} />
      <div
        ref={box}
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[2.5rem] p-[2rem] text-center"
      >
        <h1
          ref={head}
          className={`${WALL_DISPLAY} max-w-full text-[16rem] leading-[0.98] [text-wrap:balance] ${none ? "text-[#6a6a6a]" : ""}`}
        >
          {data.headline ?? "No message"}
        </h1>
        {!none && data.sub ? (
          <p className="max-w-[28em] font-bold text-[4rem] text-[var(--wall-muted)] leading-[1.2] [text-wrap:balance]">
            {data.sub}
          </p>
        ) : null}
      </div>
      <TvHints hints={[["BACK", "Home"]]} />
    </div>
  );
}
/** From home: the last message this screen showed, or none. */
MessageView.initialArgs = (_screen: ScreenInfo, last: Record<string, unknown> | null) => last ?? {};

// --- Timer ---------------------------------------------------------------------------------------

/** The timer: its setup (the rows and what it adds up to), or its big clock. */
export function TimerView({ args, screen }: ScreenViewProps<TimerArgs, TimerArgs>) {
  return args.setup ? (
    <TimerSetup args={args} screen={screen} />
  ) : (
    <TimerClock args={args} screen={screen} />
  );
}
/** From home: the timer as this screen last set it, on its setup. */
TimerView.initialArgs = (_screen: ScreenInfo, last: Record<string, unknown> | null) =>
  setTimer(configOf(last ?? TIMER_DEFAULTS), true) as Record<string, unknown>;

function TimerSetup({ args, screen }: { args: TimerArgs; screen: ScreenInfo }) {
  const config = configOf(args);
  const rows = setupRows(config.mode);
  const at = Math.min(screen.focus?.setupRow ?? 0, rows.length - 1);
  const sum = setupSummary(config);
  return (
    <div className={STAGE} data-wall="timer-setup">
      <TvTop screen={screen} left={<TvTitle>Timer</TvTitle>} />
      <div className="grid min-h-0 flex-1 grid-cols-[1.55fr_1fr] items-center gap-[4rem] overflow-hidden pt-[0.8rem] pr-[0.8rem]">
        <ol className="flex flex-col gap-[0.8rem]">
          {rows.map((row, i) => {
            const on = i === at;
            return (
              <li
                key={row}
                aria-current={on ? "true" : undefined}
                className={`flex h-[5.6rem] items-center justify-between gap-[2rem] rounded-[0.8rem] border-[0.35rem] px-[2.6rem] ${
                  on
                    ? "border-[var(--wall-text)] bg-[var(--wall-accent)] text-[var(--wall-on-accent)]"
                    : "border-transparent bg-[var(--wall-ink-2)]"
                }`}
              >
                <span
                  className={`font-bold text-[2.3rem] uppercase leading-none tracking-[0.12em] ${on ? "" : "text-[var(--wall-muted)]"}`}
                >
                  {SETUP_ROW_LABEL[row]}
                </span>
                <span
                  className={`${WALL_DISPLAY} flex items-center gap-[1.6rem] whitespace-nowrap text-[3.7rem] leading-none`}
                >
                  <span className={`font-sans text-[2.4rem] ${on ? "" : "opacity-0"}`}>◀</span>
                  <span>{setupRowValue(row, config, screen.muted === true)}</span>
                  <span className={`font-sans text-[2.4rem] ${on ? "" : "opacity-0"}`}>▶</span>
                </span>
              </li>
            );
          })}
        </ol>
        <aside className="self-center border-[var(--wall-line)] border-l-[0.3rem] pl-[4rem]">
          <div className="font-bold text-[2.3rem] text-[var(--wall-muted)] uppercase leading-none tracking-[0.14em]">
            {sum.label}
          </div>
          <div className={`${WALL_DISPLAY} mt-[1.2rem] mb-[1.6rem] text-[12rem] leading-none`}>
            {sum.value}
          </div>
          <div className="max-w-[16em] font-bold text-[2.6rem] text-[var(--wall-muted)] leading-[1.25]">
            {sum.line}
          </div>
          <div
            className={`${WALL_DISPLAY} mt-[3rem] inline-flex items-center gap-[1.2rem] text-[4rem] leading-none`}
          >
            <b className="rounded-[0.4rem] border-[0.15rem] border-white/45 px-[1.1rem] py-[0.7rem] font-sans text-[2.2rem]">
              OK
            </b>{" "}
            Start
          </div>
        </aside>
      </div>
      <TvHints
        hints={[
          ["▲ ▼", "Choose"],
          ["◀ ▶", "Change"],
          ["OK", "Start"],
          ["BACK", "Home"],
        ]}
      />
    </div>
  );
}

const PHASE_LABEL: Record<TimerNow["phase"], string> = {
  leadin: "Get ready",
  work: "Work",
  rest: "Rest",
  count: "",
  done: "Finished",
};

/** The digits as the big clock shows them: the 3-2-1, the time, or DONE for a clock that counted up. */
function digitString(config: ReturnType<typeof configOf>, v: TimerNow): string {
  if (v.phase === "leadin") return String(v.displaySeconds);
  if (v.phase === "done") return config.mode === "countdown" ? "0:00" : "DONE";
  return formatTime(v.displaySeconds);
}

const formatTime = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

/** The big clock: phase, round, the digits filling the space they have, what's next, the bar. */
function TimerClock({ args, screen }: { args: TimerArgs; screen: ScreenInfo }) {
  const now = useWallNow(screen.now, 250);
  const config = configOf(args);
  const v = computeTimer(args, now);
  const digits = digitString(config, v);
  const word = /[A-Z]/.test(digits);
  const width = word
    ? digits.length * 0.56
    : Array.from(digits).reduce((a, ch) => a + (ch === ":" ? 0.22 : 0.5), 0);
  const label =
    v.phase === "count"
      ? config.mode === "countdown"
        ? "Time left"
        : "Elapsed"
      : PHASE_LABEL[v.phase];
  const next =
    v.phase === "done"
      ? config.mode === "countdown"
        ? null
        : ["Time", formatTime(totalMs(config) / 1000)]
      : v.next
        ? v.next.phase === "done"
          ? ["Next", "Finish"]
          : ["Next", `${v.next.phase === "work" ? "Work" : "Rest"} ${formatTime(v.next.seconds)}`]
        : null;
  const going = v.status === "running" || v.status === "leadin";
  const hints: TvHint[] = going
    ? [
        ["OK", "Pause"],
        ["▲", screen.muted ? "Sound on" : "Sound off"],
        ["▼", "Reset"],
        ["BACK", "Stop"],
      ]
    : v.status === "paused"
      ? [
          ["OK", "Resume"],
          ["▼", "Reset"],
          ["BACK", "Stop"],
        ]
      : v.status === "finished"
        ? [
            ["OK", "Go again"],
            ["▼", "Clear"],
            ["BACK", "Setup"],
          ]
        : [
            ["OK", "Start"],
            ["▲", screen.muted ? "Sound on" : "Sound off"],
            ["BACK", "Setup"],
          ];
  const work = v.phase === "work";
  const rest = v.phase === "rest";
  const background = work
    ? "bg-[var(--wall-accent)] text-[var(--wall-on-accent)]"
    : rest
      ? "bg-[var(--wall-bg)] bg-[repeating-linear-gradient(135deg,rgba(255,255,255,.075)_0_1.2rem,transparent_1.2rem_3.6rem)]"
      : "bg-[var(--wall-bg)]";
  const soft = work ? "text-white/85" : "text-[var(--wall-muted)]";
  const tag =
    work || v.phase === "done"
      ? `bg-[var(--wall-text)] ${work ? "text-[var(--wall-accent)]" : "text-black"} border-[var(--wall-text)]`
      : `border-[var(--wall-text)] ${rest ? "bg-black" : ""} ${v.phase === "leadin" ? "border-dashed" : ""}`;
  return (
    <div
      className={`absolute inset-0 ${background}`}
      data-wall="timer"
      data-phase={v.phase}
      data-status={v.status}
    >
      <style>{"@keyframes wall-blink{50%{opacity:.35}}"}</style>
      <div className={STAGE}>
        <TvTop
          screen={screen}
          left={
            <div
              className={`${WALL_DISPLAY} whitespace-nowrap text-[4.6rem] leading-none tracking-[0.02em]`}
            >
              {timerTitle(config)}
            </div>
          }
          right={
            screen.muted ? (
              <span className="whitespace-nowrap rounded-[0.3rem] border-[0.2rem] border-current px-[1rem] py-[0.7rem] font-bold text-[1.7rem] uppercase leading-none tracking-[0.14em]">
                Sound off
              </span>
            ) : null
          }
        />
        <div className="mt-[1.2rem] mb-[1rem] grid flex-none grid-cols-[1fr_auto_1fr] items-center">
          <div
            className={`${WALL_DISPLAY} justify-self-start rounded-[0.6rem] border-[0.45rem] px-[2.2rem] pt-[0.9rem] pb-[0.7rem] text-[7rem] leading-none tracking-[0.03em] ${tag} ${label ? "" : "invisible"}`}
          >
            {label || "·"}
          </div>
          <div
            className={`${WALL_DISPLAY} rounded-[0.6rem] bg-white px-[1.8rem] pt-[0.7rem] pb-[0.5rem] text-[5.2rem] text-black leading-none tracking-[0.06em] ${
              v.status === "paused"
                ? "animate-[wall-blink_1.6s_steps(1)_infinite] motion-reduce:animate-none"
                : "invisible"
            }`}
          >
            Paused
          </div>
          <div
            className={`${WALL_DISPLAY} justify-self-end whitespace-nowrap text-[6rem] leading-none tracking-[0.02em]`}
          >
            {v.rounds ? (
              v.phase === "done" ? (
                <span>{v.rounds} rounds</span>
              ) : (
                <>
                  <span className={soft}>Round </span>
                  <b className="font-normal text-[1.25em]">{v.round}</b>
                  <span className={soft}> of {v.rounds}</span>
                </>
              )
            ) : null}
          </div>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden [container-type:size]">
          <div
            className="flex justify-center whitespace-nowrap leading-none [font-family:var(--wall-display)]"
            style={{ fontSize: `min(106cqh, calc(100cqw / ${Math.max(width, 1.6)}))` }}
            data-wall="digits"
          >
            {Array.from(digits).map((ch, i) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: a digit's place on the clock is its identity
                key={i}
                className="block text-center"
                style={{ width: word ? "auto" : ch === ":" ? "0.22em" : "0.5em" }}
              >
                {ch}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-none items-end justify-between gap-[3rem]">
          <div
            className={`${WALL_DISPLAY} whitespace-nowrap text-[4.4rem] leading-none tracking-[0.02em]`}
          >
            {next ? (
              <>
                <span className={`${soft} mr-[0.35em]`}>{next[0]}</span>
                <span>{next[1]}</span>
              </>
            ) : null}
          </div>
          <TvHints hints={hints} className={`pt-0 ${work ? "text-white/80" : ""}`} />
        </div>
        <TimerBar
          args={args}
          v={v}
          now={now}
          className={`mt-[1.6rem] h-[1rem] rounded-[0.5rem] ${work ? "bg-black/28" : "bg-white/18"}`}
        />
      </div>
    </div>
  );
}

/** A progress bar through the phase, set a second ahead and gliding there (nothing repaints 60 times a second). */
export function TimerBar({
  args,
  v,
  now,
  className,
}: {
  args: Partial<TimerArgs>;
  v: TimerNow;
  now: number;
  className: string;
}) {
  const going = v.status === "running" || v.status === "leadin";
  const ahead = going ? computeTimer(args, now + 1000) : v;
  const target =
    v.status === "ready"
      ? 0
      : going
        ? ahead.phaseIndex === v.phaseIndex
          ? ahead.progress
          : 1
        : v.progress;
  const phase = `${args.startedAt ?? ""}:${v.phaseIndex}`;
  const last = useRef(phase);
  const jump = last.current !== phase || !going;
  last.current = phase;
  return (
    <div className={`flex-none overflow-hidden ${className}`} aria-hidden="true">
      <i
        className={`block h-full origin-left bg-current motion-reduce:transition-none ${jump ? "" : "transition-transform duration-1000 ease-linear"}`}
        style={{
          transform: `scaleX(${Math.min(1, Math.max(0, jump ? v.progress : target)).toFixed(4)})`,
        }}
      />
    </div>
  );
}

// --- What runs over a view -----------------------------------------------------------------------

const shortPhase = (args: Partial<TimerArgs>, v: TimerNow) =>
  v.status === "finished"
    ? "Done"
    : v.status === "paused"
      ? "Paused"
      : v.phase === "leadin"
        ? "Ready"
        : v.phase === "work"
          ? "Work"
          : v.phase === "rest"
            ? "Rest"
            : configOf(args).mode === "countdown"
              ? "Time"
              : "Clock";
const shortTime = (args: Partial<TimerArgs>, v: TimerNow) =>
  v.phase === "leadin"
    ? String(v.displaySeconds)
    : v.status === "finished" && configOf(args).mode !== "countdown"
      ? formatTime(totalMs(configOf(args)) / 1000)
      : formatTime(v.displaySeconds);

/** The timer over a view that keeps no strip for it: a chip in the corner, on every such screen. */
export function TimerChip({ args, screen }: { args: Partial<TimerArgs>; screen: ScreenInfo }) {
  const v = computeTimer(args, useWallNow(screen.now, 250));
  const config = configOf(args);
  return (
    <div
      className={`absolute right-[5rem] bottom-[2.8125rem] z-[5] flex items-center gap-[1.2rem] rounded-[0.6rem] border-[0.25rem] border-white bg-[#1c1c1c] px-[1.3rem] pt-[0.6rem] pb-[0.5rem] ${v.status === "paused" ? "border-dashed" : ""}`}
      data-wall="timer-chip"
      data-status={v.status}
    >
      <span className={`${WALL_DISPLAY} text-[2.2rem] leading-none tracking-[0.04em]`}>
        {v.status === "finished" ? "✓ " : ""}
        {shortPhase(args, v)}
      </span>
      <span
        className={`${WALL_DISPLAY} min-w-[3.4ch] text-right text-[3.6rem] leading-none tabular-nums`}
      >
        {shortTime(args, v)}
      </span>
      <span className="whitespace-nowrap font-bold text-[1.7rem] text-[var(--wall-muted)] leading-none">
        {v.rounds && v.status !== "finished" ? `Round ${v.round}/${v.rounds}` : timerTitle(config)}
      </span>
    </div>
  );
}

/** The slim timer bar a view keeps room for (a class's program): phase, time, bar, rounds, name. */
export function TimerStrip({ args, screen }: { args: Partial<TimerArgs>; screen: ScreenInfo }) {
  const now = useWallNow(screen.now, 250);
  const v = computeTimer(args, now);
  const done = v.status === "finished";
  const pips = v.rounds && v.rounds <= 20 ? v.rounds : 0;
  // Sized in the gym's 960-wide pixels: 1px of its TV is 1/9.6rem.
  const px = (n: number) => `${(n / 9.6).toFixed(3)}rem`;
  return (
    <div
      className="flex flex-none items-center overflow-hidden bg-[#18181b]"
      style={{ height: px(34), gap: px(12), paddingRight: px(12), borderRadius: px(6) }}
      data-wall="timer-strip"
      data-phase={v.phase}
      data-status={v.status}
    >
      <span
        className={`${WALL_DISPLAY} grid flex-none place-items-center self-stretch leading-none ${
          v.status === "paused"
            ? "bg-[#18181b] text-white shadow-[inset_0_0_0_0.21rem_#fff]"
            : v.phase === "rest"
              ? "bg-[#2c2c33] bg-[repeating-linear-gradient(135deg,rgba(255,255,255,.22)_0_0.52rem,transparent_0.52rem_1.15rem)] text-white"
              : "bg-white text-black"
        }`}
        style={{ minWidth: px(52), padding: `0 ${px(6)}`, fontSize: px(18) }}
      >
        {shortPhase(args, v)}
      </span>
      {done ? null : (
        <span
          className={`${WALL_DISPLAY} flex-none leading-none tabular-nums`}
          style={{ fontSize: px(28), minWidth: px(54) }}
        >
          {shortTime(args, v)}
        </span>
      )}
      <TimerBar args={args} v={v} now={now} className="flex-1 bg-[#34343a] text-white" />
      {v.rounds ? (
        <span
          className="flex-none whitespace-nowrap font-bold leading-none"
          style={{ fontSize: px(14) }}
        >
          Round {done ? v.rounds : v.round} of {v.rounds}
        </span>
      ) : null}
      {pips ? (
        <span className="inline-flex flex-none items-center" style={{ gap: px(3) }}>
          {Array.from({ length: pips }, (_, i) => {
            const state = done || i < v.round - 1 ? "d" : i === v.round - 1 ? "c" : "";
            return (
              <i
                // biome-ignore lint/suspicious/noArrayIndexKey: one pip per round, in order
                key={i}
                className={`block border-solid ${state === "d" ? "border-white bg-white" : state === "c" ? "border-white bg-[#77777f]" : "border-[#77777f]"}`}
                style={{ width: px(9), height: px(9), borderRadius: px(2), borderWidth: px(1.5) }}
              />
            );
          })}
        </span>
      ) : null}
      <span
        className="flex-none whitespace-nowrap font-medium text-[#c9c9d0] leading-none"
        style={{ fontSize: px(14) }}
      >
        {timerTitle(configOf(args))}
      </span>
    </div>
  );
}

/** The remote's hints inside an overlay. */
function OverHints({ hints, center }: { hints: readonly TvHint[]; center?: boolean }) {
  return (
    <div
      className={`flex gap-[2rem] pt-[1.2rem] font-bold text-[1.5rem] text-[var(--wall-dim)] leading-none ${center ? "justify-center pt-[3rem]" : "justify-start"}`}
    >
      {hints.map(([key, label]) => (
        <span key={label} className="inline-flex items-center gap-[0.8rem] whitespace-nowrap">
          <b className="rounded-[0.4rem] border-[0.15rem] border-white/45 px-[0.6rem] py-[0.35rem] text-[1.2rem] text-[var(--wall-text)]">
            {key}
          </b>
          {label}
        </span>
      ))}
    </div>
  );
}

/** How many of the menu's rows fit its box; the rest are behind "more" markers. */
const MENU_ROOM = 9;

/** The timer menu, over a class's program: the running timer's own rows, then the quick timers. */
export function TimerMenu({
  rows,
  at,
}: {
  rows: readonly { label: string; sep?: boolean }[];
  at: number;
}) {
  // The rows that fit, around the chosen one, with a marker taking a slot for each hidden run.
  let from = 0;
  let to = rows.length;
  if (rows.length > MENU_ROOM) {
    const room = MENU_ROOM - 2;
    from = Math.max(0, Math.min(at - Math.floor(room / 2), rows.length - room));
    to = from + room;
    if (from === 1) from = 0;
    if (to === rows.length - 1) to = rows.length;
  }
  return (
    <div
      className="absolute inset-0 z-10 flex items-center justify-center bg-black/84"
      data-wall="timer-menu"
    >
      <div className="max-h-[50.5rem] min-w-[44rem] rounded-[1.2rem] border-[0.3rem] border-[var(--wall-line)] bg-[var(--wall-ink-2)] px-[3rem] py-[1.8rem]">
        <h2 className={`${WALL_DISPLAY} mb-[1rem] text-[3.4rem] leading-none`}>Timer</h2>
        <ol className="flex flex-col gap-[0.4rem]">
          {from > 0 ? (
            <li className="flex h-[3.8rem] items-center justify-center font-bold text-[1.8rem] text-[var(--wall-muted)] tracking-[0.08em]">
              ▲ {from} more
            </li>
          ) : null}
          {rows.slice(from, to).map((row, k) => {
            const i = from + k;
            return (
              <li
                key={row.label}
                aria-current={i === at ? "true" : undefined}
                className={`${WALL_DISPLAY} flex h-[3.8rem] items-center rounded-[0.5rem] border-[0.3rem] px-[1.4rem] pt-[0.2rem] text-[2.6rem] leading-none tracking-[0.02em] ${
                  i === at
                    ? "border-white bg-[var(--wall-accent)] text-[var(--wall-on-accent)]"
                    : "border-transparent"
                } ${row.sep && i > from ? "mt-[0.6rem]" : ""}`}
              >
                {row.label}
              </li>
            );
          })}
          {to < rows.length ? (
            <li className="flex h-[3.8rem] items-center justify-center font-bold text-[1.8rem] text-[var(--wall-muted)] tracking-[0.08em]">
              ▼ {rows.length - to} more
            </li>
          ) : null}
        </ol>
        <OverHints
          hints={[
            ["▲ ▼", "Choose"],
            ["OK", "Select"],
            ["BACK", "Close"],
          ]}
        />
      </div>
    </div>
  );
}

/** "Are you sure?": Keep going (chosen to begin with) or go ahead. */
export function ConfirmDialog({
  words,
  choice,
}: {
  words: { title: string; sub: string; yes: string };
  choice: 0 | 1;
}) {
  const button = (on: boolean) =>
    `${WALL_DISPLAY} rounded-[0.7rem] border-[0.35rem] px-[3.6rem] pt-[2rem] pb-[1.7rem] text-[4.4rem] leading-none tracking-[0.02em] transition-transform duration-150 ${
      on
        ? "scale-[1.06] border-white bg-[var(--wall-accent)] text-[var(--wall-on-accent)]"
        : "border-white/50"
    }`;
  return (
    <div
      className="absolute inset-0 z-[12] flex items-center justify-center bg-black/84"
      data-wall="confirm"
    >
      <div className="max-w-[84rem] rounded-[1.2rem] border-[0.3rem] border-[var(--wall-line)] bg-[var(--wall-ink-2)] px-[6rem] py-[4.5rem] text-center">
        <h2 className={`${WALL_DISPLAY} mb-[1.6rem] text-[6.4rem] leading-none`}>{words.title}</h2>
        <p className="mb-[3.4rem] font-bold text-[2.4rem] text-[var(--wall-muted)] leading-[1.25]">
          {words.sub}
        </p>
        <div className="flex justify-center gap-[3rem]">
          <span className={button(choice === 0)}>Keep going</span>
          <span className={button(choice === 1)}>{words.yes}</span>
        </div>
        <OverHints
          center
          hints={[
            ["◀ ▶", "Choose"],
            ["OK", "Select"],
            ["BACK", "Keep going"],
          ]}
        />
      </div>
    </div>
  );
}

/** A word for a moment at the top ("Sound off"). */
export function Toast({ text }: { text: string }) {
  return (
    <div
      className={`${WALL_DISPLAY} absolute top-[4rem] left-1/2 z-[13] max-w-[84rem] -translate-x-1/2 rounded-[0.6rem] bg-white px-[2.6rem] pt-[1.3rem] pb-[1.1rem] text-center text-[3.2rem] text-black leading-none tracking-[0.04em]`}
      data-wall="toast"
    >
      {text}
    </div>
  );
}

// --- Slides and the quiet page -------------------------------------------------------------------

/** The logo, the time and the date, drifting slowly round the safe area so nothing sits still for hours. */
function IdleBox({ screen }: { screen: ScreenInfo }) {
  // Where the box sits, as fractions of the room around it: inside the frame whatever its size
  // (the clock's font arriving late, a longer date), as the gym's placeIdle keeps it.
  const [place, setPlace] = useState<{ x: number; y: number; jump: boolean }>({
    x: 0.5,
    y: 0.5,
    jump: true,
  });
  useEffect(() => {
    const reduced = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timer = setInterval(
      () => setPlace({ x: Math.random(), y: Math.random(), jump: false }),
      (reduced ? 5 : 1) * 60_000,
    );
    return () => clearInterval(timer);
  }, []);
  const now = useWallNow(screen.now);
  return (
    <div className={STAGE} data-wall="idle">
      <div
        className={`absolute flex flex-col items-center opacity-[0.72] ${place.jump ? "" : "transition-[left,top,transform] duration-[30s] ease-in-out"}`}
        style={{
          left: `${(place.x * 100).toFixed(2)}%`,
          top: `${(place.y * 100).toFixed(2)}%`,
          transform: `translate(-${(place.x * 100).toFixed(2)}%, -${(place.y * 100).toFixed(2)}%)`,
        }}
      >
        <TvBrand screen={screen} size="26rem" />
        <TvClock screen={screen} className="mt-[3rem] [&_span:nth-last-child(2)]:text-[13rem]" />
        <div className="mt-[1.4rem] font-bold text-[2.6rem] text-[var(--wall-muted)] leading-none tracking-[0.04em]">
          {formatDay(new Date(now), {
            zone: screen.zone,
            weekday: "long",
            month: "long",
            year: false,
          })}
        </div>
      </div>
    </div>
  );
}

/** One slide in a sandboxed frame (no script, no same origin), scaled to the screen. */
function SlideFrame({
  slide,
  origin,
  pictures,
  shown,
}: {
  slide: RotatingSlide;
  origin: string;
  /** The page's copies of the library's pictures (issue #851). */
  pictures?: ReadonlyMap<string, string> | undefined;
  shown: boolean;
}) {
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
    <div
      ref={box}
      className={`absolute inset-0 overflow-hidden bg-[var(--wall-ink-1)] transition-opacity duration-[900ms] motion-reduce:transition-none ${shown ? "z-[2] opacity-100" : "z-[1] opacity-0"}`}
    >
      <iframe
        title={slide.title}
        sandbox=""
        srcDoc={slideDocument(slide, origin, pictures)}
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute top-0 left-0 origin-top-left border-0"
        style={{ width: 1920, height: 1080, transform: `scale(${scale})` }}
        tabIndex={-1}
      />
    </div>
  );
}

export interface SlidesData {
  slides: RotatingSlide[];
}

/**
 * The slides that are on, one after another, each for its seconds, the next fading in over the
 * last; left and right step through (`step`, from the remote). With none on, the logo and clock.
 */
export function SlidesView({
  data,
  screen,
  origin,
  step = 0,
}: ScreenViewProps<SlidesData> & { step?: number }) {
  const now = useWallNow(screen.now, 500);
  const shown = slidesOn(data.slides, dateIn(new Date(now), screen.zone));
  const [since, setSince] = useState(() => screen.now());
  const [shift, setShift] = useState(0);
  const stepped = useRef(step);
  // A step of the remote shows the slide before or after, and the turn carries on from it.
  useEffect(() => {
    if (stepped.current === step) return;
    const by = step - stepped.current;
    stepped.current = step;
    setShift((s) => s + by);
    setSince(screen.now());
  }, [step, screen]);
  const ids = shown.map((s) => s.id).join(",");
  useEffect(() => {
    void ids;
    setShift(0);
    setSince(screen.now());
  }, [ids, screen]);
  const at = slideAt(shown, screen.intervalSeconds, since, now);
  const index = at ? (((at.index + shift) % shown.length) + shown.length) % shown.length : -1;
  const slide = index >= 0 ? shown[index] : undefined;
  // The slide that was showing stays under the new one while it fades in.
  const [was, setWas] = useState<RotatingSlide | null>(null);
  const current = useRef<RotatingSlide | null>(null);
  useEffect(() => {
    if (current.current && slide && current.current.id !== slide.id) setWas(current.current);
    current.current = slide ?? null;
    const timer = setTimeout(() => setWas(null), 1200);
    return () => clearTimeout(timer);
  }, [slide]);
  if (!slide) return <IdleBox screen={screen} />;
  return (
    <div
      className="absolute inset-0 bg-[var(--wall-ink-1)]"
      data-wall="slides"
      data-slide={slide.id}
    >
      {was && was.id !== slide.id ? (
        <SlideFrame
          key={was.id}
          slide={was}
          origin={origin}
          pictures={screen.pictures}
          shown={false}
        />
      ) : null}
      <SlideFrame key={slide.id} slide={slide} origin={origin} pictures={screen.pictures} shown />
    </div>
  );
}
SlidesView.initialArgs = () => ({});

/** The quiet page, in the screen's quiet hours: the logo, the time and the date, drifting. */
export function IdleView({ screen }: ScreenViewProps<Record<string, never>>) {
  return <IdleBox screen={screen} />;
}
IdleView.initialArgs = () => ({});
