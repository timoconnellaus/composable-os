// The Add box as one hook (stage 100): where the next add goes, the add itself, Undo on the row of
// what was added, and the keys (⌘K to open, ⌘Z to undo). Every screen that writes a session uses
// it: a class program's builder and the library's editor today. Nothing here knows whose program
// the session is in: the screen keeps its own undo steps and says how one is written and taken
// back, and whether sets are written without loads.

import {
  type Added,
  addInto,
  addsKept,
  type Block,
  blankBlock,
  blockOfCard,
  changeWords,
  editorKey,
  type Layout,
  MAX_SESSION_BLOCKS,
  markedFromLibrary,
  removeBlocks,
  type Session,
  withAdded,
  withoutAdded,
  withoutMark,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { type RefObject, useEffect, useRef, useState } from "react";
import type { ToAdd } from "./add-palette.tsx";
import { cardFor } from "./class-session.tsx";

/** One add still on its row's Undo: where its blocks are, and the undo step that put them in. */
export interface AddMade extends Added {
  step: number;
  name: string;
}

/** What the screen around the Add box gives it. */
export interface AddBoxHost {
  /** The screen's element: the Add box, the places to add and the rows are found in it. */
  root: RefObject<HTMLElement | null>;
  /** The session being written; null when none is open. */
  session: Session | null;
  /** The program around it and others of its kind: an exercise takes the sets it was last given. */
  layout: Layout;
  others?: readonly Layout[];
  /** Sets are written without their loads (a class program's, ADR 1300). */
  noLoads: boolean;
  /** Whether the box opens here (⌘K). */
  enabled: boolean;
  /** The undo steps there are now. */
  steps: number;
  /** Writes the session as one undo step named by `label`; answers the steps there are then. */
  write: (next: Session, label: string) => number;
  /** Takes the last step back; answers the session's blocks after it, null when there was none. */
  undo: () => readonly Block[] | null;
  /** Does the step taken back again, where the screen has that. */
  redo?: () => void;
  /** Something to tell the person: read out, and shown as well when `show`. */
  say?: (words: string, show: boolean) => void;
  /** The box as it starts (a picture of the screen with it open). */
  start?: { query?: string | undefined };
}

export function useAddBox(host: AddBoxHost) {
  /** Where the next add goes: before the block at this place. */
  const [at, setAt] = useState<number | null>(null);
  const [adding, setAdding] = useState(host.start?.query !== undefined);
  const [query, setQuery] = useState(host.start?.query ?? "");
  /** What was added and can still be taken out on its row. */
  const [adds, setAdds] = useState<AddMade[]>([]);
  /** The blocks just added, lit for a moment. */
  const [lit, setLit] = useState<number[]>([]);
  const { root, session } = host;
  const count = session?.blocks.length ?? 0;

  const focusSearch = () =>
    root.current?.querySelector<HTMLInputElement>("[data-palette] input")?.focus();
  /** The place's own button, so the keys carry on from where the last one went. */
  const restOn = (i: number) =>
    requestAnimationFrame(() =>
      root.current
        ?.querySelector<HTMLElement>(`[data-gap="${i}"] button`)
        ?.focus({ preventScroll: true }),
    );

  const open = (i: number) => {
    // The box opened afresh: what was added before is no longer taken out on its row.
    if (!adding) {
      setQuery("");
      setAdds([]);
    }
    setAt(Math.min(i, count));
    setAdding(true);
    // Already open: the press took the cursor out of its field.
    focusSearch();
  };
  const close = () => setAdding(false);
  /** Another session is open: nothing is half added there. */
  const reset = () => {
    setAdding(false);
    setAdds([]);
    setLit([]);
    setAt(null);
  };

  /** The session was changed some other way: an add stays on its row until its own block is. */
  const edited = (before: readonly Block[], after: readonly Block[]) => {
    setAdds(addsKept(adds, before, after));
    setLit([]);
  };

  const undo = () => {
    const before = session?.blocks ?? [];
    const steps = host.steps;
    const after = host.undo();
    if (!after) return;
    // The step taken back was an add: its row's Undo goes with it, and the next add goes there.
    const last = adds.find((a) => a.step === steps);
    setAdds(last ? withoutAdded(adds, last) : addsKept(adds, before, after));
    if (last) setAt(last.at);
    setLit([]);
  };
  const redo = () => {
    if (!host.redo) return;
    setAdds([]);
    host.redo();
  };

  const add = (found: ToAdd, more: boolean) => {
    if (!session) return;
    const blocks =
      found.kind === "blank"
        ? [blankBlock(found.name)]
        : found.kind === "exercise"
          ? [
              blockOfCard(
                cardFor(
                  host.layout,
                  {
                    id: found.exercise.id,
                    name: found.exercise.name,
                    facts: "",
                    type: null,
                    measure: found.exercise.measure,
                  },
                  host.others ?? [],
                ),
              ),
            ]
          : // The library's blocks say so from here on; another program's keep no mark of it.
            found.library
            ? markedFromLibrary(found.blocks)
            : withoutMark(found.blocks);
    // A library item with no blocks adds nothing, and records no add.
    if (!blocks.length) return;
    const put = addInto(session, at ?? count, blocks, host.noLoads);
    if (!put) {
      host.say?.(t("gym.programs.palette.full", { max: MAX_SESSION_BLOCKS }), true);
      return;
    }
    const step = host.write(put.session, changeWords.added(found.name));
    setAdds(withAdded(adds, { at: put.at, count: put.count, step, name: found.name }));
    setLit(Array.from({ length: put.count }, (_, i) => put.at + i));
    setAt(put.at + put.count);
    setQuery("");
    // Some of a session did not fit: the person is told how much of it went in.
    if (put.left)
      host.say?.(
        t("gym.programs.palette.cut", {
          count: put.count,
          total: put.count + put.left,
          max: MAX_SESSION_BLOCKS,
        }),
        true,
      );
    else host.say?.(changeWords.added(found.name), false);
    if (!more) {
      setAdding(false);
      restOn(put.at + put.count);
    } else if (typeof matchMedia === "function" && matchMedia("(pointer: fine)").matches)
      // On a phone this would bring the keyboard back up over the program.
      focusSearch();
  };

  /** Takes out everything one add put in. */
  const undoAdd = (made: AddMade) => {
    if (!session) return;
    // The last thing done: it is undone, and ⌘Z has nothing of it left to take back.
    if (made.step === host.steps) undo();
    else {
      host.write(removeBlocks(session, made.at, made.count), changeWords.removed(made.name));
      setAdds(withoutAdded(adds, made));
      setLit([]);
      setAt(made.at);
    }
    if (!adding) restOn(made.at);
  };
  /** The Undo of the row of block `b`, when an add put it there. */
  const undoOn = (b: number) => {
    const made = adds.find((a) => a.at === b);
    return made ? () => undoAdd(made) : null;
  };

  useEffect(() => {
    if (!lit.length) return undefined;
    const done = setTimeout(() => setLit([]), 2400);
    return () => clearTimeout(done);
  }, [lit]);
  // A press anywhere but the Add box, an Undo and the places to add closes it.
  useEffect(() => {
    if (!adding) return undefined;
    const away = (e: MouseEvent) => {
      if ((e.target as Element).closest?.("[data-palette], [data-undo], [data-gap]")) return;
      setAdding(false);
    };
    document.addEventListener("click", away, true);
    return () => document.removeEventListener("click", away, true);
  }, [adding]);
  const keys = useRef({ undo, redo, open, at, count, enabled: host.enabled });
  keys.current = { undo, redo, open, at, count, enabled: host.enabled };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const now = keys.current;
      const target = e.target as HTMLElement | null;
      // Typing in a field undoes its own typing; the Add box's empty field has none to undo.
      const field = target?.closest?.("input, textarea, [contenteditable=true]");
      const action = editorKey({
        key: e.key,
        command: e.metaKey || e.ctrlKey,
        shift: e.shiftKey,
        overlay: Boolean(document.querySelector("[role=dialog], [role=menu]")),
        enabled: now.enabled,
        inField: Boolean(field),
        emptySearch: Boolean(
          field instanceof HTMLInputElement && !field.value && field.closest("[data-palette]"),
        ),
      });
      if (!action) return;
      e.preventDefault();
      if (action === "open") now.open(now.at ?? now.count);
      else if (action === "redo") now.redo();
      else now.undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return {
    at,
    setAt,
    adding,
    query,
    setQuery,
    adds,
    lit,
    open,
    close,
    reset,
    edited,
    add,
    undo,
    redo,
    undoOn,
    restOn,
  };
}
