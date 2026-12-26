// Messages on their way (stage 159): one is drawn in its place the moment it is sent, marked until
// the host has it, and kept on the phone meanwhile (the typed client's outbox). With no signal it
// waits and goes by itself; one the host turned down stays with the reason until it is taken off.
import { type ChatOutbox, type ChatToSend, chatKey } from "@composable-os/client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** One of the person's own that the chat as read does not hold yet. */
export interface KeptMessage extends ChatToSend {
  key: string;
  at: string;
  /** `sent`: the host has it and the next read shows it. */
  state: "sending" | "waiting" | "refused" | "sent";
  /** The host's words, for one it turned down. */
  said: string | null;
}

/** A failure to keep or send is not the screen's to raise: the message stays, marked. */
const quiet = () => undefined;

export function useKeptMessages({
  outbox,
  kind,
  chat,
  has,
  read,
  onSent,
}: {
  outbox: ChatOutbox;
  /** Which kind of chat it is: what the outbox sends it with. */
  kind: string;
  chat: string;
  /** The keys of the person's own messages the chat as read holds. */
  has: ReadonlySet<string>;
  /** The chat as last read: each new answer means there is signal, so what waits is sent. */
  read: unknown;
  /** Something went: read the chat again. */
  onSent: () => void;
}): {
  kept: KeptMessage[];
  send: (message: Omit<ChatToSend, "chat">) => Promise<void>;
  dismiss: (key: string) => void;
  /** Tries what waits now. */
  again: () => void;
} {
  const entries = useSyncExternalStore(outbox.subscribe, outbox.entries, outbox.entries);
  const [going, setGoing] = useState(false);
  /** Sent from here and not read back yet, so none is gone from the screen in between. */
  const [mine, setMine] = useState<readonly (ChatToSend & { key: string; at: string })[]>([]);
  const sent = useRef(onSent);
  sent.current = onSent;

  const again = useCallback(() => {
    const waiting = outbox.entries().filter((entry) => entry.refusal === null).length;
    if (!waiting) return;
    setGoing(true);
    void outbox
      .flush()
      .catch(quiet)
      .then(() => {
        setGoing(false);
        const left = outbox.entries().filter((entry) => entry.refusal === null).length;
        if (left < waiting) sent.current();
      });
  }, [outbox]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: each new answer is a new try.
  useEffect(() => {
    void outbox.ready().then(again, quiet);
  }, [outbox, again, read]);

  const here = entries.filter((entry) => entry.kind === kind && entry.input.chat === chat);
  const waiting = new Set(here.map((entry) => entry.id));
  const kept: KeptMessage[] = [
    ...mine
      .filter((one) => one.chat === chat && !has.has(one.key) && !waiting.has(one.key))
      .map((one) => ({ ...one, state: "sent" as const, said: null })),
    ...here
      .filter((entry) => !has.has(entry.id))
      .map((entry) => ({
        ...entry.input,
        key: entry.id,
        at: entry.at,
        state:
          entry.refusal !== null
            ? ("refused" as const)
            : going
              ? ("sending" as const)
              : ("waiting" as const),
        said: entry.refusal,
      })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return {
    kept,
    async send(message) {
      const key = chatKey();
      const input = { ...message, chat };
      const written = await outbox.add(kind, input, key);
      setMine((all) => [...all, { ...input, key, at: written.at }]);
      again();
    },
    dismiss(key) {
      setMine((all) => all.filter((one) => one.key !== key));
      void outbox.dismiss(key).catch(quiet);
    },
    again,
  };
}
