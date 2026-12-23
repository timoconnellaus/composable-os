// The TV's page (stage 83 step 5; ADRs 1030 and 1032): what the desk origin's /screen draws. A TV
// with no credential shows a code to pair with; once paired, the page reads what the screen shows
// (`screen.current`, live), reads that view with exactly the arguments shown, and draws it with the
// view's block, whichever pack's it is. A timer may run over the view (`over`): a strip under a view
// that keeps room for it (a class's program), a chip in the corner of any other.
//
// The remote is the first gym's TV's, ported (client/tv.ts): the home's tiles, the timer's setup and
// clock, OK over a class's program for the timer menu, "are you sure?" before a running timer is
// stopped, reset or replaced, the sound, the beeps; another pack's view answers its own keys first.
// A choice is drawn at once and put on the screen by the host a moment later (`screen.select`; a
// burst of presses on one view is one call). Offline, the TV keeps going on its own and keeps its
// latest choice; back online it sends it with the version it was made on, and the host refuses it
// if staff changed the screen meanwhile (`screen_moved`): what staff did stays.
//
// What a screen may read and choose is the host's: this page only asks.
import type { LiveAnswer, LiveHub } from "@composable-os/client";
import {
  asleepAt,
  beepFor,
  computeTimer,
  confirmWords,
  HOME_VIEW,
  IDLE_VIEW,
  inQuietHours,
  MESSAGE_VIEW,
  menuOrder,
  pictureAddress,
  pictureIds,
  type RemoteKey,
  remoteKeyOf,
  type ScreenInfo,
  type ScreenViewChoice,
  type ScreenViewComponent,
  type ScreenViewProps,
  SLIDES_VIEW,
  type Slot,
  type SoundMark,
  TIMER_VIEW,
  type TimerArgs,
  TV_UI,
  type TvState,
  type TvStep,
  type TvUi,
  timerMenuRows,
  timerOf,
  timerOnShow,
  tvKey,
} from "@composable-os/pack-signage/client";
import {
  type ComponentType,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ConfirmDialog,
  HomeView,
  IdleView,
  MessageView,
  SlidesView,
  TILE_ICONS,
  TimerChip,
  TimerMenu,
  TimerStrip,
  TimerView,
  Toast,
} from "../signage-views/views.tsx";
import { WALL_DISPLAY, WALL_THEME } from "../ui-wall/wall.tsx";
import { beep, unlockAudio } from "./beep.ts";

/** A call on the desk origin, as the screen: its data and, for a live read, its ticket. */
export type ScreenCall = <T>(
  name: string,
  input?: unknown,
) => Promise<{ data: T; live: LiveAnswer | null }>;

/** Each view's component, loaded when first shown, by its key (`<pack>.<view>`). */
export type ScreenViewLoaders = Readonly<
  Record<string, () => Promise<ScreenViewComponent | undefined>>
>;

export interface ScreenPageProps {
  call: ScreenCall;
  /** The screen's live socket (the desk origin's /live), or null to read every 15 seconds. */
  live: LiveHub | null;
  views: ScreenViewLoaders;
  /** This page's origin: where a slide's pictures come from. */
  origin: string;
}

interface Shown extends Slot {
  label: string;
  read: string;
}

interface Current {
  name: string;
  showing: Shown | null;
  over: Shown | null;
  version: string;
  selectable: ScreenViewChoice[];
  settings: {
    home: { view: string; args: Record<string, unknown> } | null;
    idle: { from: string; until: string } | null;
    intervalSeconds: number;
  };
  business: string | null;
  logo: string | null;
  zone: string;
  now: string;
}

type Phase =
  | { kind: "loading" }
  | { kind: "pairing"; code: string }
  | { kind: "away" }
  | { kind: "paired" };

/** What the TV chose and the host hasn't got yet: the latest of each slot, and the version it was made on. */
interface Pending {
  showing?: Slot;
  over?: Slot | null;
  /** The screen's version when the choice was made. */
  basis: string;
  /** Made (or not yet sent) while the host was out of reach: replayed only if the screen is still at its basis. */
  offline: boolean;
}

