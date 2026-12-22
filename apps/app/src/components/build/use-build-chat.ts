// The business's one builder chat on the Build page (stage 87, ADR 1090): read from the builder
// chat's rows (/api/build/chat, stage 72 step 3), a message sent to it as a turn whose events stream back, and the
// chat read again every few seconds while nobody here is building, so a message another admin sent
// (and the changes their turn recorded) shows here too. What the person pointed at in the preview
// goes with the message as names (step 6), for the turn's tail.
import type { AssistantEvent } from "@composable-os/core/client";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Pointed } from "#/lib/point";
import { invalidateOps } from "#/lib/query";
import { problemOf, readStream } from "#/lib/sse";
import type { BuildChatState } from "#/server/build/chat";

/** How often the chat is read again while no turn of ours is streaming. */
const POLL_MS = 4_000;

export interface LiveTurn {
  text: string;
  pointed: readonly Pointed[];
  reply: string;
  working: boolean;
}

export function useBuildChat() {
  const client = useQueryClient();
  const [state, setState] = useState<BuildChatState | null>(null);
  const [live, setLive] = useState<LiveTurn | null>(null);
  const [error, setError] = useState<string | null>(null);
  const streaming = useRef(false);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/build/chat", { cache: "no-store" });
    if (!response.ok) {
      setError(await problemOf(response, "The builder"));
      return;
    }
    setState((await response.json()) as BuildChatState);
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (!streaming.current && document.visibilityState === "visible") {
        void refresh();
        void invalidateOps(client, "build.");
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh, client]);

  const onEvent = useCallback(
    (event: AssistantEvent) => {
      if (event.type === "text") {
        setLive((t) => (t ? { ...t, reply: t.reply + event.delta } : t));
      }
      if (event.type === "tool-result") void invalidateOps(client, "build.");
      if (event.type === "error") setError(event.message);
    },
    [client],
  );

  const send = useCallback(
    async (text: string, pointed: readonly Pointed[] = []) => {
      setError(null);
      streaming.current = true;
      setLive({ text, pointed, reply: "", working: true });
      try {
        const response = await fetch("/api/build/turn", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(pointed.length ? { text, pointed } : { text }),
        });
        if (!response.ok) {
          setError(await problemOf(response, "The builder"));
          return;
        }
        // 202: someone else is building; the message waits for their turn to finish.
        if (response.status === 202) return;
        await readStream(response, onEvent);
      } catch (caught) {
        setError(String(caught));
      } finally {
        streaming.current = false;
        await refresh();
        setLive(null);
        await invalidateOps(client, "build.");
      }
    },
    [onEvent, refresh, client],
  );

  const stop = useCallback(async () => {
    await fetch("/api/build/chat/stop", { method: "POST" });
  }, []);

  return { state, live, error, send, stop, refresh };
}
