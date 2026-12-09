// A screen's page, the TV on the wall (stage 83 step 4, ADR 1032), on the desk origin only. A TV
// with no credential asks to be paired and shows its code; an admin types it with a name
// (`screen.pair`); the page's next check makes this browser that screen (its credential in an
// HttpOnly cookie this page never sees). Once paired it reads what it shows (`screen.current`).
// The views' own blocks, the live socket and the remote come with the Screens pack's TV block
// (step 5); until then this page names the view and reads again every 15 seconds.
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { deskCall, deskRule } from "#/lib/desk-api";

export const Route = createFileRoute("/screen")({
  ssr: false,
  head: () => ({ meta: [{ title: "Screen" }, { name: "robots", content: "noindex" }] }),
  component: ScreenPage,
});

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
