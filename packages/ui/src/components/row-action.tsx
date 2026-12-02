// An item's action in place, on its row (stage 86 Part F, U20, U30): one button, one tap, with
// undo. A move that can be reversed is made at once and undone by its reverse; a final move (an
// order marked sent) is held for a few seconds with "Undo", then made, and sent at once when the
// page hides. A refusal shows on the row. Every word comes in from the caller's message file (U32).
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { FieldError } from "@composable-os/ui/components/field";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

/** How the action is undone. */
export type RowActionUndo =
  /** Made at once; "Undo" runs the reverse move. */
  | { kind: "reverse"; run: () => Promise<void> }
  /** Final: held `seconds` (five by default) with "Undo", then made. Undo means nothing is sent. */
  | { kind: "hold"; seconds?: number };

/** Another way to do it, in the split button's menu ("With tracking…", which opens the sheet). */
export interface RowActionMore {
  label: string;
  onSelect: () => void;
}

/** A held action as a list sees it: its row is drawn pending while it waits. */
export interface HeldAction {
  /** The row's id (the record's). */
  readonly id: string;
  /** When it is made, in milliseconds since the epoch. */
  readonly at: number;
  /** `held` while it waits, `sending` while it is made, `refused` when making it failed. */
  readonly state: "held" | "sending" | "refused";
  /** What it was refused with (`refused` only). */
  readonly error?: unknown;
}

/** Where the page tells that it is hidden: `visibilitychange` to hidden, and `pagehide`. */
export interface PageHide {
  /** Calls `listener` when the page hides; returns what stops it. */
  onHide(listener: () => void): () => void;
}

const browserPageHide: PageHide = {
  onHide(listener) {
    if (typeof document === "undefined" || typeof window === "undefined") return () => {};
    const visibility = () => {
      if (document.visibilityState === "hidden") listener();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", listener);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", listener);
    };
  },
};

/** What a held action tells the one who held it. */
export interface HeldEvents {
  onSettled?: (error: unknown) => void;
  onCancelled?: () => void;
}

/** The page's held actions: each with its own timer, all sent at once when the page hides. */
export interface HeldQueue {
  /**
   * Holds `run` for `seconds`, then makes it. Holding an id already held keeps the first.
   * `onSettled` is told when it was made (`null`) or refused (the error); `onCancelled` when it
   * is taken back.
   */
  hold(id: string, seconds: number, run: () => Promise<void>, events?: HeldEvents): void;
  /** Takes back a held action before it is made (its toast's or its row's Undo): true when it was still held. */
  cancel(id: string): boolean;
  /** Forgets a refused action once its row has shown the refusal and is acted on again. */
  clear(id: string): void;
  /** Makes every held action now (the page is hiding). */
  flush(): Promise<void>;
  /** What is held, sending or refused: a new array only when it changes. */
  list(): readonly HeldAction[];
  subscribe(listener: () => void): () => void;
}

export interface HeldQueueOptions {
  now?: () => number;
  page?: PageHide;
}