/** Signage's own views, drawn by this page with the TV's focus. */
const OWN: Record<string, ComponentType<ScreenViewProps & { step?: number }>> = {
  [HOME_VIEW]: HomeView as ComponentType<ScreenViewProps>,
  [TIMER_VIEW]: TimerView as unknown as ComponentType<ScreenViewProps>,
  [MESSAGE_VIEW]: MessageView as unknown as ComponentType<ScreenViewProps>,
  [SLIDES_VIEW]: SlidesView as unknown as ComponentType<ScreenViewProps & { step?: number }>,
  [IDLE_VIEW]: IdleView as ComponentType<ScreenViewProps>,
};
/** Views that need nothing from the host to draw (no read before the first picture). */
const DRAWN_AT_ONCE = new Set([HOME_VIEW, TIMER_VIEW, IDLE_VIEW]);

/** How often an unpaired TV checks whether its code was typed. */
const PAIR_POLL_MS = 5_000;
/** How often a paired TV reads again without its socket, and its view's answer at all. */
const READ_MS = 15_000;
const VIEW_READ_MS = 60_000;
/** A burst of presses on one view is one call, this long after the last (60 calls a minute). */
const SELECT_AFTER_MS = 800;
/** The home left alone this long dims, unless a timer is on it. */
const DIM_AFTER_MS = 10 * 60_000;
/** Every few minutes the whole picture moves a few pixels, so nothing sits on the same ones all day. */
const NUDGE_MS = 3 * 60_000;
const TOAST_MS = 2_200;
/** What last showed on each view, the timer's settings and the sound, kept on the TV. */
const LAST_KEY = "cos-screen-last";
const SOUND_KEY = "cos-screen-muted";

const ruleOf = (error: unknown) => {
  const details = (error as { details?: { rule?: unknown } } | null)?.details;
  return typeof details?.rule === "string" ? details.rule : null;
};
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_k, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );

function stored<T>(key: string, fallback: T): T {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function store(key: string, value: unknown): void {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // A TV without storage starts each view as new.
  }
}

/** The root size, a hundredth of the 16:9 frame's width: the views are sized in rem. */
function useScreenUnit() {
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.fontSize;
    root.style.fontSize = "min(1vw, 1.7778vh)";
    return () => {
      root.style.fontSize = before;
    };
  }, []);
}

