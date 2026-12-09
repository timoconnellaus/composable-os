// The TV's page (stage 83 step 5; ADRs 1030 and 1032): what the desk origin's /screen draws. A TV
// with no credential shows a code to pair with; once paired, the page reads what the screen shows
// (`screen.current`, live: it hears at once when staff or its remote change it), reads that view
// with exactly the arguments shown, and draws it with the view's block, whichever pack's it is.
//
// The remote: the page hands each key to the view first (paging a class's program, running the
// timer), and does Back itself (to the screen's home view, then its menu). A view the screen may
// choose itself is drawn at once and put on the screen a moment after the keys stop
// (`screen.select`), so a burst of presses is one call. In its quiet hours the screen shows its
// quiet page, until someone presses a key.
//
// What a screen may read and choose is the host's: this page only asks.
import type { LiveAnswer, LiveHub } from "@composable-os/client";
import {
  inQuietHours,
  type RemoteKey,
  remoteKeyOf,
  type ScreenInfo,
  type ScreenViewChoice,
  type ScreenViewComponent,
  type ScreenViewProps,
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
import { IdleView } from "../signage-views/views.tsx";
import { WALL_DISPLAY, WALL_THEME } from "../ui-wall/wall.tsx";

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

interface Current {
  name: string;
  showing: {
    view: string;
    label: string;
    args: Record<string, unknown>;
    read: string;
  } | null;
  selectable: ScreenViewChoice[];
  settings: {
    home: { view: string; args: Record<string, unknown> } | null;
    idle: { from: string; until: string } | null;
    intervalSeconds: number;
  };
  business: string | null;
  zone: string;
  now: string;
}

type Phase =
  | { kind: "loading" }
  | { kind: "pairing"; code: string }
  | { kind: "away" }
  | { kind: "paired" };

const MENU = "signage.home";
/** How often an unpaired TV checks whether its code was typed. */
const PAIR_POLL_MS = 5_000;
/** How often a paired TV reads again without its socket, and its view's answer at all. */
const READ_MS = 15_000;
const VIEW_READ_MS = 60_000;
/** A burst of presses on one view is one call, this long after the last (60 calls a minute). */
const SELECT_AFTER_MS = 800;
/** In quiet hours, a key press keeps the screen awake this long. */
const AWAKE_MS = 10 * 60_000;
/** What last showed on each view, kept on the TV: the menu opens a view as it was. */
const LAST_KEY = "cos-screen-last";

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

function readLast(): Record<string, Record<string, unknown>> {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(LAST_KEY) ?? "{}") ?? {};
  } catch {
    return {};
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
  /** A view chosen on this TV, drawn before the host has it. */
  const [local, setLocal] = useState<{ view: string; args: Record<string, unknown> } | null>(null);
  const [data, setData] = useState<Record<string, unknown>>({});
  const [loaded, setLoaded] = useState<Record<string, ScreenViewComponent>>({});
  const [lastKeyAt, setLastKeyAt] = useState(0);
  const handler = useRef<((key: RemoteKey) => boolean) | null>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const last = useRef(readLast());

  // --- Reading the screen ------------------------------------------------------------------------

  const read = useCallback(async (): Promise<boolean> => {
    try {
      const answer = await call<Current>("screen.current");
      setCurrent(answer.data);
      setOffset(Date.parse(answer.data.now) - Date.now());
      setPhase({ kind: "paired" });
      if (answer.live) live?.ticket("screen", answer.live);
      return true;
    } catch (error) {
      const rule = ruleOf(error);
      if (rule === "device_not_enrolled" || rule === "device_lapsed") return false;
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

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const paired = await read();
      if (!paired) await pair();
      // Paired with a socket, the socket says when to read; without one, every 15 seconds.
      if (!stopped && (!paired || !live)) timer = setTimeout(tick, paired ? READ_MS : PAIR_POLL_MS);
      else if (!stopped && paired && live) timer = undefined;
    };
    void tick();
    const unwatch = live?.watch("screen", () => void read(), { screen: true });
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      unwatch?.();
    };
  }, [read, pair, live]);

  const now = useCallback(() => Date.now() + offset, [offset]);

  // --- What shows --------------------------------------------------------------------------------

  const hostShowing = current?.showing ?? null;
  const showing = local ?? hostShowing;
  const viewKey = showing?.view ?? null;

  // A screen showing nothing opens its home view (or its menu).
  useEffect(() => {
    if (phase.kind !== "paired" || !current || current.showing || local) return;
    const home = current.settings.home ?? { view: MENU, args: {} };
    void call("screen.select", { view: home.view, args: home.args }).then(read, () => undefined);
  }, [phase, current, local, call, read]);

  // Each view's component, loaded once: the shown one, and those the menu offers.
  const wanted = useMemo(
    () =>
      [...new Set([viewKey, MENU, ...(current?.selectable ?? []).map((v) => v.key)])].filter(
        (k): k is string => Boolean(k),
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

  // The view's read, with exactly the arguments the host shows (it refuses any other).
  // Read again only when the view or its arguments change (not on every read of the screen).
  const readKey = hostShowing ? `${hostShowing.view} ${canonical(hostShowing.args)}` : null;
  const shown = useRef(hostShowing);
  shown.current = hostShowing;
  useEffect(() => {
    const target = shown.current;
    if (!readKey || !target) return;
    let stopped = false;
    const readView = () =>
      call(target.read, target.args).then(
        (answer) => {
          if (!stopped) setData((d) => ({ ...d, [target.view]: answer.data }));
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

  // --- Choosing ----------------------------------------------------------------------------------

  const send = useCallback(
    (view: string, args: Record<string, unknown>) => {
      if (pending.current) clearTimeout(pending.current);
      pending.current = null;
      void call("screen.select", { view, args }).then(
        () => read().then(() => setLocal(null)),
        () => {
          setLocal(null);
          void read();
        },
      );
    },
    [call, read],
  );

  const select = useCallback(
    (view: string, args: Record<string, unknown>) => {
      last.current = { ...last.current, [view]: args };
      try {
        globalThis.localStorage?.setItem(LAST_KEY, JSON.stringify(last.current));
      } catch {
        // A TV without storage opens each view as new.
      }
      setLocal({ view, args });
      if (pending.current) clearTimeout(pending.current);
      // Another view needs the host's answer to draw: at once. The same view moving on: after the
      // presses stop.
      if (view !== viewKey) send(view, args);
      else pending.current = setTimeout(() => send(view, args), SELECT_AFTER_MS);
    },
    [send, viewKey],
  );

  const info: ScreenInfo | null = useMemo(() => {
    if (!current) return null;
    const menu = current.selectable.filter((v) => {
      if (v.key === MENU) return false;
      const component = loaded[v.key];
      return Boolean(
        component && (component.initialArgs?.(placeholder, last.current[v.key] ?? null) ?? {}),
      );
    });
    return {
      name: current.name,
      business: current.business,
      zone: current.zone,
      intervalSeconds: current.settings.intervalSeconds,
      menu,
      home: current.settings.home,
      now,
    };
  }, [current, loaded, now]);

  const open = useCallback(
    (view: string) => {
      const component = loaded[view];
      if (!component || !info) return;
      const args = component.initialArgs?.(info, last.current[view] ?? null) ?? {};
      if (args) select(view, args);
    },
    [loaded, info, select],
  );

  const goHome = useCallback(() => {
    if (!current) return;
    const home = current.settings.home;
    // Back on the home view goes to the menu; on the menu it stays.
    if (home && viewKey !== home.view) select(home.view, home.args);
    else if (viewKey !== MENU) select(MENU, {});
  }, [current, viewKey, select]);

  // --- The remote --------------------------------------------------------------------------------

  const quiet = info ? inQuietHours(current?.settings.idle ?? null, now(), info.zone) : false;
  const [, tickQuiet] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tickQuiet((n) => n + 1), 30_000);
    return () => clearInterval(timer);
  }, []);
  const asleep = quiet && now() - lastKeyAt > AWAKE_MS;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = remoteKeyOf(event.key);
      if (!key) return;
      event.preventDefault();
      // A held OK or Back does it once.
      if (event.repeat && (key === "ok" || key === "back")) return;
      const wasAsleep = asleep;
      setLastKeyAt(now());
      // The first press wakes a sleeping screen, and does nothing else.
      if (wasAsleep) return;
      if (handler.current?.(key)) return;
      if (key === "back") goHome();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [asleep, now, goHome]);

  const onKey = useCallback((h: ((key: RemoteKey) => boolean) | null) => {
    handler.current = h;
  }, []);

  // --- Drawing -----------------------------------------------------------------------------------

  let body: ReactNode;
  if (phase.kind === "pairing") {
    body = (
      <div
        className="flex h-full flex-col items-center justify-center gap-[3rem] text-center"
        data-wall="pairing"
      >
        <p className="text-[2.4rem] text-[var(--wall-muted)]">
          Pair this screen in Screens with the code
        </p>
        <p className={`${WALL_DISPLAY} text-[16rem] tracking-[0.2em]`}>{phase.code}</p>
      </div>
    );
  } else if (phase.kind === "away") {
    body = (
      <div className="flex h-full items-center justify-center" data-wall="away">
        <p className={`${WALL_DISPLAY} text-[5rem] text-[var(--wall-muted)]`}>
          Can't reach the business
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
    const View = loaded[showing.view] as ComponentType<ScreenViewProps> | undefined;
    const viewData = data[showing.view];
    body =
      View && viewData !== undefined ? (
        <View
          key={showing.view}
          data={viewData}
          args={showing.args}
          screen={info}
          select={select}
          open={open}
          onKey={onKey}
          origin={origin}
        />
      ) : null;
  }

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center overflow-hidden ${WALL_THEME}`}
      data-screen-page=""
    >
      <main
        className="relative h-[min(56.25vw,100vh)] w-[min(100vw,177.78vh)] overflow-hidden"
        aria-live="polite"
      >
        {body}
      </main>
    </div>
  );
}

/** For working out which views the menu offers before the page knows the screen. */
const placeholder: ScreenInfo = {
  name: "",
  business: null,
  zone: "UTC",
  intervalSeconds: 15,
  menu: [],
  home: null,
  now: () => Date.now(),
};
