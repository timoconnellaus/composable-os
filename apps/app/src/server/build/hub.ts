// The builder chats of one process (stage 72 step 3), bound as BUILDER: what the business's one
// builder chat (chat.ts) keeps in memory now that the chat itself is rows. Per client scope: the
// turn this process is running, and the messages waiting for it. A restart (a deploy) loses both;
// the turn it cut off shows as interrupted, and a waiting message is gone, as it was when the
// Durable Object was evicted.
import type { AssistantEvent } from "@composable-os/core";
import type { Pointed } from "../../lib/point.ts";
import type { CurrentEnvironment } from "../assistant/hub.ts";

/** One line of a reply's checklist: a change its turn recorded. */
export interface ChecklistLine {
  change: string;
  words: string;
  label: string;
}

export interface BuildTurnRequest {
  userId: string;
  text: string;
  /** What the person is looking at (Build's page context): rides in the turn's tail. */
  context?: string | undefined;
  /** What they pointed at in the preview (step 6): its names ride in the turn's tail. */
  pointed?: Pointed[] | undefined;
}

export interface BuildRunningTurn {
  turn: number;
  userSeq: number;
  by: { id: string; name: string };
  events: AssistantEvent[];
  listeners: Set<(event: AssistantEvent) => void>;
  abort: AbortController;
  done: Promise<void>;
  checklist: ChecklistLine[];
}

export interface BuildWaiting {
  request: BuildTurnRequest;
  by: { id: string; name: string };
}

/** A business's builder chat, as this process holds it. */
export interface BuildEntry {
  running: BuildRunningTurn | null;
  waiting: BuildWaiting[];
}

export interface BuilderHub {
  /** The business's chat, by its client scope (made on first use). */
  entry(scope: string): BuildEntry;
  /** Given by the host (src/node/host.ts); absent, a scope's environment never changes. */
  readonly current?: CurrentEnvironment | undefined;
}

/** The process's builder chats. */
export function createBuilderHub(options: { current?: CurrentEnvironment } = {}): BuilderHub {
  const entries = new Map<string, BuildEntry>();
  return {
    current: options.current,
    entry(scope) {
      let found = entries.get(scope);
      if (!found) {
        found = { running: null, waiting: [] };
        entries.set(scope, found);
      }
      return found;
    },
  };
}
