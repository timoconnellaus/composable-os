// Counts kept on the phone (stage 105 step 5): what a counting screen shows and does when the app
// gives it somewhere to keep them. A count is stored at once and drawn as counted, marked "Not
// sent yet"; it is sent when the host can be reached; the stocktake as the host last answered it
// is kept too, so the screen opens with no signal. Without `kept` a count goes straight to the
// host, as before. Which count is kept and which refused is the host's to say when it arrives.

import {
  type CountOutbox,
  countsWaiting,
  forgetOpenStocktake,
  type KeptCount,
  noSignal,
  rememberedStocktake,
  rememberStocktake,
  type StocktakeDetail,
  withKeptCounts,
} from "@composable-os/pack-stockkeeping/client";
import { useEffect, useState, useSyncExternalStore } from "react";

type Take = StocktakeDetail;

/** Somewhere to keep text on the phone (AsyncStorage's shape). */
interface Storage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
}

/** What an app gives a counting screen so counts survive poor signal. */
export interface KeptCounts {
  outbox: CountOutbox;
  storage: Storage;
}

const NOTHING: readonly never[] = [];
const NO_OUTBOX = { subscribe: () => () => {}, entries: () => NOTHING };

/** A failure to keep or send something is not the screen's to raise: the count stays kept. */
const quiet = () => undefined;

/**
 * A read that still answers with no signal: the host's answer is kept on the phone as it arrives
 * (under `name`), and shown again when the host cannot be reached. A refusal is never papered
 * over: only a call that did not reach the host falls back to the phone's copy. `list` names the
 * list the answer carries; a kept answer without it is not this screen's and is not shown.
 */
export function useRemembered<T extends object>(
  kept: KeptCounts | undefined,
  name: string,
  list: keyof T & string,
  read: { data?: T | undefined; error: unknown },
): { data: T | undefined; offline: boolean } {
  const storage = kept?.storage;
  const [remembered, setRemembered] = useState<{ key: string; data: T } | null>(null);
  const answered = read.data;
  const key = `read.${name}`;
  useEffect(() => {
    if (!storage) return;
    if (answered !== undefined) {
      void Promise.resolve()
        .then(() => storage.setItem(key, JSON.stringify(answered)))
        .catch(quiet);
      return;
    }
    let live = true;
    void (async () => {
      try {
        const text = await storage.getItem(key);
        const found: unknown = text ? JSON.parse(text) : null;
        if (!live || !found || typeof found !== "object") return;
        if (Array.isArray((found as Record<string, unknown>)[list])) {
          setRemembered({ key, data: found as T });
        }
      } catch {
        // Nothing kept, or not this screen's: there is nothing to show.
      }
    })();
    return () => {
      live = false;
    };
  }, [storage, answered, key, list]);
  if (answered !== undefined) return { data: answered, offline: false };
  const mine = storage && remembered?.key === key ? remembered.data : undefined;
  return noSignal(read.error)
    ? { data: mine, offline: mine !== undefined }
    : { data: undefined, offline: false };
}

/** One count entered on the keypad. */
export interface Entered {
  partId: string;
  counted: number;
  countId: string;
  name: string | null;
  unit: string | null;
}

export function useKeptCounts({
  kept,
  read,
  at,
  send,
}: {
  kept: KeptCounts | undefined;
  /** The screen's read of the stocktake: the host's answer, its failure, and reading it again. */
  read: { data: StocktakeDetail | null | undefined; error: unknown; refetch?: () => unknown };
  /** Which stocktake the phone may have kept: by its id, or the one open at a place. */
  at: { stocktakeId: string } | { placeId: string };
  /** Sends a count straight to the host, when nothing is kept on the phone. */
  send: (count: Omit<KeptCount, "name" | "unit" | "countedAt">) => Promise<unknown>;
}) {
  const outbox = kept?.outbox;
  const storage = kept?.storage;
  const entries = useSyncExternalStore(
    (outbox ?? NO_OUTBOX).subscribe,
    (outbox ?? NO_OUTBOX).entries,
  );
  const [remembered, setRemembered] = useState<{ key: string; take: Take } | null>(null);
  // Three answers, kept apart: a stocktake, none (null: the host says there is none), and no
  // answer yet (undefined: still reading, or the read failed).
  const answered = read.data;
  const key = "stocktakeId" in at ? `t:${at.stocktakeId}` : `p:${at.placeId}`;

  // The host's answer is kept as it arrives; with none, the phone's own copy is read.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `at` is compared by its words (key).
  useEffect(() => {
    if (!storage) return;
    if (answered) {
      void rememberStocktake(storage, answered).catch(quiet);
      return;
    }
    if (answered === null) {
      // The host says this place has no stocktake open: the phone's copy is out of date.
      if ("placeId" in at) void forgetOpenStocktake(storage, at.placeId).catch(quiet);
      setRemembered(null);
      return;
    }
    let live = true;
    void rememberedStocktake(storage, at).then((found) => {
      if (live) setRemembered(found ? { key, take: found } : null);
    });
    return () => {
      live = false;
    };
  }, [storage, answered, key]);

  // What waited from before is sent as the screen opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each outbox.
  useEffect(() => {
    if (outbox) void outbox.flush().then(() => read.refetch?.(), quiet);
  }, [outbox]);

  // The phone's copy stands in only when the host could not be reached: never while the read is
  // still under way, never over a refusal, and never over the host's own answer of none.
  const offline = answered === undefined && noSignal(read.error);
  const mine = storage && remembered?.key === key ? remembered.take : null;
  const base = answered ?? (offline ? mine : null);
  const shown = base ? withKeptCounts(base, entries) : null;

  async function save(entered: Entered, stocktakeId: string) {
    const { name, unit, ...count } = entered;
    if (!outbox) {
      await send({ stocktakeId, ...count });
      void read.refetch?.();
      return;
    }
    await outbox.add(
      "count",
      { stocktakeId, ...count, countedAt: new Date().toISOString(), name, unit },
      entered.countId,
    );
    void outbox.flush().then(() => read.refetch?.(), quiet);
  }

  return {
    /** The stocktake to draw, kept counts included; null while there is none to draw. */
    detail: shown?.detail ?? null,
    notSent: shown?.notSent ?? new Set<string>(),
    refused: shown?.refused ?? [],
    /** The stocktake drawn is the phone's copy: the host could not be reached. */
    offline: offline && base !== null,
    save,
    dismiss: (id: string) => void outbox?.dismiss(id).catch(quiet),
    /** Tries to send what waits; answers how many counts still wait. */
    async flush(stocktakeId: string) {
      if (!outbox) return 0;
      await outbox.flush();
      return countsWaiting(outbox.entries(), stocktakeId);
    },
  };
}