/** A queue of held actions. The app has one (`heldActions`); a test makes its own. */
export function createHeldQueue({
  now = Date.now,
  page = browserPageHide,
}: HeldQueueOptions = {}): HeldQueue {
  const entries = new Map<
    string,
    HeldAction & {
      timer?: ReturnType<typeof setTimeout>;
      run: () => Promise<void>;
      events?: HeldEvents;
    }
  >();
  const listeners = new Set<() => void>();
  let snapshot: readonly HeldAction[] = [];
  let stopHide: (() => void) | null = null;

  const changed = () => {
    snapshot = [...entries.values()].map(({ id, at, state, error }) =>
      state === "refused" ? { id, at, state, error } : { id, at, state },
    );
    // Listen for the page hiding only while something is held.
    const holding = [...entries.values()].some((e) => e.state === "held");
    if (holding && !stopHide) stopHide = page.onHide(() => void queue.flush());
    if (!holding && stopHide) {
      stopHide();
      stopHide = null;
    }
    for (const listener of listeners) listener();
  };

  const send = async (id: string) => {
    const entry = entries.get(id);
    if (entry?.state !== "held") return;
    clearTimeout(entry.timer);
    entries.set(id, { ...entry, state: "sending", timer: undefined });
    changed();
    try {
      await entry.run();
      entries.delete(id);
      changed();
      entry.events?.onSettled?.(null);
    } catch (error) {
      entries.set(id, { ...entry, state: "refused", error, timer: undefined });
      changed();
      entry.events?.onSettled?.(error);
    }
  };

  const queue: HeldQueue = {
    hold(id, seconds, run, events) {
      const existing = entries.get(id);
      if (existing && existing.state !== "refused") return;
      const at = now() + seconds * 1000;
      const timer = setTimeout(() => void send(id), seconds * 1000);
      entries.set(id, { id, at, state: "held", timer, run, events });
      changed();
    },
    cancel(id) {
      const entry = entries.get(id);
      if (entry?.state !== "held") return false;
      clearTimeout(entry.timer);
      entries.delete(id);
      changed();
      entry.events?.onCancelled?.();
      return true;
    },
    clear(id) {
      if (entries.get(id)?.state !== "refused") return;
      entries.delete(id);
      changed();
    },
    async flush() {
      const held = [...entries.values()].filter((e) => e.state === "held").map((e) => e.id);
      await Promise.all(held.map(send));
    },
    list: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return queue;
}

/** The page's one queue: a held action outlives its row (a list that refreshes, a page left). */
export const heldActions: HeldQueue = createHeldQueue();

const noHeld: readonly HeldAction[] = [];

/** Every held action, for a list that draws its pending rows. */
export function useHeldActions(queue: HeldQueue = heldActions): readonly HeldAction[] {
  return useSyncExternalStore(queue.subscribe, queue.list, () => noHeld);
}

/** One row's held action, if it has one: draw the row struck through while it is `held`. */
export function useHeldAction(id: string, queue: HeldQueue = heldActions): HeldAction | undefined {
  return useHeldActions(queue).find((held) => held.id === id);
}

/** Whole seconds until a held action is made, at least 0, for "Sending in 4s". */
export function secondsLeft(held: Pick<HeldAction, "at">, now = Date.now()): number {
  return Math.max(0, Math.ceil((held.at - now) / 1000));
}

/** What says an action was made: the app's toast. Returns what takes it away. */
export interface RowActionNotice {
  show(message: string, undo: { label: string; run: () => void } | null, ms?: number): () => void;
}

const toastNotice: RowActionNotice = {
  show(message, undo, ms) {
    const id = toast(message, {
      ...(ms !== undefined ? { duration: ms } : {}),
      ...(undo ? { action: { label: undo.label, onClick: undo.run } } : {}),
    });
    return () => toast.dismiss(id);
  },
};

export interface ActOptions {
  id: string;
  onAct: () => Promise<void>;
  undo?: RowActionUndo;
  /** Said once it is made, or while it is held: "Order #1039 marked sent". */
  done: string;
  undoLabel: string;
  /** Said once it is undone: "Order #1039 not sent". Nothing is said when left out. */
  undone?: string;
  queue?: HeldQueue;
  notice?: RowActionNotice;
  /** An undo that failed, or a held action refused once its row has gone. */
  onRefused?: (error: unknown) => void;
}

/**
 * Does a row's action: makes it now (with its reverse as "Undo", or none), or holds it. Throws
 * what `onAct` throws when it is made now; a held one's refusal is on its `HeldAction`.
 */
export async function act({
  id,
  onAct,
  undo,
  done,
  undoLabel,
  undone,
  queue = heldActions,
  notice = toastNotice,
  onRefused,
}: ActOptions): Promise<void> {
  const sayUndone = () => {
    if (undone) notice.show(undone, null);
  };
  if (undo?.kind === "hold") {
    const seconds = undo.seconds ?? 5;
    let dismiss = () => {};
    queue.hold(id, seconds, onAct, {
      onSettled: (error) => {
        dismiss();
        if (error) onRefused?.(error);
      },
      onCancelled: () => {
        dismiss();
        sayUndone();
      },
    });
    dismiss = notice.show(done, { label: undoLabel, run: () => queue.cancel(id) }, seconds * 1000);
    return;
  }
  await onAct();
  if (undo?.kind === "reverse") {
    notice.show(done, {
      label: undoLabel,
      run: () => {
        undo.run().then(sayUndone, (error: unknown) => onRefused?.(error));
      },
    });
  } else notice.show(done, null);
}

export interface RowActionProps {
  /** The row's id (the record's): what a held action is known by. */
  id: string;
  /** The button's words: "Mark sent". */
  label: string;
  /** Makes the action. Throw to refuse: the row shows `refusal(error)`. */
  onAct: () => Promise<void>;
  /** How it is undone; left out, it is made at once with nothing to undo. */
  undo?: RowActionUndo;
  /** Said in the toast once it is made, or while held: "Order #1039 marked sent". */
  done: string;
  /** "Undo". */
  undoLabel: string;
  /** Said once it is undone: "Order #1039 not sent". */
  undone?: string;
  /** The words on a held row: `(seconds) => "Sending in 4s"`. */
  pending: (seconds: number) => string;
  /** The words of a refusal, from the message file (the error's `key` and `params`). */
  refusal: (error: unknown) => string;
  /** Other ways to do it: a split button whose menu holds them. */
  more?: readonly RowActionMore[];
  /** The menu button's name for a screen reader: "More ways to mark sent". */
  moreLabel?: string;
  variant?: "default" | "outline" | "secondary";
  disabled?: boolean;
  className?: string;
  /** The queue it holds in (the page's own by default). */
  queue?: HeldQueue;
  notice?: RowActionNotice;
}

/** A row's action in place, drawn at the row's end: its button, or "Sending in 4s" while held. */
export function RowAction({
  id,
  label,
  onAct,
  undo,
  done,
  undoLabel,
  undone,
  pending,
  refusal,
  more,
  moreLabel,
  variant = "outline",
  disabled = false,
  className,
  queue = heldActions,
  notice,
}: RowActionProps) {
  const held = useHeldAction(id, queue);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [now, setNow] = useState(() => Date.now());

  // The countdown on a held row, once a second.
  const waiting = held?.state === "held";
  useEffect(() => {
    if (!waiting) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  const refused = held?.state === "refused" ? held.error : error;

  const run = async () => {
    setError(null);
    queue.clear(id);
    setBusy(true);
    try {
      await act({
        id,
        onAct,
        undo,
        done,
        undoLabel,
        undone,
        queue,
        notice,
        onRefused: setError,
      });
    } catch (caught) {
      setError(caught);
    } finally {
      setBusy(false);
    }
  };

  // 44px on a phone (U10, D4); the size of the row's words on a laptop.
  const tap = "max-sm:h-11 max-sm:min-w-11";

  if (held && held.state !== "refused") {
    return (
      <div className={cn("flex items-center justify-end gap-2", className)}>
        <Badge variant="secondary" className="font-normal text-muted-foreground">
          {pending(secondsLeft(held, now))}
        </Badge>
        {held.state === "held" && (
          <Button variant="ghost" size="sm" className={tap} onClick={() => queue.cancel(id)}>
            {undoLabel}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col items-end gap-1", className)}>
      <div className="flex items-center">
        <Button
          variant={variant}
          size="sm"
          className={cn(tap, more?.length && "rounded-r-none")}
          disabled={disabled || busy}
          aria-busy={busy || undefined}
          onClick={() => void run()}
        >
          {label}
        </Button>
        {more?.length ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant={variant}
                size="icon-sm"
                className={cn(tap, "rounded-l-none border-l-0")}
                disabled={disabled || busy}
                aria-label={moreLabel ?? label}
              >
                <ChevronDownIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {more.map((item) => (
                <DropdownMenuItem
                  key={item.label}
                  className="max-sm:min-h-11"
                  onSelect={item.onSelect}
                >
                  {item.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      {refused ? <FieldError className="text-right">{refusal(refused)}</FieldError> : null}
    </div>
  );
}
