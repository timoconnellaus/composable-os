// A screen's page, the TV on the wall (stage 83 step 4, ADR 1032), on the desk origin only. A TV
// with no credential asks to be paired and shows its code; an admin types it with a name
// (`screen.pair`); the page's next check makes this browser that screen (its credential in an
// HttpOnly cookie this page never sees). Once paired it reads what it shows (`screen.current`).
//
// Stage 83 step 5: the page a pack declares (`screenPage`, Signage's TV page) draws the screen: the
// views' own blocks, the screen's live socket (the desk origin's /live) and the remote. This route
// finds it in the build (virtual:cos-screen-views), naming no pack, and hands it the desk's calls,
// the socket and the views. A build with no screen page keeps the bare page below, which names the
// view and reads again every 15 seconds.
import { SCREEN_PAGE, SCREEN_VIEWS } from "virtual:cos-screen-views";
import { createLive, type LiveAnswer, type LiveHub } from "@composable-os/client";
import { createFileRoute } from "@tanstack/react-router";
import { type ComponentType, useCallback, useEffect, useMemo, useState } from "react";
import { deskCall, deskCallLive, deskRule } from "#/lib/desk-api";

export const Route = createFileRoute("/screen")({
  ssr: false,
  head: () => ({ meta: [{ title: "Screen" }, { name: "robots", content: "noindex" }] }),
  component: Screen,
});

/** What the pack's page is given (its `ScreenPageProps`). */
interface PageProps {
  call: <T>(name: string, input?: unknown) => Promise<{ data: T; live: LiveAnswer | null }>;
  live: LiveHub | null;
  views: typeof SCREEN_VIEWS;
  origin: string;
}

/** The screen's live socket, on this origin. */
function useScreenLive(): LiveHub | null {
  const hub = useMemo(() => {
    if (typeof window === "undefined" || typeof WebSocket === "undefined") return null;
    const scheme = window.location.protocol === "https:" ? "wss" : "ws";
    return createLive({ url: `${scheme}://${window.location.host}/live` });
  }, []);
  useEffect(() => () => hub?.close(), [hub]);
  return hub;
}

function Screen() {
  const [Page, setPage] = useState<ComponentType<PageProps> | null>(null);
  const [bare, setBare] = useState(!SCREEN_PAGE);
  const live = useScreenLive();
  useEffect(() => {
    if (!SCREEN_PAGE) return;
    let stopped = false;
    SCREEN_PAGE()
      .then((component) => {
        if (stopped) return;
        if (typeof component === "function") setPage(() => component as ComponentType<PageProps>);
        else setBare(true);
      })
      .catch(() => {
        if (!stopped) setBare(true);
      });
    return () => {
      stopped = true;
    };
  }, []);
  if (bare) return <ScreenPage />;
  if (!Page) return null;
  return (
    <Page call={deskCallLive} live={live} views={SCREEN_VIEWS} origin={window.location.origin} />
  );
}

interface Current {
  name: string;
  showing: { view: string; label: string } | null;
}

type State =
  | { kind: "loading" }
  | { kind: "pairing"; code: string; expiresAt: string }
  | { kind: "paired"; current: Current }
  | { kind: "away" };

/** How often an unpaired TV checks whether its code was typed. */
const PAIR_POLL_MS = 5_000;
/** How often a paired TV reads what it shows (the live socket comes with step 5). */
const READ_MS = 15_000;

function ScreenPage() {
  const [state, setState] = useState<State>({ kind: "loading" });

  const read = useCallback(async (): Promise<boolean> => {
    try {
      const current = await deskCall<Current>("screen.current");
      setState({ kind: "paired", current });
      return true;
    } catch (error) {
      if (deskRule(error) === "device_not_enrolled" || deskRule(error) === "device_lapsed") {
        return false;
      }
      setState((s) => (s.kind === "paired" ? s : { kind: "away" }));
      return true;
    }
  }, []);

  const pair = useCallback(async () => {
    try {
      const poll = await deskCall<{ state: string }>("screen.pairPoll");
      if (poll.state === "paired") return read();
      if (poll.state === "waiting") return true;
      const started = await deskCall<{ code: string; expiresAt: string }>("screen.pairStart");
      setState({ kind: "pairing", code: started.code, expiresAt: started.expiresAt });
      return true;
    } catch {
      setState({ kind: "away" });
      return true;
    }
  }, [read]);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const paired = await read();
      if (!paired) await pair();
      if (!stopped) timer = setTimeout(tick, paired ? READ_MS : PAIR_POLL_MS);
    };
    void tick();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [read, pair]);

  return (
    <main className="flex min-h-svh w-full flex-col items-center justify-center gap-8 p-12 text-center">
      {state.kind === "pairing" ? (
        <section className="grid gap-6" aria-live="polite">
          <h1 className="text-4xl font-semibold">Pair this screen</h1>
          <p className="font-mono text-8xl tracking-[0.3em]">{state.code}</p>
          <p className="text-2xl text-muted-foreground">
            An admin types this code to pair the screen. It works once, for 10 minutes.
          </p>
        </section>
      ) : state.kind === "paired" ? (
        <section className="grid gap-4" aria-live="polite">
          <h1 className="text-4xl font-semibold">{state.current.name}</h1>
          <p className="text-2xl text-muted-foreground">
            {state.current.showing ? state.current.showing.label : "Nothing is on this screen yet."}
          </p>
        </section>
      ) : state.kind === "away" ? (
        <p className="text-2xl text-muted-foreground">
          We could not reach the business just now. Trying again.
        </p>
      ) : null}
    </main>
  );
}
