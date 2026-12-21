// The class program builder (stage 93 step 21, ADR 1300; gym.figcraft, Programs page, "Class
// builder"): the session screen of a class program, an Editor (docs/screen-standards.md). Its
// header names the week and session, says whether the working copy is saved, and holds undo, redo,
// the reorder view (⇅), Publish with its count of changes, the whole program and ⋯ (versions). Under
// it the phase strip (a tile a week, repeats striped with ↻) and the week's session pills, then
// the session (class-session.tsx) or its reorder view (class-reorder.tsx). One undo stack covers
// every edit on the page (⌘Z, ⇧⌘Z), its tooltips naming the change. The working copy saves as it
// changes (`useWorkingCopy`); a live program's changes wait for Publish, which lists them
// (`publishChanges`) with Discard. It holds no rules: every change is the pack client's pure
// functions over the layout, the host's schema says what a layout may hold, and who may publish is
// the host's (offered from `access.mine`).

import { formatDay, monthName } from "@composable-os/client";
import {
  type Added,
  addInto,
  addSession,
  addsKept,
  addWeek,
  blankBlock,
  blockOfCard,
  changeWords,
  copySessionInto,
  duplicateSession,
  emptyBlocks,
  emptyBlockWords,
  exercisesIn,
  type Layout,
  MAX_SESSION_BLOCKS,
  makeWeekDifferent,
  moveBlock,
  moveCard,
  moveCardTo,
  moveSession,
  type ProgramsHooks,
  publishChanges,
  pushEdit,
  putInPhase,
  redo,
  redoLabel,
  removeBlocks,
  removeSession,
  removeWeek,
  renameSession,
  reorderInPhase,
  repeatWeekAgain,
  replaceBlocks,
  type Session,
  sessionPills,
  sessionSaveName,
  sourceWeek,
  type UndoStack,
  undo,
  undoLabel,
  undoStack,
  type WeekTile,
  weekTiles,
  withAdded,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import {
  ArrowUpDownIcon,
  BookmarkIcon,
  CheckIcon,
  CloudOffIcon,
  CopyIcon,
  EllipsisIcon,
  LayoutGridIcon,
  PlusIcon,
  Redo2Icon,
  RotateCwIcon,
  Undo2Icon,
} from "lucide-react";
import {
  type CSSProperties,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { useIsMobile } from "../ui-hooks/use-mobile.ts";
import { Input } from "../ui-input/input.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../ui-popover/popover.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "../ui-sheet/sheet.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../ui-tooltip/tooltip.tsx";
import { cn } from "../ui-utils/utils.ts";
import { AddPalette, type ToAdd } from "./add-palette.tsx";
import {
  type Dragged,
  type DropTarget,
  ReorderView,
  SpringBar,
  useDrag,
} from "./class-reorder.tsx";
import { type BlockTools, cardFor, SessionBody, useShown } from "./class-session.tsx";
import { PhaseMenu, PhasePicker, phaseStripes, phaseTint, usePhaseList } from "./phase-labels.tsx";
import { SaveToLibrary, type Saving } from "./save-to-library.tsx";
import { useSessionReads } from "./session-reads.tsx";
import { WholeProgram } from "./whole-program.tsx";

/** The hooks the class builder calls (its working copy is the editor's, handed in). */
export type ClassBuilderHooks = Pick<
  ProgramsHooks,
  | "useAddToBank"
  | "useBank"
  | "useClassRefresh"
  | "useClassTypes"
  | "useExercises"
  | "useLibraryFind"
  | "useLibrarySave"
  | "useDeletePhase"
  | "usePhases"
  | "usePrograms"
  | "useProgramAssignments"
  | "useProgressionPage"
  | "usePublish"
  | "usePublishOffered"
  | "usePublishedVersion"
  | "useRestoreVersion"
  | "useSavePhase"
  | "useSaveWarmup"
  | "useVersions"
  | "useWarmups"
  | "useWriteProgression"
>;

type WorkingCopy = ReturnType<ProgramsHooks["useWorkingCopy"]>;

/** What one undo puts back: the layout and the program's name. */
interface Doc {
  layout: Layout;
  title: string;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The keys that open the Add box, as this computer names them. */
const COMMAND =
  typeof navigator !== "undefined" && /Mac|iP/.test(navigator.platform) ? "⌘K" : "Ctrl K";

/** What takes the arrow keys itself, so they do not move the place the next add goes. */
const OWN_ARROWS = [
  "input",
  "textarea",
  "select",
  "[contenteditable]",
  "[role=listbox]",
  "[role=combobox]",
  "[role=radiogroup]",
  "[role=radio]",
  "[role=tablist]",
  "[role=toolbar]",
  "[role=slider]",
  "[role=grid]",
  "[role=tree]",
  "[role=menubar]",
  "[data-radix-collection-item]",
].join(", ");

/** One add still on its row's Undo: where its blocks are, and the undo step that put them in. */
interface AddMade extends Added {
  step: number;
  name: string;
}

type Mode = "session" | "reorder" | "whole";

/** The months an assignment runs, as the title's line says them: `Nov–Dec`, `Nov`. */
function monthsOf(values: Record<string, unknown>): string | null {
  const month = (date: unknown) =>
    typeof date === "string" && /^\d{4}-\d{2}/.test(date)
      ? monthName(Number(date.slice(5, 7)), { short: true })
      : null;
  const from = month(values.startDate);
  const to = month(values.endDate);
  if (!from) return null;
  return to && to !== from ? `${from}–${to}` : from;
}

export function ClassBuilder({
  programs,
  programId,
  copy,
  backHref,
  onBack,
}: {
  programs: ClassBuilderHooks;
  programId: string;
  copy: WorkingCopy;
  backHref?: string | undefined;
  onBack?: (() => void) | undefined;
}) {
  const phone = useIsMobile() ?? false;
  const layout = copy.layout as Layout;
  const title = copy.title;

  // --- What it reads ---
  const { progressions, warmups, library, lookup } = useSessionReads(programs, exercisesIn(layout));
  const assignments = programs.useProgramAssignments(programId);
  const phases = usePhaseList(programs);
  const versions = programs.useVersions(programId);
  const offered = programs.usePublishOffered(programId);
  const publish = programs.usePublish();
  const restore = programs.useRestoreVersion();
  const current = (versions.data?.items ?? []).find((v) => v.current) ?? null;
  const published = programs.usePublishedVersion(programId, Boolean(current));
  const programList = programs.usePrograms();
  // The gym's other programs, the most recently changed first: where a new card's sets come
  // from when this program has not used the exercise yet (decision 54).
  const others = (programList.data?.items ?? [])
    .filter((r) => r.id !== programId)
    .map((r) => r.values.layout as Layout | null)
    .filter((l): l is Layout => Boolean(l?.weeks));
  // Under the title, the class it runs for and when (its latest assignment): Handstands · Nov–Dec.
  const runs = (assignments.data?.items ?? [])[0];
  const classTypes = programs.useClassTypes();
  const className = (classTypes.data?.items ?? []).find((c) => c.id === runs?.values.classType)
    ?.values.name;
  const subtitle = runs
    ? [typeof className === "string" ? className : null, monthsOf(runs.values)]
        .filter(Boolean)
        .join(" · ") || null
    : null;
  const refresh = programs.useClassRefresh();

  const phaseOf = (id: string | null) => phases.find((p) => p.id === id);

  // --- Where the coach is, and what is open (the app opens it at the start: `ClassBuilderShown`) ---
  const start = useShown();
  const [place, setPlace] = useState(start.place ?? { week: 0, session: 0 });
  const [mode, setMode] = useState<Mode>(start.mode ?? "session");
  const [stack, setStack] = useState<UndoStack<Doc> | null>(() => {
    if (!start.undo && !start.redo) return null;
    const present: Doc = { layout, title };
    const step = (label: string) => ({ before: present, after: present, label });
    return {
      present,
      past: start.undo ? [step(start.undo)] : [],
      future: start.redo ? [step(start.redo)] : [],
    };
  });
  const [toast, setToast] = useState<string | null>(start.toast ?? null);
  // A phase run's menu, opened under the week tile it was opened from.
  const [phaseMenu, setPhaseMenu] = useState<{ run: number; week: number } | null>(() => {
    const run = start.phaseMenu;
    const from = run === undefined ? undefined : layout.phases?.[run]?.from;
    return run === undefined || from === undefined ? null : { run, week: from - 1 };
  });
  const [picking, setPicking] = useState<{ from: number; to: number; phase?: string } | null>(
    start.picking ?? null,
  );
  const [weekMenu, setWeekMenu] = useState<number | null>(null);
  const [pillMenu, setPillMenu] = useState<number | null>(start.pillMenu ?? null);
  const [naming, setNaming] = useState<number | null>(start.naming ?? null);
  const [publishing, setPublishing] = useState(start.publishing ?? false);
  const [programName, setProgramName] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const springFrom = useRef<{ week: number; session: number } | null>(null);
  // --- The Add box (stage 100) ---
  /** Where the next add goes: before the block at this place. The arrow keys move it. */
  const [at, setAt] = useState<number | null>(null);
  const [adding, setAdding] = useState(start.palette !== undefined);
  const [query, setQuery] = useState(start.palette ?? "");
  /** What was added and can still be taken out on its row. */
  const [adds, setAdds] = useState<AddMade[]>([]);
  const [lit, setLit] = useState<number[]>([]);
  /** What is being saved to the library, and the blocks of the session it is (to use that one). */
  const [saving, setSaving] = useState<(Saving & { at: number }) | null>(null);
  /** Something said that Undo does not take back (saved to the library). */
  const [notice, setNotice] = useState<string | null>(null);
  /** Published, and the classes that run it were not brought up to it. */
  const [notUpdated, setNotUpdated] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  const week = Math.min(place.week, layout.weeks.length - 1);
  const written = sourceWeek(layout, week);
  const sessions = layout.weeks[written]?.sessions ?? [];
  const sessionIndex = Math.min(place.session, Math.max(0, sessions.length - 1));
  const session = sessions[sessionIndex];
  const tiles = weekTiles(layout);
  const pills = sessionPills(layout, week);

  // --- Edits and undo ---
  const doc: Doc = { layout, title };
  const base = stack ?? undoStack(doc);
  const apply = (next: Doc) => {
    if (!same(next.layout, layout)) copy.change(next.layout);
    else if (next.title !== title) copy.rename(next.title);
  };
  /** The open session's blocks in another state of the program. */
  const blocksAt = (l: Layout) => l.weeks[written]?.sessions[sessionIndex]?.blocks ?? [];
  const edit = (next: Layout, label: string) => {
    setStack(pushEdit(base, { layout: next, title }, label));
    copy.change(next);
    // What was added stays to be taken out on its row until it is itself written in.
    setAdds(addsKept(adds, session?.blocks ?? [], blocksAt(next)));
    setLit([]);
  };
  const rename = (next: string) => {
    if (!next.trim() || next === title) return;
    setStack(
      pushEdit(base, { layout, title: next.trim() }, changeWords.renamed(title, next.trim())),
    );
    copy.rename(next.trim());
  };
  const doUndo = () => {
    const s = undo(base);
    if (s === base) return;
    // The step taken back was an add: its row's Undo goes with it, and the next add goes there.
    const last = adds.find((a) => a.step === base.past.length);
    setAdds(
      last
        ? adds
            .filter((a) => a !== last)
            .map((a) => (a.at > last.at ? { ...a, at: a.at - last.count } : a))
        : addsKept(adds, session?.blocks ?? [], blocksAt(s.present.layout)),
    );
    if (last) setAt(last.at);
    setLit([]);
    setStack(s);
    apply(s.present);
    setToast(null);
  };
  const doRedo = () => {
    const s = redo(base);
    if (s === base) return;
    setAdds([]);
    setStack(s);
    apply(s.present);
  };
  const keys = useRef({ doUndo, doRedo });
  keys.current = { doUndo, doRedo };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z") return;
      const target = e.target as HTMLElement | null;
      // Typing in a field undoes its own typing; the Add box's empty field has none to undo.
      const field = target?.closest("input, textarea, [contenteditable=true]");
      const emptySearch =
        field instanceof HTMLInputElement && !field.value && field.closest("[data-palette]");
      if (field && !emptySearch) return;
      e.preventDefault();
      if (e.shiftKey) keys.current.doRedo();
      else keys.current.doUndo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  /** A change of the open session (in its written week). */
  const editSession = (next: Session, label: string) => {
    const l = clone(layout);
    const target = l.weeks[written];
    if (!target) return;
    target.sessions[sessionIndex] = next;
    edit(l, label);
  };

  // --- Adding (stage 100) ---
  const blockCount = session?.blocks.length ?? 0;
  const openPalette = (i: number) => {
    // The box opened afresh: what was added before is no longer taken out on its row.
    if (!adding) {
      setQuery("");
      setAdds([]);
    }
    setToast(null);
    setAt(Math.min(i, blockCount));
    setAdding(true);
    // Already open: the press took the cursor out of its field.
    root.current?.querySelector<HTMLInputElement>("[data-palette] input")?.focus();
  };
  /** The place's own button, so the keys carry on from where the last one went. */
  const restOn = (i: number) =>
    requestAnimationFrame(() =>
      root.current
        ?.querySelector<HTMLElement>(`[data-gap="${i}"] button`)
        ?.focus({ preventScroll: true }),
    );
  const addFound = (found: ToAdd, more: boolean) => {
    if (!session) return;
    const blocks =
      found.kind === "blank"
        ? [blankBlock(found.name)]
        : found.kind === "exercise"
          ? [
              blockOfCard(
                cardFor(
                  layout,
                  {
                    id: found.exercise.id,
                    name: found.exercise.name,
                    facts: "",
                    type: null,
                    measure: found.exercise.measure,
                  },
                  others,
                ),
              ),
            ]
          : found.blocks;
    // A library item with no blocks adds nothing, and records no add.
    if (!blocks.length) return;
    // A class program's sets are written without loads (ADR 1300).
    const put = addInto(session, at ?? blockCount, blocks, true);
    if (!put) {
      const full = t("gym.programs.palette.full", { max: MAX_SESSION_BLOCKS });
      setSaid(full);
      setToast(full);
      return;
    }
    const { at: place, count } = put;
    const l = clone(layout);
    const target = l.weeks[written];
    if (!target) return;
    target.sessions[sessionIndex] = put.session;
    const pushed = pushEdit(base, { layout: l, title }, changeWords.added(found.name));
    setStack(pushed);
    copy.change(l);
    const made: AddMade = { at: place, count, step: pushed.past.length, name: found.name };
    setAdds(withAdded(adds, made));
    setLit(Array.from({ length: count }, (_, i) => place + i));
    setAt(place + count);
    setQuery("");
    // Some of a session did not fit: the coach is told how much of it went in.
    const cut = put.left
      ? t("gym.programs.palette.cut", {
          count,
          total: count + put.left,
          max: MAX_SESSION_BLOCKS,
        })
      : null;
    setSaid(cut ?? changeWords.added(found.name));
    if (cut) setToast(cut);
    if (!more) {
      setAdding(false);
      restOn(place + count);
    } else if (typeof matchMedia === "function" && matchMedia("(pointer: fine)").matches)
      // On a phone this would bring the keyboard back up over the program.
      root.current?.querySelector<HTMLInputElement>("[data-palette] input")?.focus();
  };
  /** Takes out everything one add put in. */
  const undoAdd = (made: AddMade) => {
    if (!session) return;
    // The last thing done: it is undone, and ⌘Z has nothing of it left to take back.
    if (made.step === base.past.length) {
      doUndo();
      if (!adding) restOn(made.at);
      return;
    }
    const l = clone(layout);
    const target = l.weeks[written];
    if (!target) return;
    target.sessions[sessionIndex] = removeBlocks(session, made.at, made.count);
    setStack(pushEdit(base, { layout: l, title }, changeWords.removed(made.name)));
    copy.change(l);
    setAdds(
      adds
        .filter((a) => a !== made)
        .map((a) => (a.at > made.at ? { ...a, at: a.at - made.count } : a)),
    );
    setLit([]);
    setAt(made.at);
    if (!adding) restOn(made.at);
  };
  const blockTools: BlockTools = {
    lit,
    undo: (b) => {
      const made = adds.find((a) => a.at === b);
      return made ? () => undoAdd(made) : null;
    },
    onSave: (b) => {
      const block = session?.blocks[b];
      if (block) setSaving({ kind: "block", name: block.name ?? "", blocks: [block], at: b });
    },
    onRemove: (b) => {
      if (!session) return;
      const block = session.blocks[b];
      const name = block?.name || block?.label || "";
      editSession(removeBlocks(session, b, 1), changeWords.removed(name));
      setAt(null);
      setToast(changeWords.removed(name));
    },
  };
  // Another week or session: nothing is half added there.
  const placeKey = `${written}-${sessionIndex}-${mode}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the place is what changes it
  useEffect(() => {
    setAdding(false);
    setAdds([]);
    setLit([]);
    setAt(null);
  }, [placeKey]);
  useEffect(() => {
    if (!lit.length) return undefined;
    const done = setTimeout(() => setLit([]), 2400);
    return () => clearTimeout(done);
  }, [lit]);
  // Where the next one goes is kept in view under the Add box.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each add moves it
  useEffect(() => {
    if (!adding || at === null) return;
    // What was just added is read under the box, its Undo with it; else the place itself.
    const last = adds.at(-1);
    const on =
      (last ? root.current?.querySelector(`[data-block="${last.at}"]`) : null) ??
      root.current?.querySelector(`[data-gap="${at}"]`);
    on?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [adding, at, adds.length]);
  // A press anywhere but the Add box, an Undo and the places to add closes it.
  useEffect(() => {
    if (!adding) return undefined;
    const away = (e: MouseEvent) => {
      const on = e.target as Element;
      if (on.closest?.("[data-palette], [data-undo], [data-gap]")) return;
      setAdding(false);
    };
    document.addEventListener("click", away, true);
    return () => document.removeEventListener("click", away, true);
  }, [adding]);
  const addKeys = useRef({ openPalette, at, blockCount, adding, mode });
  addKeys.current = { openPalette, at, blockCount, adding, mode };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const now = addKeys.current;
      if (now.mode !== "session") return;
      if (document.querySelector("[role=dialog], [role=menu]")) return;
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        now.openPalette(now.at ?? now.blockCount);
        return;
      }
      const down = e.key === "ArrowDown";
      if (now.adding || (!down && e.key !== "ArrowUp")) return;
      // The arrows are left to whatever uses them itself: a field, a list, and a group whose
      // arrows move between its own buttons (a toggle group, tabs, a slider).
      if (e.defaultPrevented || (e.target as Element | null)?.closest?.(OWN_ARROWS)) return;
      e.preventDefault();
      const next =
        now.at === null
          ? down
            ? 0
            : now.blockCount
          : Math.max(0, Math.min(now.blockCount, now.at + (down ? 1 : -1)));
      setAt(next);
      const gap = root.current?.querySelector<HTMLElement>(`[data-gap="${next}"]`);
      gap?.querySelector("button")?.focus({ preventScroll: true });
      gap?.scrollIntoView({ block: "center", behavior: "smooth" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // --- Dragging ---
  const drag = useDrag({
    onSpring: (target) => {
      if (target.kind === "pill") setPlace((p) => ({ ...p, session: target.session }));
      else setPlace({ week: target.week, session: sessionIndex });
    },
    onDrop: (dragged: Dragged, target: DropTarget | null) => {
      const from = springFrom.current;
      springFrom.current = null;
      if (dragged.kind === "pill") {
        if (target?.kind === "pill" && target.session !== dragged.session) {
          edit(
            moveSession(layout, dragged.session, target.session),
            changeWords.moved(dragged.label),
          );
          setPlace((p) => ({ ...p, session: target.session }));
        }
        return;
      }
      const at = { week: dragged.week, session: dragged.session };
      const here = { week, session: sessionIndex };
      const moved = sourceWeek(layout, at.week) !== written || at.session !== sessionIndex;
      // Dropped outside: it goes back, and so does the place it was dragged from.
      if (!target || target.kind === "pill" || target.kind === "week") {
        if (from) setPlace(from);
        else setPlace(at);
        return;
      }
      if (dragged.kind === "block") {
        if (moved) return;
        const to =
          target.kind === "card" ? target.at.block : target.kind === "block" ? target.block : -1;
        if (to < 0 || to === dragged.block) return;
        edit(
          reorderInPhase(layout, here, (s) => moveBlock(s, dragged.block, to)),
          changeWords.moved(dragged.label),
        );
        return;
      }
      if (moved) {
        edit(
          moveCardTo(
            layout,
            { ...at, ...dragged.at },
            {
              ...here,
              block:
                target.kind === "card"
                  ? target.at.block
                  : target.kind === "block"
                    ? target.block
                    : "new",
            },
          ),
          changeWords.moved(dragged.label),
        );
        return;
      }
      const to =
        target.kind === "new"
          ? ("new" as const)
          : target.kind === "card"
            ? target.at
            : { block: target.block, item: session?.blocks[target.block]?.items.length ?? 0 };
      if (to !== "new" && to.block === dragged.at.block && to.item === dragged.at.item) return;
      edit(
        reorderInPhase(layout, here, (s) => moveCard(s, dragged.at, to)),
        changeWords.moved(dragged.label),
      );
    },
  });
  const startDrag = (e: ReactPointerEvent, what: Dragged) => {
    springFrom.current = { week, session: sessionIndex };
    drag.start(e, what);
  };
  const wrappedDrag = { ...drag, start: startDrag };

  // --- Publishing ---
  const publishedLayout = current
    ? ((published.data?.values.layout as Layout | undefined) ?? null)
    : null;
  const sameSession = copy.setup.sameSession;
  const sameChanged =
    Boolean(current && published.data) &&
    (published.data?.values.sameSession === true) !== sameSession;
  const changes = current
    ? [
        ...publishChanges(publishedLayout, layout, lookup.name, (id) => phaseOf(id)?.name ?? id),
        ...(sameChanged
          ? [
              {
                id: "sameSession",
                where: t("gym.programs.sameSession"),
                what: sameSession
                  ? t("gym.programs.sameSession.on")
                  : t("gym.programs.sameSession.off"),
              },
            ]
          : []),
      ]
    : [];
  const live = Boolean(current);
  const offerPublish = offered && (!live || changes.length > 0);
  /**
   * The classes that run it brought up to the published version. When that fails the program is
   * published and the classes still hold the sessions they had: the coach is told, and tries again.
   */
  const doRefresh = async () => {
    try {
      await refresh.mutateAsync({ programId });
      setNotUpdated(false);
    } catch {
      setNotUpdated(true);
    }
  };
  const doPublish = async () => {
    // A block may be empty while it is written; a program with one is not published.
    const empty = emptyBlocks(layout)[0];
    if (empty) {
      setSaid(emptyBlockWords(empty));
      setPublishing(false);
      return;
    }
    try {
      await copy.saveNow();
      const out = await publish.mutateAsync({ object: "programs.program", id: programId });
      setSaid(t("gym.programs.publishedAsVersion", { version: out.version }));
      setPublishing(false);
      await versions.refetch?.();
      await published.refetch?.();
      // A class that already runs it gets the new version's sessions from this week on.
      await doRefresh();
    } catch (error) {
      setSaid((error as { message?: string }).message ?? t("gym.programs.notPublished"));
    }
  };
  const discard = () => {
    if (!publishedLayout) return;
    edit(clone(publishedLayout), t("gym.programs.builder.changesDiscarded"));
    setPublishing(false);
  };
  const doRestore = async (version: number) => {
    const out = await restore.mutateAsync({ object: "programs.program", id: programId, version });
    const next = out.record.values.layout as Layout;
    const name = String(out.record.values.title ?? title);
    copy.reset(next, name);
    setStack(
      pushEdit(base, { layout: next, title: name }, t("gym.programs.versionRestored", { version })),
    );
    setSaid(t("gym.programs.versionRestored", { version }));
  };

  // --- The header ---
  const untitled = title === t("gym.programs.untitledProgram") || !title.trim();
  const isNew =
    untitled &&
    layout.weeks.length === 1 &&
    (layout.weeks[0]?.sessions ?? []).every((s) => s.blocks.length === 0);
  const sessionName = session?.name ?? t("gym.programs.sessionN", { n: sessionIndex + 1 });
  const heading = isNew ? t("gym.programs.newProgram") : title;
  const sessionLine = `${t("gym.programs.weekN", { n: week + 1 })} · ${sessionName}`;
  const state = copy.state;
  const status =
    state === "refused" ? (
      <span className="flex items-center gap-1.5" data-testid="save-state">
        <CloudOffIcon className="size-4 text-muted-foreground" aria-hidden />
        <FieldError className="flex items-center gap-1 text-sm">
          {t("gym.programs.builder.notSaved")} ·
          <Pressable
            className="underline-offset-2 hover:underline"
            press={{ onClick: () => void copy.saveNow() }}
          >
            {t("gym.programs.builder.retry")}
          </Pressable>
        </FieldError>
      </span>
    ) : (
      <span
        className="flex items-center gap-1.5 text-sm text-muted-foreground"
        data-testid="save-state"
      >
        {live && changes.length ? (
          <span
            className="size-2 rounded-full bg-kind-indigo"
            role="img"
            aria-label={t("gym.programs.builder.notPublishedYet")}
          />
        ) : null}
        {/* A phone has no room for it beside the title (The session, phone). */}
        <span className={cn("flex items-center gap-1", phone && "sr-only")}>
          {state === "saved" ? <CheckIcon className="size-4" aria-hidden /> : null}
          {state === "saved" ? t("gym.programs.builder.saved") : t("gym.programs.builder.saving")}
        </span>
      </span>
    );
  const undoTip = undoLabel(base);
  const redoTip = redoLabel(base);
  const iconButton = (
    label: string,
    tip: string,
    icon: ReactNode,
    onClick: () => void,
    disabled = false,
    tipShown = false,
  ) => (
    <Tooltip defaultOpen={tipShown}>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size={phone ? "icon-touch" : "icon"}
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
        >
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
  const publishList = (
    <div className="flex flex-col gap-3" data-testid="publish-changes">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        {changes.map((c) => (
          <div key={c.id} className="contents">
            <dt className="text-muted-foreground">{c.where}</dt>
            <dd className="font-medium text-foreground">{c.what}</dd>
          </div>
        ))}
      </dl>
      <div className="flex justify-end gap-2 border-t border-border pt-3">
        {live ? (
          <Button variant="ghost" onClick={discard}>
            {t("gym.programs.builder.discard")}
          </Button>
        ) : null}
        <Button disabled={publish.isPending} onClick={() => void doPublish()}>
          {t("gym.programs.publish")}
        </Button>
      </div>
    </div>
  );
  const publishButton = (
    <Button
      size={phone ? "touch" : "default"}
      disabled={publish.isPending}
      onClick={() => (live ? setPublishing(true) : void doPublish())}
      data-testid="publish"
    >
      {t("gym.programs.publish")}
      {live ? <span className="tabular-nums opacity-70">{changes.length}</span> : null}
    </Button>
  );
  const moreMenu = (
    <DropdownMenu defaultOpen={start.versions}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={phone ? "icon-touch" : "icon"}
          aria-label={t("gym.programs.more")}
        >
          <EllipsisIcon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80" data-testid="program-more">
        <DropdownMenuLabel>{t("gym.programs.builder.versions")}</DropdownMenuLabel>
        <DropdownMenuItem disabled className="justify-between">
          {t("gym.programs.builder.workingCopy")}
          <span className="text-xs text-muted-foreground">{t("gym.programs.builder.now")}</span>
        </DropdownMenuItem>
        {(versions.data?.items ?? []).map((v) => (
          <DropdownMenuItem
            key={v.version}
            className="justify-between"
            onSelect={() => void doRestore(v.version)}
          >
            {t("gym.programs.versionN", { version: v.version })}
            <span className="text-xs text-muted-foreground">{formatDay(v.publishedAt)}</span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setProgramName(true)}>
          {t("gym.programs.programName")}
        </DropdownMenuItem>
        <DropdownMenuCheckboxItem
          checked={sameSession}
          onCheckedChange={(on) => void copy.setSetup({ sameSession: on === true })}
        >
          {t("gym.programs.sameSession")}
        </DropdownMenuCheckboxItem>
        {session ? (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>{t("gym.programs.builder.warmup")}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem
                onSelect={() =>
                  editSession({ ...session, warmup: {} }, t("gym.programs.warmupChanged"))
                }
              >
                {t("gym.programs.builder.newWarmup")}
              </DropdownMenuItem>
              {warmups.length ? <DropdownMenuSeparator /> : null}
              {warmups.map((w) => (
                <DropdownMenuItem
                  key={w.id}
                  onSelect={() =>
                    editSession(
                      { ...session, warmup: { saved: w.id } },
                      t("gym.programs.warmupChanged"),
                    )
                  }
                >
                  {w.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ) : null}
        {phone ? (
          <DropdownMenuItem onSelect={() => setMode("reorder")}>
            {t("gym.programs.builder.reorder")}
          </DropdownMenuItem>
        ) : null}
        {onBack ? (
          <DropdownMenuItem onSelect={onBack}>{t("gym.programs.allPrograms")}</DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const actions =
    mode === "reorder" ? (
      <Button size={phone ? "touch" : "default"} onClick={() => setMode("session")}>
        {t("gym.programs.builder.done")}
      </Button>
    ) : isNew ? (
      moreMenu
    ) : (
      <div className="flex items-center gap-1">
        {iconButton(
          t("gym.programs.builder.undo"),
          undoTip ?? t("gym.programs.builder.nothingToUndo"),
          <Undo2Icon aria-hidden />,
          doUndo,
          !undoTip,
          start.undoTip,
        )}
        {phone
          ? null
          : iconButton(
              t("gym.programs.builder.redo"),
              redoTip ?? t("gym.programs.builder.nothingToRedo"),
              <Redo2Icon aria-hidden />,
              doRedo,
              !redoTip,
            )}
        {phone
          ? null
          : iconButton(
              t("gym.programs.builder.reorder"),
              t("gym.programs.builder.reorder"),
              <ArrowUpDownIcon aria-hidden />,
              () => setMode("reorder"),
            )}
        {offerPublish && !phone ? (
          live ? (
            <Popover open={publishing} onOpenChange={setPublishing}>
              <PopoverTrigger asChild>{publishButton}</PopoverTrigger>
              <PopoverContent align="end" className="w-[28rem] max-w-[calc(100vw-2rem)]">
                {publishList}
              </PopoverContent>
            </Popover>
          ) : (
            publishButton
          )
        ) : null}
        {iconButton(
          mode === "whole"
            ? t("gym.programs.builder.theSession")
            : t("gym.programs.builder.wholeProgram"),
          mode === "whole"
            ? t("gym.programs.builder.theSession")
            : t("gym.programs.builder.wholeProgram"),
          <LayoutGridIcon aria-hidden />,
          () => setMode(mode === "whole" ? "session" : "whole"),
        )}
        {moreMenu}
      </div>
    );

  // --- The phase strip ---
  const runsOf = layout.phases ?? [];
  const strip = (
    <ul
      className="flex min-w-0 gap-2 overflow-x-auto pb-1 phone:-mx-4 phone:px-4"
      data-testid="phase-strip"
    >
      {tiles.map((tile, i) => (
        <WeekTileView
          key={tile.week}
          tile={tile}
          joinLeft={tile.run !== null && tiles[i - 1]?.run === tile.run}
          joinRight={tile.run !== null && tiles[i + 1]?.run === tile.run}
          phone={phone}
          name={phaseOf(tile.phase)?.name ?? ""}
          colour={phaseOf(tile.phase)?.colour ?? null}
          range={
            tile.run !== null
              ? (() => {
                  const r = runsOf[tile.run];
                  return r && r.from !== r.to
                    ? t("gym.programs.builder.weeksFromTo", { from: r.from, to: r.to })
                    : t("gym.programs.weekN", { n: tile.week + 1 });
                })()
              : t("gym.programs.weekN", { n: tile.week + 1 })
          }
          selected={tile.week === week}
          springing={drag.springing === drag.keyOf({ kind: "week", week: tile.week })}
          onSelect={() => setPlace({ week: tile.week, session: sessionIndex })}
          onName={() =>
            tile.run !== null
              ? setPhaseMenu({ run: tile.run, week: tile.week })
              : setPicking({ from: tile.week, to: tile.week })
          }
          popover={
            phaseMenu !== null && phaseMenu.week === tile.week ? (
              <PhaseMenu
                programs={programs}
                phases={phases}
                layout={layout}
                runIndex={phaseMenu.run}
                onChange={edit}
                onClose={() => setPhaseMenu(null)}
              />
            ) : picking && picking.from === tile.week ? (
              <PhasePicker
                programs={programs}
                {...(picking.phase ? { value: picking.phase } : {})}
                onPick={(phaseId) => {
                  edit(
                    putInPhase(layout, picking.from, picking.to, phaseId),
                    t("gym.programs.builder.phaseChosen", {
                      n: picking.from + 1,
                      phase: phaseOf(phaseId)?.name ?? "",
                    }),
                  );
                  setPicking(null);
                }}
                onClose={() => setPicking(null)}
              />
            ) : null
          }
          menuOpen={weekMenu === tile.week}
          onMenu={(open) => setWeekMenu(open ? tile.week : null)}
          menu={
            <>
              {phone && tile.run !== null ? (
                <DropdownMenuItem
                  onSelect={() => {
                    const run = tile.run;
                    if (run !== null) setPhaseMenu({ run, week: tile.week });
                  }}
                >
                  {t("gym.programs.builder.phaseOfRun", { name: phaseOf(tile.phase)?.name ?? "" })}
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                onSelect={() =>
                  setPicking({
                    from: tile.week,
                    to: tile.week,
                    ...(tile.phase ? { phase: tile.phase } : {}),
                  })
                }
              >
                {t("gym.programs.builder.choosePhase")}
              </DropdownMenuItem>
              {tile.repeat ? (
                <DropdownMenuItem
                  onSelect={() =>
                    edit(makeWeekDifferent(layout, tile.week), changeWords.madeDifferent(tile.week))
                  }
                >
                  {t("gym.programs.builder.makeDifferent")}
                </DropdownMenuItem>
              ) : null}
              {tile.different ? (
                <DropdownMenuItem
                  onSelect={() =>
                    edit(repeatWeekAgain(layout, tile.week), t("gym.programs.repeatsItsPhase"))
                  }
                >
                  {t("gym.programs.builder.repeatAgain")}
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                disabled={layout.weeks.length <= 1}
                onSelect={() => {
                  edit(removeWeek(layout, tile.week), changeWords.weekRemoved(tile.week));
                  setPlace({
                    week: Math.max(0, Math.min(week, layout.weeks.length - 2)),
                    session: 0,
                  });
                }}
              >
                {t("gym.programs.builder.removeWeek")}
              </DropdownMenuItem>
            </>
          }
        />
      ))}
      <li className={cn("flex shrink-0 flex-col gap-1", phone ? "w-11" : "w-34")}>
        {phone ? null : (
          <span className="text-xs text-muted-foreground tabular-nums">
            {layout.weeks.length + 1}
          </span>
        )}
        <Pressable
          className={cn(
            "grid place-items-center rounded-md border border-dashed border-border text-foreground hover:bg-muted",
            phone ? "h-11" : "h-16",
          )}
          press={{
            onClick: () => {
              edit(addWeek(layout), changeWords.weekAdded());
              setPlace({ week: layout.weeks.length, session: sessionIndex });
            },
            "aria-label": t("gym.programs.builder.addAWeek"),
          }}
        >
          <PlusIcon className="size-4" aria-hidden />
        </Pressable>
      </li>
    </ul>
  );

  // --- The session pills ---
  const pillRow = (
    <ul
      className="flex min-w-0 items-center gap-2 overflow-x-auto pb-1 phone:-mx-4 phone:px-4"
      data-testid="session-pills"
    >
      {pills.map((pill, i) => (
        <SessionPill
          key={pill.number}
          number={pill.number}
          name={pill.name ?? t("gym.programs.sessionN", { n: pill.number })}
          named={Boolean(pill.name)}
          selected={i === sessionIndex}
          phone={phone}
          naming={naming === i}
          springing={drag.springing === drag.keyOf({ kind: "pill", session: i })}
          onSelect={() => setPlace({ week, session: i })}
          onName={(name) => {
            setNaming(null);
            if ((name.trim() || null) !== (pill.name ?? null))
              edit(
                renameSession(layout, i, name),
                pill.name && name.trim()
                  ? changeWords.renamed(pill.name, name.trim())
                  : t("gym.programs.builder.sessionNamed", { n: pill.number, name: name.trim() }),
              );
          }}
          onDragStart={(e) =>
            drag.start(e, {
              kind: "pill",
              session: i,
              label: `${pill.number} ${pill.name ?? ""}`.trim(),
            })
          }
          menuOpen={pillMenu === i}
          onMenu={(open) => setPillMenu(open ? i : null)}
          menu={
            <>
              <DropdownMenuItem onSelect={() => setNaming(i)}>
                {t("gym.programs.builder.rename")}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  edit(duplicateSession(layout, i), changeWords.sessionAdded(pills.length + 1));
                  setPlace({ week, session: pills.length });
                }}
              >
                {t("gym.programs.builder.duplicate")}
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger disabled={layout.weeks.length < 2}>
                  {t("gym.programs.builder.copyToAnotherWeek")}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {tiles
                    .filter((w) => !w.repeat && w.week !== written)
                    .map((w) => (
                      <DropdownMenuItem
                        key={w.week}
                        onSelect={() =>
                          edit(
                            copySessionInto(
                              layout,
                              { week, session: i },
                              { week: w.week, session: i },
                            ),
                            t("gym.programs.builder.copiedToWeek", { n: w.week + 1 }),
                          )
                        }
                      >
                        {t("gym.programs.weekN", { n: w.week + 1 })}
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                disabled={pills.length <= 1}
                onSelect={() => {
                  edit(removeSession(layout, i), changeWords.sessionRemoved(pill.number));
                  setToast(t("gym.programs.builder.sessionDeleted", { n: pill.number }));
                  setPlace({
                    week,
                    session: Math.max(0, Math.min(sessionIndex, pills.length - 2)),
                  });
                }}
              >
                {t("gym.programs.builder.delete")}
              </DropdownMenuItem>
            </>
          }
        />
      ))}
      <li className="shrink-0">
        <Button
          variant="outline"
          size={phone ? "icon-touch" : "icon"}
          className="shrink-0 rounded-full"
          aria-label={t("gym.programs.builder.addASession")}
          onClick={() => {
            edit(addSession(layout), changeWords.sessionAdded(pills.length + 1));
            setPlace({ week, session: pills.length });
            setNaming(pills.length);
          }}
        >
          <PlusIcon aria-hidden />
        </Button>
      </li>
      <li className="ml-auto shrink-0">
        <Button
          variant="ghost"
          size={phone ? "touch" : "sm"}
          className="text-muted-foreground"
          disabled={!session?.blocks.some((b) => b.items.length > 0)}
          onClick={() =>
            session &&
            setSaving({
              kind: "session",
              name: sessionSaveName(title, session, sessionIndex + 1),
              blocks: session.blocks,
              at: 0,
            })
          }
        >
          <BookmarkIcon aria-hidden />
          {t("gym.programs.library.saveSession")}
        </Button>
      </li>
    </ul>
  );

  // --- What an empty session offers ---
  const otherSessions = tiles
    .filter((w) => !w.repeat)
    .flatMap((w) =>
      (layout.weeks[w.week]?.sessions ?? []).map((s, i) => ({ week: w.week, session: i, s })),
    )
    .filter((x) => x.s.blocks.length > 0);
  const classPrograms = (programList.data?.items ?? []).filter(
    (p) => p.id !== programId && p.values.kind === "class",
  );
  const empty = isNew ? (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" disabled={!classPrograms.length}>
          <CopyIcon aria-hidden />
          {t("gym.programs.builder.copyAProgram")}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-80 flex-col gap-1 p-1">
        {classPrograms.map((p) => (
          <Pressable
            key={p.id}
            className="rounded-sm px-2 py-1.5 text-sm hover:bg-muted"
            press={{
              onClick: () => {
                const from = p.values.layout as Layout | null;
                if (from)
                  edit(
                    clone(from),
                    t("gym.programs.builder.copiedFrom", { name: String(p.values.title ?? "") }),
                  );
              },
            }}
          >
            {String(p.values.title ?? "")}
          </Pressable>
        ))}
      </PopoverContent>
    </Popover>
  ) : (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" disabled={!otherSessions.length}>
          <CopyIcon aria-hidden />
          {t("gym.programs.builder.copyASession")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {otherSessions.map((x) => (
          <DropdownMenuItem
            key={`${x.week}-${x.session}`}
            onSelect={() =>
              edit(
                copySessionInto(layout, x, { week, session: sessionIndex }),
                t("gym.programs.builder.copiedFrom", {
                  name: `${t("gym.programs.weekN", { n: x.week + 1 })} · ${x.s.name ?? t("gym.programs.sessionN", { n: x.session + 1 })}`,
                }),
              )
            }
          >
            {t("gym.programs.weekN", { n: x.week + 1 })} ·{" "}
            {x.s.name ?? t("gym.programs.sessionN", { n: x.session + 1 })}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const page = { "--page-max": "100%" } as CSSProperties;
  return (
    <TooltipProvider delayDuration={300}>
      <div
        ref={root}
        style={page}
        // Full screen (stage 100): the program is all there is to look at while it is written.
        className={cn(
          "fixed inset-0 z-40 flex min-w-0 flex-col overflow-y-auto bg-background [overflow-anchor:none]",
          adding && "pb-[70dvh]",
        )}
        data-testid="program-builder"
        data-save={state}
        data-mode={mode}
      >
        <PageHeader
          // A phone keeps the title on one line (The session, phone): cut short at its end.
          title={phone ? <span className="block truncate">{heading}</span> : heading}
          titleAddon={isNew ? null : status}
          back={
            <PageBack
              href={backHref ?? "#"}
              onClick={(e) => {
                if (!backHref) {
                  e.preventDefault();
                  onBack?.();
                }
              }}
            >
              <PageBackMark />
              {t("gym.programs.builder.programs")}
            </PageBack>
          }
          actions={actions}
          description={isNew ? null : subtitle}
          tabs={
            mode === "whole" ? null : (
              <div className="flex min-w-0 flex-col gap-3 pt-2">
                {strip}
                {pillRow}
              </div>
            )
          }
        />
        <div className="flex min-w-0 flex-col gap-4 px-6 py-6 phone:px-4 phone:pb-24">
          {isNew ? (
            <Input
              autoFocus
              className="h-11 max-w-xl"
              aria-label={t("gym.programs.programName")}
              placeholder={t("gym.programs.programName")}
              defaultValue=""
              onBlur={(e) => rename(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            />
          ) : null}
          {mode === "whole" ? (
            <WholeProgram
              layout={layout}
              phases={phases}
              onOpenSession={(w, s) => {
                setPlace({ week: w, session: s });
                setMode("session");
              }}
              onChange={edit}
              programs={programs}
              exerciseName={lookup.name}
            />
          ) : null}
          {mode === "session" && session && !isNew ? (
            <h2 className="text-sm text-muted-foreground" data-cos="part:programs.sessionLine">
              {sessionLine}
            </h2>
          ) : null}
          {mode === "whole" ? null : !session ? null : mode === "reorder" ? (
            <ReorderView
              session={session}
              lookup={lookup}
              week={week}
              sessionIndex={sessionIndex}
              drag={wrappedDrag}
            />
          ) : (
            <SessionBody
              key={`${written}-${sessionIndex}`}
              gaps={{ at, adding, keys: COMMAND, onOpen: openPalette }}
              blockTools={blockTools}
              session={session}
              layout={layout}
              phone={phone}
              lookup={lookup}
              programs={programs}
              progressions={progressions}
              warmups={warmups}
              others={others}
              library={library}
              onSession={editSession}
              onLongPress={() => setMode("reorder")}
              empty={empty}
            />
          )}
        </div>
        {adding && session && mode === "session" ? (
          <AddPalette
            programs={programs}
            programId={programId}
            week={written + 1}
            session={sessionIndex + 1}
            query={query}
            onQuery={setQuery}
            exerciseName={lookup.name}
            onAdd={addFound}
            onClose={() => {
              setAdding(false);
              if (at !== null) restOn(at);
            }}
          />
        ) : null}
        {drag.chip}
        {phone && offerPublish && mode !== "reorder" ? (
          <div
            className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-border bg-background px-4 py-3"
            data-testid="publish-bar"
          >
            <span className="text-sm text-muted-foreground">
              {live ? t("gym.programs.builder.nChanges", { n: changes.length }) : ""}
            </span>
            {publishButton}
          </div>
        ) : null}
        {phone ? (
          <Sheet open={publishing} onOpenChange={setPublishing}>
            <SheetContent side="bottom">
              <SheetHeader>
                <SheetTitle>{t("gym.programs.publish")}</SheetTitle>
              </SheetHeader>
              <SheetBody className="pb-4">{publishList}</SheetBody>
            </SheetContent>
          </Sheet>
        ) : null}
        {toast ? (
          <div
            className="fixed right-6 bottom-6 z-30 flex items-center gap-6 rounded-lg border border-border bg-background px-5 py-4 shadow-lg phone:inset-x-4 phone:right-4 phone:bottom-20"
            role="status"
            data-testid="toast"
          >
            <span className="text-sm font-medium text-foreground">{toast}</span>
            <Pressable
              className="text-sm font-medium text-foreground underline underline-offset-2"
              press={{ onClick: doUndo }}
            >
              {t("gym.programs.builder.undo")}
            </Pressable>
          </div>
        ) : null}
        {notUpdated ? (
          <div
            className="fixed bottom-6 left-6 z-30 flex items-center gap-6 rounded-lg border border-destructive bg-background px-5 py-4 shadow-lg phone:inset-x-4 phone:bottom-36 phone:left-4"
            role="alert"
            data-cos="part:programs.sessionsNotUpdated"
          >
            <span className="text-sm font-medium text-foreground">
              {t("gym.programs.sessionsNotUpdated")}
            </span>
            <Button
              variant="outline"
              size="sm"
              className="max-md:h-11"
              disabled={refresh.isPending}
              onClick={() => void doRefresh()}
            >
              {t("gym.programs.tryAgain")}
            </Button>
          </div>
        ) : null}
        {notice && !toast ? (
          <div
            className="fixed right-6 bottom-6 z-30 rounded-lg border border-border bg-background px-5 py-4 text-sm font-medium text-foreground shadow-lg phone:inset-x-4 phone:right-4 phone:bottom-20"
            role="status"
            data-cos="part:programs.notice"
          >
            {notice}
          </div>
        ) : null}
        {saving && session ? (
          <SaveToLibrary
            programs={programs}
            saving={saving}
            exerciseName={lookup.name}
            onSaved={(name, updated) => {
              setSaving(null);
              setNotice(
                updated
                  ? t("gym.programs.library.updated", { name })
                  : t("gym.programs.library.saved", { name }),
              );
            }}
            onUse={(item) => {
              editSession(
                replaceBlocks(session, saving.at, saving.blocks.length, item.blocks, true),
                changeWords.added(item.name),
              );
              setSaving(null);
            }}
            onClose={() => setSaving(null)}
          />
        ) : null}
        <span className="sr-only" aria-live="polite" data-testid="builder-said">
          {said ?? ""}
        </span>
        <ProgramNameDialog
          open={programName}
          onOpenChange={setProgramName}
          title={untitled ? "" : title}
          onSave={(name) => {
            rename(name);
            setProgramName(false);
          }}
        />
      </div>
    </TooltipProvider>
  );
}

/** One week's tile on the strip: its phase's colour, solid when written, striped when it repeats. */
function WeekTileView({
  tile,
  joinLeft,
  joinRight,
  phone,
  name,
  colour,
  range,
  selected,
  springing,
  onSelect,
  onName,
  popover,
  menuOpen,
  onMenu,
  menu,
}: {
  tile: WeekTile;
  /** The week before is in the same run of its phase: the two tiles meet (one band a phase). */
  joinLeft: boolean;
  joinRight: boolean;
  phone: boolean;
  name: string;
  colour: string | null;
  range: string;
  selected: boolean;
  springing: boolean;
  onSelect: () => void;
  onName: () => void;
  /** The phase picker or the phase menu, opened under the tile. */
  popover: ReactNode;
  menuOpen: boolean;
  onMenu: (open: boolean) => void;
  menu: ReactNode;
}) {
  const n = tile.week + 1;
  const press = useLongPressMenu(() => onMenu(true));
  // On a phone the tile is one target: a tap selects the week, a tap on the selected week opens
  // its menu. The tap that ends a long press does neither.
  const onTile = () => {
    if (press.fired()) return;
    if (phone && selected) onMenu(true);
    else onSelect();
  };
  return (
    <li
      className={cn(
        // Relative: the phase picker and menu open under the tile, at its anchor.
        "relative flex shrink-0 flex-col gap-1",
        phone ? (tile.repeat ? "w-12" : "w-16") : "w-34",
        joinLeft && "-ml-2",
      )}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(true);
      }}
      {...press.handlers}
    >
      {phone ? null : <span className="text-xs text-muted-foreground tabular-nums">{n}</span>}
      <div
        className={cn(
          "relative flex flex-col justify-between overflow-hidden rounded-md p-3 text-foreground",
          phone ? "h-11 px-2 py-1 text-xs" : "h-16",
          !colour && "bg-muted",
          joinLeft && "rounded-l-none border-l border-foreground/30",
          joinRight && "rounded-r-none",
          selected && "ring-2 ring-foreground ring-inset",
        )}
        style={
          colour ? (tile.repeat ? phaseStripes(colour, 18, 40) : phaseTint(colour, 32)) : undefined
        }
        data-drop="week"
        data-week={tile.week}
        data-testid="week-tile"
        data-repeat={tile.repeat || undefined}
      >
        <Pressable
          className="absolute inset-0"
          press={{
            onClick: onTile,
            "aria-label": t("gym.programs.weekN", { n }),
            "aria-current": selected ? "true" : undefined,
          }}
        />
        {tile.repeat ? (
          <>
            <RotateCwIcon
              className={cn("size-4", phone ? "" : "absolute top-2 right-2")}
              aria-label={t("gym.programs.builder.repeat")}
            />
            {phone ? (
              <span className="text-xs tabular-nums">{n}</span>
            ) : (
              <span className="mt-auto text-sm">{t("gym.programs.builder.repeat")}</span>
            )}
          </>
        ) : phone ? (
          <>
            <span className="pointer-events-none truncate text-xs font-semibold">
              {name || t("gym.programs.builder.noPhase")}
            </span>
            <span className="pointer-events-none text-xs">{n}</span>
          </>
        ) : (
          <>
            <Pressable
              className="relative z-10 w-fit truncate text-sm font-semibold"
              press={{
                onClick: onName,
                "aria-label": t("gym.programs.builder.phaseOfWeek", { n }),
              }}
            >
              {name || t("gym.programs.builder.noPhase")}
            </Pressable>
            <span className="pointer-events-none text-xs">{range}</span>
          </>
        )}
        <SpringBar on={springing} />
        <DropdownMenu open={menuOpen} onOpenChange={onMenu} modal={false}>
          <DropdownMenuTrigger asChild>
            <span aria-hidden tabIndex={-1} className="absolute bottom-0 left-0 size-0" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">{menu}</DropdownMenuContent>
        </DropdownMenu>
      </div>
      {popover}
    </li>
  );
}

/** A press held on a phone opens a menu (a week's tile, a session's pill). */
function useLongPressMenu(onLong: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  // Whether the press that just ended opened the menu: its click then does nothing more.
  const opened = useRef(false);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const handlers = {
    onPointerDown: (e: ReactPointerEvent) => {
      opened.current = false;
      if (e.pointerType !== "touch") return;
      clear();
      from.current = { x: e.clientX, y: e.clientY };
      timer.current = setTimeout(() => {
        timer.current = null;
        opened.current = true;
        onLong();
      }, 500);
    },
    // A finger that moves is scrolling the strip, not holding a tile.
    onPointerMove: (e: ReactPointerEvent) => {
      const at = from.current;
      if (at && timer.current && Math.hypot(e.clientX - at.x, e.clientY - at.y) > 10) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
  };
  return {
    ...handlers,
    handlers,
    /** The click ending a long press: true once, then false. */
    fired: () => {
      const was = opened.current;
      opened.current = false;
      return was;
    },
  };
}

/** A session's pill: its number and name; dragged to renumber, right-clicked for its menu. */
function SessionPill({
  number,
  name,
  named,
  selected,
  phone,
  naming,
  springing,
  onSelect,
  onName,
  onDragStart,
  menuOpen,
  onMenu,
  menu,
}: {
  number: number;
  name: string;
  named: boolean;
  selected: boolean;
  phone: boolean;
  naming: boolean;
  springing: boolean;
  onSelect: () => void;
  onName: (name: string) => void;
  onDragStart: (e: ReactPointerEvent) => void;
  menuOpen: boolean;
  onMenu: (open: boolean) => void;
  menu: ReactNode;
}) {
  const down = useRef<{ x: number; y: number } | null>(null);
  const press = useLongPressMenu(() => onMenu(true));
  // A pill drawn already being named (a frame of the design) is not focused: nothing typed yet.
  const focus = useShown().naming === undefined;
  return (
    <li
      className="relative shrink-0"
      data-drop="pill"
      data-session={number - 1}
      data-testid="session-pill"
      data-selected={selected || undefined}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(true);
      }}
      onPointerDown={(e) => {
        press.onPointerDown(e);
        if (e.pointerType !== "touch") down.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        const d = down.current;
        if (d && e.buttons === 1 && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) {
          down.current = null;
          onDragStart(e);
        }
      }}
      onPointerUp={() => {
        down.current = null;
        press.onPointerUp();
      }}
      onPointerCancel={press.onPointerCancel}
    >
      <div
        className={cn(
          "relative flex items-center gap-2 overflow-hidden rounded-full py-1 pr-4 pl-1",
          phone ? "h-12" : "h-11",
          selected ? "bg-primary text-primary-foreground" : "bg-muted text-foreground",
        )}
      >
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums",
            selected ? "bg-foreground text-background" : "bg-background text-foreground",
          )}
        >
          {number}
        </span>
        {naming ? (
          <Input
            autoFocus={focus}
            className="h-8 w-40 border-transparent bg-transparent shadow-none"
            aria-label={t("gym.programs.builder.sessionName", { n: number })}
            placeholder={t("gym.programs.builder.name")}
            defaultValue={named ? name : ""}
            onBlur={(e) => onName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") onName(named ? name : "");
            }}
          />
        ) : (
          <Pressable
            className="text-base font-medium whitespace-nowrap after:absolute after:inset-0"
            press={{
              onClick: onSelect,
              "aria-current": selected ? "true" : undefined,
              "aria-label": named
                ? t("gym.programs.builder.pill", { n: number, name })
                : t("gym.programs.sessionN", { n: number }),
            }}
          >
            {name}
          </Pressable>
        )}
        <SpringBar on={springing} />
      </div>
      <DropdownMenu open={menuOpen} onOpenChange={onMenu} modal={false}>
        <DropdownMenuTrigger asChild>
          <span aria-hidden tabIndex={-1} className="absolute bottom-0 left-4 size-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          {menu}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

/** The program's name (⋯ → Program name), a dialog of the shared parts. */
function ProgramNameDialog({
  open,
  onOpenChange,
  title,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(title);
  useEffect(() => {
    if (open) setName(title);
  }, [open, title]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("gym.programs.programName")}</DialogTitle>
        </DialogHeader>
        <Input
          aria-label={t("gym.programs.programName")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("gym.programs.cancel")}
          </Button>
          <Button disabled={!name.trim()} onClick={() => onSave(name)}>
            {t("gym.programs.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