export function ScreenPage({ call, live, views, origin }: ScreenPageProps) {
  useScreenUnit();
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [current, setCurrent] = useState<Current | null>(null);
  const [offset, setOffset] = useState(0);
  const [offline, setOffline] = useState(false);
  /** Chosen on this TV and drawn before the host has it: undefined, nothing of ours. */
  const [localShowing, setLocalShowing] = useState<Slot | undefined>(undefined);
  const [localOver, setLocalOver] = useState<Slot | null | undefined>(undefined);
  const [data, setData] = useState<Record<string, unknown>>({});
  const [loaded, setLoaded] = useState<Record<string, ScreenViewComponent>>({});
  const [ui, setUi] = useState<TvUi>(TV_UI);
  const [muted, setMuted] = useState<boolean>(() => stored(SOUND_KEY, false));
  const [toast, setToast] = useState<string | null>(null);
  const [slideStep, setSlideStep] = useState(0);
  const [lastKeyAt, setLastKeyAt] = useState(() => Date.now());
  const [nudge, setNudge] = useState({ x: 0, y: 0 });
  const handler = useRef<((key: RemoteKey) => boolean) | null>(null);
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<Pending | null>(null);
  const last = useRef<Record<string, Record<string, unknown>>>(stored(LAST_KEY, {}));
  const version = useRef<string>("");

  // --- Reading the screen ------------------------------------------------------------------------

  const read = useCallback(async (): Promise<boolean> => {
    try {
      const answer = await call<Current>("screen.current");
      setCurrent(answer.data);
      version.current = answer.data.version;
      setOffset(Date.parse(answer.data.now) - Date.now());
      setPhase({ kind: "paired" });
      setOffline(false);
      if (answer.live) live?.ticket("screen", answer.live);
      return true;
    } catch (error) {
      const rule = ruleOf(error);
      if (rule === "device_not_enrolled" || rule === "device_lapsed") return false;
      // Can't reach the host: a paired TV carries on by itself.
      setOffline(true);
      setPhase((p) => (p.kind === "paired" ? p : { kind: "away" }));
      return true;
    }
  }, [call, live]);

  const pair = useCallback(async () => {
    try {
      const poll = await call<{ state: string }>("screen.pairPoll");
      if (poll.data.state === "paired") return read();
      if (poll.data.state === "waiting") return true;
      const started = await call<{ code: string }>("screen.pairStart");
      setPhase({ kind: "pairing", code: started.data.code });
      return true;
    } catch {
      setPhase({ kind: "away" });
      return true;
    }
  }, [call, read]);

  /** Sends what the TV chose; offline, keeps it to send when the host can be reached again. */
  const flush = useCallback(async () => {
    const choice = pending.current;
    if (!choice) return;
    if (pendingTimer.current) clearTimeout(pendingTimer.current);
    pendingTimer.current = null;
    const input: Record<string, unknown> = {};
    if (choice.showing) {
      input.view = choice.showing.view;
      input.args = choice.showing.args;
    }
    if (choice.over !== undefined) input.over = choice.over;
    // Chosen while offline: only if the screen is still as it was then.
    if (choice.offline || offlineRef.current) input.basis = choice.basis;
    try {
      await call("screen.select", input);
      if (pending.current === choice) pending.current = null;
      await read();
      if (!pending.current) {
        setLocalShowing(undefined);
        setLocalOver(undefined);
      }
    } catch (error) {
      const rule = ruleOf(error);
      if (rule) {
        // Refused (staff moved the screen on, or the view is gone): what the host has stands.
        if (pending.current === choice) pending.current = null;
        setLocalShowing(undefined);
        setLocalOver(undefined);
        void read();
      } else {
        // Out of reach: kept, and replayed against the screen as it was when chosen.
        choice.offline = true;
        setOffline(true);
      }
    }
  }, [call, read]);
  const offlineRef = useRef(offline);
  offlineRef.current = offline;

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const paired = await read();
      if (!paired) await pair();
      // Back online with a choice made offline: send it now.
      if (paired && pending.current && !offlineRef.current) void flush();
      // Paired with a socket, the socket says when to read; without one (or offline), every 15 s.
      if (!stopped && (!paired || !live || offlineRef.current))
        timer = setTimeout(tick, paired ? READ_MS : PAIR_POLL_MS);
    };
    void tick();
    const unwatch = live?.watch("screen", () => void read(), { screen: true });
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      unwatch?.();
    };
  }, [read, pair, live, flush]);

  const now = useCallback(() => Date.now() + offset, [offset]);

  // --- What shows --------------------------------------------------------------------------------

  const hostShowing = current?.showing ?? null;
  const hostOver = current?.over ?? null;
  const showing: Slot | null = localShowing ?? hostShowing;
  const over: Slot | null = localOver === undefined ? hostOver : localOver;
  const viewKey = showing?.view ?? null;

  // A screen showing nothing opens its home view (or its home).
  useEffect(() => {
    if (phase.kind !== "paired" || !current || current.showing || localShowing) return;
    const home = current.settings.home ?? { view: HOME_VIEW, args: {} };
    void call("screen.select", { view: home.view, args: home.args }).then(read, () => undefined);
  }, [phase, current, localShowing, call, read]);

  // Other packs' views, loaded once: the shown one and those the home offers.
  const wanted = useMemo(
    () =>
      [...new Set([viewKey, ...(current?.selectable ?? []).map((v) => v.key)])].filter(
        (k): k is string => Boolean(k) && !OWN[k as string],
      ),
    [viewKey, current],
  );
  useEffect(() => {
    for (const key of wanted) {
      if (loaded[key] || !views[key]) continue;
      void views[key]().then((component) => {
        if (component) setLoaded((l) => ({ ...l, [key]: component }));
      });
    }
  }, [wanted, loaded, views]);

  // The view's read, with exactly the arguments the host shows (it refuses any other); again
  // only when the view or its arguments change.
  const readKey = hostShowing ? `${hostShowing.view} ${canonical(hostShowing.args)}` : null;
  const shown = useRef(hostShowing);
  /** The page's copies of the library's pictures, by id, kept while the page is open. */
  const pictures = useRef(new Map<string, string>());
  const [pictureCopies, setPictureCopies] = useState<ReadonlyMap<string, string>>(() => new Map());
  shown.current = hostShowing;
  useEffect(() => {
    const target = shown.current;
    if (!readKey || !target) return;
    let stopped = false;
    const readView = () =>
      call(target.read, target.args).then(
        async (answer) => {
          // The library's pictures it names, as the page's own copies (issue #851): a slide's
          // frame carries no credential, so it could not load them from the host itself.
          if (!stopped) setData((d) => ({ ...d, [target.view]: answer.data }));
          const copies = pictures.current;
          let added = false;
          for (const id of pictureIds(answer.data)) {
            if (copies.has(id)) continue;
            try {
              const picture = await call<{ type: string; data: string }>("screen.picture", { id });
              copies.set(id, pictureAddress(picture.data));
              added = true;
            } catch {
              // Not a picture it may have (deleted, a file): the slide shows without it.
            }
          }
          if (added && !stopped) setPictureCopies(new Map(copies));
        },
        () => undefined,
      );
    void readView();
    const timer = setInterval(readView, VIEW_READ_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [readKey, call]);

  // Remember each view's last arguments (a message opens as it was) and the timer's settings.
  useEffect(() => {
    for (const slot of [showing, over]) {
      if (!slot) continue;
      last.current = { ...last.current, [slot.view]: slot.args };
    }
    store(LAST_KEY, last.current);
  }, [showing, over]);

  // Staff put another view up over a running timer: the timer carries on over it (the gym's chip).
  const before = useRef<Shown | null>(null);
  useEffect(() => {
    const was = before.current;
    before.current = hostShowing;
    if (!was || !hostShowing || was.view !== TIMER_VIEW || hostShowing.view === TIMER_VIEW) return;
    if (hostOver || localShowing || !timerOnShow(was.args, now())) return;
    pending.current = {
      over: { view: TIMER_VIEW, args: was.args },
      basis: version.current,
      offline: false,
    };
    setLocalOver({ view: TIMER_VIEW, args: was.args });
    void flush();
  }, [hostShowing, hostOver, localShowing, now, flush]);

  // --- Choosing ----------------------------------------------------------------------------------

  /** Puts a choice on the screen: drawn at once, sent at once (another view) or after the presses stop. */
  const choose = useCallback(
    (next: { showing?: Slot; over?: Slot | null }) => {
      const prev = pending.current;
      pending.current = {
        ...(prev ?? {}),
        ...(next.showing ? { showing: next.showing } : {}),
        ...(next.over !== undefined ? { over: next.over } : {}),
        basis: prev?.basis ?? version.current,
        offline: (prev?.offline ?? false) || offlineRef.current,
      };
      if (next.showing) setLocalShowing(next.showing);
      if (next.over !== undefined) setLocalOver(next.over);
      if (pendingTimer.current) clearTimeout(pendingTimer.current);
      pendingTimer.current = null;
      if (offlineRef.current) return;
      const anotherView = next.showing && next.showing.view !== viewKey;
      if (anotherView || next.over !== undefined) void flush();
      else pendingTimer.current = setTimeout(() => void flush(), SELECT_AFTER_MS);
    },
    [flush, viewKey],
  );

  const select = useCallback(
    (view: string, args: Record<string, unknown>) => choose({ showing: { view, args } }),
    [choose],
  );

  const tiles: ScreenViewChoice[] = useMemo(() => {
    if (!current) return [];
    return menuOrder(current.selectable)
      .filter((v) => v.key !== IDLE_VIEW && (OWN[v.key] || loaded[v.key]))
      .map((v) => ({ ...v, icon: loaded[v.key]?.icon ?? TILE_ICONS[v.key] }));
  }, [current, loaded]);

  const info: ScreenInfo | null = useMemo(() => {
    if (!current) return null;
    return {
      name: current.name,
      business: current.business,
      logo: current.logo,
      zone: current.zone,
      intervalSeconds: current.settings.intervalSeconds,
      menu: tiles,
      home: current.settings.home,
      now,
      offline,
      muted,
      focus: { homeIndex: ui.homeIndex, setupRow: ui.setupRow },
      pictures: pictureCopies,
    };
  }, [current, tiles, now, offline, muted, ui.homeIndex, ui.setupRow, pictureCopies]);

  const componentOf = useCallback(
    (view: string) => (OWN[view] as ScreenViewComponent | undefined) ?? loaded[view],
    [loaded],
  );

  const open = useCallback(
    (view: string) => {
      const component = componentOf(view);
      if (!component || !info) return;
      const args = component.initialArgs?.(info, last.current[view] ?? null) ?? {};
      if (args) select(view, args);
    },
    [componentOf, info, select],
  );

  const goHome = useCallback(() => {
    if (!current) return;
    const home = current.settings.home;
    // Back on the screen's home view goes to the tiles; on the tiles it stays.
    const tile = tiles.findIndex((t) => t.key === viewKey);
    if (tile >= 0) setUi((u) => ({ ...u, homeIndex: tile }));
    if (home && viewKey !== home.view) select(home.view, home.args);
    else if (viewKey !== HOME_VIEW) select(HOME_VIEW, {});
  }, [current, tiles, viewKey, select]);

  const say = useCallback((text: string) => setToast(text), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const apply = useCallback(
    (step: TvStep | null) => {
      if (!step) return;
      if (step.ui) {
        const patch = step.ui;
        setUi((u) => ({ ...u, ...patch }));
      }
      if (step.muted !== undefined) {
        setMuted(step.muted);
        store(SOUND_KEY, step.muted);
      }
      if (step.toast) say(step.toast);
      if (step.showing || step.over !== undefined) {
        choose({
          ...(step.showing ? { showing: step.showing } : {}),
          ...(step.over !== undefined ? { over: step.over } : {}),
        });
      }
      if (step.open) open(step.open);
      if (step.home) goHome();
      if (step.slide) setSlideStep((n) => n + (step.slide ?? 0));
    },
    [choose, open, goHome, say],
  );

  // --- The remote --------------------------------------------------------------------------------

  const [clockTick, setClockTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setClockTick((n) => n + 1), 30_000);
    return () => clearInterval(timer);
  }, []);
  void clockTick;
  const quiet = info ? inQuietHours(current?.settings.idle ?? null, now(), info.zone) : false;
  // The time since a key is the TV's own clock both ends (the host's time is for the hours).
  const asleep = asleepAt(quiet, lastKeyAt, Date.now());
  const timer = timerOf({ showing, over });
  const dim =
    viewKey === HOME_VIEW &&
    Date.now() - lastKeyAt > DIM_AFTER_MS &&
    !(timer && timerOnShow(timer.args, now()));

  const strip = Boolean(viewKey && componentOf(viewKey)?.timerStrip);
  const tvState: TvState = {
    showing,
    over,
    ui,
    muted,
    tiles: tiles.map((t) => t.key),
    timer: (timer?.args ?? last.current[TIMER_VIEW] ?? {}) as Partial<TimerArgs>,
  };
  const stateRef = useRef(tvState);
  stateRef.current = tvState;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = remoteKeyOf(event.key);
      if (!key) return;
      event.preventDefault();
      // A held OK, Back or sound key does it once.
      if (event.repeat && (key === "ok" || key === "back" || key === "mute")) return;
      unlockAudio();
      const wasAsleep = asleep || dim;
      setLastKeyAt(Date.now());
      // The first press wakes a dimmed or sleeping screen, and does nothing else.
      if (wasAsleep) return;
      const s = stateRef.current;
      const ctx = {
        now: now(),
        nowIso: new Date(now()).toISOString(),
        repeat: event.repeat,
        strip,
      };
      if (key === "play") {
        handler.current?.(key);
        return;
      }
      const overlay = s.ui.confirm || s.ui.timerMenu !== null;
      const own = !s.showing || Boolean(OWN[s.showing.view]);
      if (!overlay && !own && key !== "mute" && handler.current?.(key)) {
        apply(tvKey(s, key, { ...ctx, usedByView: true }));
        return;
      }
      apply(tvKey(s, key, ctx));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [asleep, dim, now, strip, apply]);

  const onKey = useCallback((h: ((key: RemoteKey) => boolean) | null) => {
    handler.current = h;
  }, []);

  // --- The timer's beeps, wherever it is -----------------------------------------------------------

  const mark = useRef<SoundMark | null>(null);
  useEffect(() => {
    const at = setInterval(() => {
      const t = timerOf(stateRef.current);
      if (!t) {
        mark.current = { startedAt: null, phaseIndex: -2, remaining: null };
        return;
      }
      const v = computeTimer(t.args, now());
      const next: SoundMark = {
        startedAt: t.args.startedAt ?? null,
        phaseIndex: v.phaseIndex,
        remaining: v.remainingSeconds,
      };
      const since = t.args.startedAt
        ? now() - Date.parse(t.args.startedAt)
        : Number.POSITIVE_INFINITY;
      const sound = beepFor(mark.current, next, v, since);
      mark.current = next;
      if (sound && !stateRef.current.muted) beep(sound);
    }, 200);
    return () => clearInterval(at);
  }, [now]);

  // Every few minutes the picture moves a few pixels (TVs burn in what never moves).
  useEffect(() => {
    const timer = setInterval(
      () => setNudge({ x: Math.random() - 0.5, y: Math.random() - 0.5 }),
      NUDGE_MS,
    );
    return () => clearInterval(timer);
  }, []);

  // --- Drawing -----------------------------------------------------------------------------------

  let body: ReactNode;
  if (phase.kind === "pairing") {
    body = (
      <div
        className="flex h-full flex-col items-center justify-center text-center"
        data-wall="pairing"
      >
        <div className={`${WALL_DISPLAY} min-h-[1em] text-[12rem] leading-none tracking-[0.08em]`}>
          {phase.code.slice(0, 3)} {phase.code.slice(3)}
        </div>
        <p className="mt-[4.5rem] max-w-[36em] font-bold text-[2.3rem] text-[var(--wall-muted)] leading-[1.4]">
          To show this screen, pair it in Settings, Screens, with this code.
        </p>
      </div>
    );
  } else if (phase.kind === "away") {
    body = (
      <div className="flex h-full items-center justify-center" data-wall="away">
        <p className="font-bold text-[2.3rem] text-[var(--wall-muted)]">
          No connection. Trying again…
        </p>
      </div>
    );
  } else if (!info || !showing) {
    body = null;
  } else if (asleep) {
    body = (
      <IdleView
        data={{}}
        args={{}}
        screen={info}
        select={select}
        open={open}
        onKey={onKey}
        origin={origin}
      />
    );
  } else {
    // A view's block exports a React component (`ScreenViewComponent` types it without React).
    const View = componentOf(showing.view) as
      | ComponentType<ScreenViewProps & { step?: number }>
      | undefined;
    const viewData = data[showing.view];
    const ready = View && (viewData !== undefined || DRAWN_AT_ONCE.has(showing.view));
    const overArgs = over?.view === TIMER_VIEW && timerOnShow(over.args, now()) ? over.args : null;
    const withStrip = strip && overArgs;
    const menuRows =
      ui.timerMenu !== null && strip
        ? timerMenuRows(tvState, now(), new Date(now()).toISOString())
        : null;
    const words = ui.confirm ? confirmWords(tvState, now()) : null;
    body = (
      <>
        <div
          className="absolute inset-0 transition-[transform,opacity] duration-[4s] ease-in-out motion-reduce:transition-none"
          style={{
            transform: `translate(${(nudge.x * 0.5).toFixed(2)}rem, ${(nudge.y * 0.5).toFixed(2)}rem)`,
            opacity: dim ? 0.3 : 1,
            bottom: withStrip ? "4.2rem" : 0,
          }}
        >
          {ready ? (
            <View
              key={showing.view}
              data={viewData ?? {}}
              args={showing.args}
              screen={info}
              select={select}
              open={open}
              onKey={onKey}
              origin={origin}
              step={slideStep}
            />
          ) : null}
        </div>
        {withStrip ? (
          <div className="absolute inset-x-[5rem] bottom-[2.8125rem]">
            <TimerStrip args={overArgs} screen={info} />
          </div>
        ) : overArgs && showing.view !== TIMER_VIEW ? (
          <TimerChip args={overArgs} screen={info} />
        ) : null}
        {menuRows ? (
          <TimerMenu rows={menuRows} at={Math.min(ui.timerMenu ?? 0, menuRows.length - 1)} />
        ) : null}
        {words && ui.confirm ? <ConfirmDialog words={words} choice={ui.confirm.choice} /> : null}
        {toast ? <Toast text={toast} /> : null}
      </>
    );
  }

  return (
    <div
      className={`fixed inset-0 flex cursor-none select-none items-center justify-center overflow-hidden ${WALL_THEME}`}
      data-screen-page=""
    >
      <main
        className="relative h-[min(56.25vw,100vh)] w-[min(100vw,177.78vh)] overflow-hidden bg-[var(--wall-bg)] text-[2.4rem] leading-[1.2]"
        aria-live="polite"
      >
        {body}
      </main>
    </div>
  );
}
