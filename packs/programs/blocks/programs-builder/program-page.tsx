// The program builder (stage 93 step 21, ADR 1300; one builder for every kind of program since
// stage 101, ADR 1360): the session screen of a program, an Editor (docs/screen-standards.md). Its
// header names the week and session, says whether the working copy is saved, and holds undo, redo,
// the reorder view (⇅), Publish with its count of changes, the whole program and ⋯ (versions). Under
// it the phase strip (a tile a week, repeats striped with ↻) and the week's session tabs, then
// the session (class-session.tsx) or its reorder view (class-reorder.tsx). One undo stack covers
// every edit on the page (⌘Z, ⇧⌘Z), its tooltips naming the change. The working copy saves as it
// changes (`useWorkingCopy`); a live program's changes wait for Publish, which lists them
// (`publishChanges`) with Discard. It holds no rules: every change is the pack client's pure
// functions over the layout, the host's schema says what a layout may hold, and who may publish is
// the host's (offered from `access.mine`).
//
// It does not know whose program it is. What differs between a class's, a client's and an online
// program is its edge (`ProgramEdge`), given by class-builder.tsx, client-builder.tsx and
// online-builder.tsx: the line under the title, whether sets carry kilograms, how a session's tab
// reads, whether there is a Publish, and what the ⋯ menu adds.

import { formatDay } from "@composable-os/client";
import type { Prescription } from "@composable-os/pack-programs/client";
import {
  addSession,
  addWeek,
  changeWords,
  copySessionInto,
  duplicateSession,
  emptyBlocks,
  emptyBlockWords,
  exercisesIn,
  type Layout,
  makeWeekDifferent,
  markedFromLibrary,
  moveBlock,
  moveCard,
  moveCardTo,
  moveSession,
  type ProgramsHooks,
  publishChanges,
  pushEdit,
  putInPhase,
  rebaseUndo,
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
  sessionFilled,
  sessionPills,
  sessionPlace,
  sessionSaveName,
  sourceWeek,
  tooMany,
  type UndoStack,
  undo,
  undoLabel,
  undoStack,
  type Warmup,
  type WeekTile,
  warmupFilled,
  weekTiles,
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
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Alert, AlertAction, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  DropdownMenu,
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
import {
  PageBack,
  PageBackMark,
  PageHeader,
  pageWidthStyle,
} from "../ui-page-layout/page-layout.tsx";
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
import { AddPalette } from "./add-palette.tsx";
import {
  type Dragged,
  type DropTarget,
  ReorderView,
  SpringBar,
  useDrag,
} from "./class-reorder.tsx";
import { type BlockTools, SessionBody, useShown } from "./class-session.tsx";
import { PhaseMenu, PhasePicker, phaseStripes, phaseTint, usePhaseList } from "./phase-labels.tsx";
import { SaveToLibrary, type Saving } from "./save-to-library.tsx";
import { useSessionReads } from "./session-reads.tsx";
import { useAddBox } from "./use-add-box.ts";
import { WholeProgram } from "./whole-program.tsx";

/** The hooks the builder calls (its working copy is the editor's, handed in). */
export type ProgramPageHooks = Pick<
  ProgramsHooks,
  | "useAddToBank"
  | "useBank"
  | "useExercises"
  | "useLibraryFind"
  | "useLibrarySave"
  | "useDeletePhase"
  | "usePhases"
  | "usePrograms"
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

export type WorkingCopy = ReturnType<ProgramsHooks["useWorkingCopy"]>;

/** One line of what Publish will change: where, and what. */
export interface EdgeChange {
  id: string;
  where: string;
  what: string;
}

/**
 * What is a program's own at the builder's edge: a class's, a client's or an online program's.
 * The page reads it and knows nothing else of whose the program is.
 */
export interface ProgramEdge {
  /** The stored kind of the programs a new one can be copied from (`class`, `client`, `course`). */
  kind: "class" | "client" | "course";
  /** The line under the title: `Handstands · Nov–Dec`, `Nina Kowalski · Mon, Thu`. */
  subtitle: string | null;
  /** Sets carry kilograms. A class program's never do (ADR 1300). */
  loads: boolean;
  /**
   * How a session's tab reads when it is not a number: a client's training day, or the days
   * a class runs it (`Mon`, `Monday`).
   * Null for a place with no day of its own; absent, every session is numbered.
   */
  tab?: ((index: number) => { short: string; long: string } | null) | undefined;
  /**
   * Whether the program is published (a class's and an online program's, which reach many people
   * at once). Without it a save is all there is: `saved` is told each time the working copy is.
   */
  publish: boolean;
  /** More of what Publish will change, beside the layout's (a class's "Same session every day"). */
  changes?: readonly EdgeChange[] | undefined;
  /**
   * After Publish: bring whoever runs the program up to it. A throw is shown as `notUpdated` with
   * Try again, which calls it once more.
   */
  published?: (() => Promise<void>) | undefined;
  /** The words shown when `published` failed. */
  notUpdated?: string | undefined;
  /** The working copy was saved (a program with no Publish): bring its sessions up to it. */
  saved?: (() => void) | undefined;
  /** More of the ⋯ menu, under the program's name. */
  menu?: ReactNode;
  /** False where the person may not read the gym's phases (a coach): none are asked for. */
  phases?: boolean | undefined;
  /** Where "back" goes when it is not the list of programs: `Clients`, `Online`. */
  back?: string | undefined;
  /** The week and session it opens on (each from 0); left out, the first. */
  startAt?: { week: number; session: number } | undefined;
  /** Told the week and session in view (each from 0), at the start and as it changes. */
  onPlace?: ((place: { week: number; session: number }) => void) | undefined;
  /** What a person did at an exercise, beside what is planned (a client's program). */
  did?:
    | ((exercise: string, planned: Prescription | null) => { words: string; off: boolean } | null)
    | undefined;
  /** Beside the session tabs: whose log is beside the plan (a small group). */
  aside?: ReactNode;
  /** Whose program it is, by first name: a library block written over reads "Changed for Nina". */
  changedFor?: string | undefined;
}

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

type Mode = "session" | "reorder" | "whole";

export function ProgramPage({
  programs,
  programId,
  copy,
  edge,
  backHref,
  onBack,
}: {
  programs: ProgramPageHooks;
  programId: string;
  copy: WorkingCopy;
  edge: ProgramEdge;
  backHref?: string | undefined;
  onBack?: (() => void) | undefined;
}) {
  const phone = useIsMobile() ?? false;
  const layout = copy.layout as Layout;
  const title = copy.title;

  // --- What it reads ---
  const { progressions, warmups, library, lookup } = useSessionReads(programs, exercisesIn(layout));
  const phases = usePhaseList(programs, edge.phases !== false);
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
  const subtitle = edge.subtitle;

  const phaseOf = (id: string | null) => phases.find((p) => p.id === id);

  // --- Where the coach is, and what is open (the app opens it at the start: `ClassBuilderShown`) ---
  const start = useShown();
  const [place, setPlace] = useState(start.place ?? edge.startAt ?? { week: 0, session: 0 });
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
  const [toast, setToast] = useState<{ words: string } | null>(
    start.toast ? { words: start.toast } : null,
  );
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
  const [namingProgram, setNamingProgram] = useState(false);
  // ⋯ → Program name opens the field once the menu has closed: an open menu keeps the focus.
  const nameNext = useRef(false);
  const [said, setSaid] = useState<string | null>(null);
  /** Publish refused (a block with no exercises): shown where the status is until the next edit. */
  const [refused, setRefused] = useState<{ words: string; layout: Layout } | null>(null);
  const springFrom = useRef<{ week: number; session: number } | null>(null);
  /** What is being saved to the library, and the blocks of the session it is (to use that one). */
  const [saving, setSaving] = useState<(Saving & { at: number }) | null>(null);
  /** Something said that Undo does not take back (saved to the library). */
  const [notice, setNotice] = useState<string | null>(null);
  /** Published, and whoever runs it was not brought up to it. */
  const [notUpdated, setNotUpdated] = useState(false);
  const [updating, setUpdating] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  const week = Math.min(place.week, layout.weeks.length - 1);
  const written = sourceWeek(layout, week);
  const sessions = layout.weeks[written]?.sessions ?? [];
  const sessionIndex = Math.min(place.session, Math.max(0, sessions.length - 1));
  const session = sessions[sessionIndex];
  const tiles = weekTiles(layout);
  const pills = sessionPills(layout, week);

  // --- Edits and undo ---
  // What was saved somewhere else and came in is under the coach's own steps, not one of them.
  const base = useMemo(
    () => rebaseUndo<Doc>(stack ?? undoStack({ layout, title }), { layout, title }),
    [stack, layout, title],
  );
  const stackNow = useRef(base);
  stackNow.current = base;
  const apply = (next: Doc) => {
    if (!same(next.layout, layout)) copy.change(next.layout);
    if (next.title !== title) copy.rename(next.title);
  };
  /** The open session's blocks in another state of the program. */
  const blocksAt = (l: Layout) => l.weeks[written]?.sessions[sessionIndex]?.blocks ?? [];
  /** Another step done or taken back. A toast's Undo is for the step its words name: it goes. */
  const step = (next: UndoStack<Doc>) => {
    setStack(next);
    setToast(null);
  };
  /** Whether it was made: one the host would refuse, for too many of something, is not. */
  const edit = (next: Layout, label: string): boolean => {
    const full = tooMany(next);
    if (full && !tooMany(layout)) {
      setToast(null);
      setSaid(full);
      setNotice(full);
      return false;
    }
    step(pushEdit(base, { layout: next, title }, label));
    copy.change(next);
    // What was added stays to be taken out on its row until it is itself written in.
    box.edited(session?.blocks ?? [], blocksAt(next));
    return true;
  };
  const rename = (next: string) => {
    if (!next.trim() || next === title) return;
    step(pushEdit(base, { layout, title: next.trim() }, changeWords.renamed(title, next.trim())));
    copy.rename(next.trim());
  };
  // --- The Add box (stage 100): the add, Undo on its row and the keys are the shared hook's ---
  const box = useAddBox({
    root,
    session: session ?? null,
    layout,
    others,
    // A class program's sets are written without loads (ADR 1300); a person's keep theirs.
    noLoads: !edge.loads,
    enabled: mode === "session",
    steps: base.past.length,
    write: (next, label) => {
      const l = clone(layout);
      const target = l.weeks[written];
      if (!target) return base.past.length;
      target.sessions[sessionIndex] = next;
      const pushed = pushEdit(base, { layout: l, title }, label);
      step(pushed);
      copy.change(l);
      return pushed.past.length;
    },
    undo: () => {
      const s = undo(base);
      if (s === base) return null;
      step(s);
      apply(s.present);
      return blocksAt(s.present.layout);
    },
    redo: () => {
      const s = redo(base);
      if (s === base) return;
      step(s);
      apply(s.present);
    },
    say: (words, show) => {
      setSaid(words);
      if (show === "undo") setToast({ words });
      else if (show === "words") {
        setToast(null);
        setNotice(words);
      }
    },
    start: { query: start.palette },
  });
  const { at, setAt, adding, query, setQuery, adds, lit } = box;
  const doUndo = box.undo;
  const doRedo = box.redo;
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

  /** Said once a change went over something already written, with Undo. */
  const sayReplaced = (name: string) =>
    setToast({ words: t("gym.programs.nameReplaced", { name }) });
  /** A warm-up in the open session, over the one there. */
  const putWarmup = (warmup: Warmup) => {
    if (!session) return;
    editSession({ ...session, warmup }, t("gym.programs.warmupChanged"));
    if (warmupFilled(session.warmup) && !same(session.warmup, warmup))
      sayReplaced(t("gym.programs.builder.warmup"));
  };
  /** A session's blocks and warm-up copied into another, over what is there. */
  const copyInto = (from: typeof place, to: typeof place, label: string) => {
    const over = layout.weeks[sourceWeek(layout, to.week)]?.sessions[to.session];
    const next = copySessionInto(layout, from, to);
    if (!edit(next, label)) return;
    if (sessionFilled(over) && !same(next, layout))
      sayReplaced(
        `${t("gym.programs.weekN", { n: to.week + 1 })} · ${over?.name ?? placeName(to.session)}`,
      );
  };

  const blockCount = session?.blocks.length ?? 0;
  const openPalette = (i: number) => {
    setToast(null);
    box.open(i);
  };
  const blockTools: BlockTools = {
    lit,
    libraryWords: (state) =>
      state === "library"
        ? t("gym.programs.block.library")
        : edge.changedFor
          ? t("gym.programs.block.changedFor", { name: edge.changedFor })
          : t("gym.programs.block.changed"),
    undo: box.undoOn,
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
      setToast({ words: changeWords.removed(name) });
    },
  };
  // Another week or session: nothing is half added there. A session just made opens the Add box, as
  // a place to add a block does.
  const addingTo = useRef(false);
  const placeKey = `${written}-${sessionIndex}-${mode}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the place is what changes it
  useEffect(() => {
    box.reset();
    if (addingTo.current) openPalette(0);
    addingTo.current = false;
  }, [placeKey]);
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
  // The arrow keys move the place the next add goes.
  const addKeys = useRef({ at, setAt, blockCount, adding, mode });
  addKeys.current = { at, setAt, blockCount, adding, mode };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const now = addKeys.current;
      if (now.mode !== "session") return;
      if (document.querySelector("[role=dialog], [role=menu]")) return;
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
      now.setAt(next);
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
  /** What a session is called: the day it runs, or its number (`sessionPlace`). */
  const placeName = (i: number) =>
    sessionPlace((n) => edge.tab?.(n)?.long ?? null, i, Math.max(pills.length, i + 1));
  const changes = current
    ? [
        ...publishChanges(
          publishedLayout,
          layout,
          lookup.name,
          (id) => phaseOf(id)?.name ?? id,
          placeName,
        ),
        ...(published.data ? (edge.changes ?? []) : []),
      ]
    : [];
  const live = edge.publish && Boolean(current);
  const offerPublish = edge.publish && offered && (!live || changes.length > 0);
  /**
   * Whoever runs it brought up to the published version (the edge's). When that fails the program
   * is published and they still hold the sessions they had: the coach is told, and tries again.
   */
  const doRefresh = async () => {
    if (!edge.published) return;
    setUpdating(true);
    try {
      await edge.published();
      setNotUpdated(false);
    } catch {
      setNotUpdated(true);
    } finally {
      setUpdating(false);
    }
  };
  // A program with no Publish: each save is told to its edge, which brings its sessions up to it.
  const savedAs = useRef(copy.state);
  const tellSaved = useRef(edge.saved);
  tellSaved.current = edge.saved;
  useEffect(() => {
    if (savedAs.current !== "saved" && copy.state === "saved") tellSaved.current?.();
    savedAs.current = copy.state;
  }, [copy.state]);
  // Left with a change not saved yet: its edge is told once that has landed.
  const onceSaved = copy.onceSaved;
  useEffect(
    () => () => {
      if (savedAs.current === "saved") return;
      void onceSaved().then(() => tellSaved.current?.());
    },
    [onceSaved],
  );
  const tellPlace = useRef(edge.onPlace);
  tellPlace.current = edge.onPlace;
  useEffect(() => {
    tellPlace.current?.({ week: place.week, session: place.session });
  }, [place.week, place.session]);
  const doPublish = async () => {
    // A block may be empty while it is written; a program with one is not published.
    const empty = emptyBlocks(layout)[0];
    if (empty) {
      const words = emptyBlockWords(empty);
      setSaid(words);
      setRefused({ words, layout });
      setPublishing(false);
      return;
    }
    try {
      // The header says why it was not saved; the version before it is not published in its place.
      if (!(await copy.saveNow())) {
        setPublishing(false);
        return;
      }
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
    // One object: asked for twice it is the same restore, done once.
    const input = { object: "programs.program", id: programId, version };
    const done = await copy.putBack(async () => {
      const { record } = await restore.mutateAsync(input);
      const next = record.values.layout as Layout;
      const name = String(record.values.title ?? title);
      // What saving first may have brought in is already in the steps to undo.
      step(
        pushEdit(
          stackNow.current,
          { layout: next, title: name },
          t("gym.programs.versionRestored", { version }),
        ),
      );
      return record;
    });
    // What waits could not be saved, and the header says why.
    if (!done) return;
    setSaid(t("gym.programs.versionRestored", { version }));
  };

  /** The other's change in place of the coach's; undo brings the coach's back. */
  const takeTheirs = () => {
    const both = copy.settle("theirs");
    if (!both) return;
    const { doc, mine } = both;
    // Undone, the coach's change is back and the rest of the other's is still there.
    step(
      pushEdit(
        rebaseUndo<Doc>(base, { layout: mine.layout, title: mine.title }),
        { layout: doc.layout, title: doc.title },
        t("gym.programs.builder.tookTheirs"),
      ),
    );
  };

  // --- The header ---
  const untitled = title === t("gym.programs.untitledProgram") || !title.trim();
  const isNew =
    untitled &&
    layout.weeks.length === 1 &&
    (layout.weeks[0]?.sessions ?? []).every((s) => s.blocks.length === 0);
  // A named session keeps its number, or its day (stage 101): `Session 1 · Chest and shoulders`.
  const sessionName = session?.name
    ? `${placeName(sessionIndex)} · ${session.name}`
    : placeName(sessionIndex);
  const heading = isNew ? t("gym.programs.newProgram") : title;
  const sessionLine = `${t("gym.programs.weekN", { n: week + 1 })} · ${sessionName}`;
  const state = copy.state;
  const status =
    refused && refused.layout === layout ? (
      <span className="flex items-center gap-1.5">
        <FieldError className="text-sm" data-cos="part:programs.publishRefused">
          {refused.words}
        </FieldError>
      </span>
    ) : state === "refused" ? (
      <span className="flex items-center gap-1.5" data-testid="save-state">
        <CloudOffIcon className="size-4 text-muted-foreground" aria-hidden />
        <FieldError className="flex items-center gap-1 text-sm">
          {copy.message ?? t("gym.programs.builder.notSaved")} ·
          {copy.clash ? (
            <>
              <Pressable
                className="underline-offset-2 hover:underline"
                press={{ onClick: () => void copy.settle("mine") }}
              >
                {t("gym.programs.builder.keepMine")}
              </Pressable>
              ·
              <Pressable
                className="underline-offset-2 hover:underline"
                press={{ onClick: takeTheirs }}
              >
                {t("gym.programs.builder.useTheirs")}
              </Pressable>
            </>
          ) : (
            <Pressable
              className="underline-offset-2 hover:underline"
              press={{ onClick: () => void copy.saveNow() }}
            >
              {t("gym.programs.builder.retry")}
            </Pressable>
          )}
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
      <DropdownMenuContent
        align="end"
        className="w-80"
        data-testid="program-more"
        onCloseAutoFocus={(e) => {
          if (!nameNext.current) return;
          nameNext.current = false;
          e.preventDefault();
          setNamingProgram(true);
        }}
      >
        {edge.publish ? (
          <>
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
          </>
        ) : null}
        {isNew ? null : (
          <DropdownMenuItem
            onSelect={() => {
              nameNext.current = true;
            }}
          >
            {t("gym.programs.programName")}
          </DropdownMenuItem>
        )}
        {edge.menu}
        {session ? (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>{t("gym.programs.builder.warmup")}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem onSelect={() => putWarmup({})}>
                {t("gym.programs.builder.newWarmup")}
              </DropdownMenuItem>
              {warmups.length ? <DropdownMenuSeparator /> : null}
              {warmups.map((w) => (
                <DropdownMenuItem key={w.id} onSelect={() => putWarmup({ saved: w.id })}>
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
              if (!edit(addWeek(layout), changeWords.weekAdded())) return;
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
          short={edge.tab?.(i)?.short ?? null}
          name={pill.name ?? placeName(i)}
          named={Boolean(pill.name)}
          onRename={() => setNaming(i)}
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
                !name.trim()
                  ? t("gym.programs.nameTakenOff")
                  : pill.name
                    ? changeWords.renamed(pill.name, name.trim())
                    : t("gym.programs.builder.sessionNamed", {
                        session: placeName(i),
                        name: name.trim(),
                      }),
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
                  if (edit(duplicateSession(layout, i), changeWords.added(placeName(pills.length))))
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
                          copyInto(
                            { week, session: i },
                            { week: w.week, session: i },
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
                  edit(removeSession(layout, i), changeWords.removed(placeName(i)));
                  // The sessions after it each move up a day, so its day still has a session.
                  setToast({
                    words: t(
                      i < pills.length - 1
                        ? "gym.programs.builder.sessionDeletedLaterMoved"
                        : "gym.programs.builder.sessionDeleted",
                      { session: placeName(i) },
                    ),
                  });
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
            if (!edit(addSession(layout), changeWords.added(placeName(pills.length)))) return;
            setPlace({ week, session: pills.length });
            addingTo.current = true;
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
      {edge.aside ? <li className="shrink-0">{edge.aside}</li> : null}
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
    (p) => p.id !== programId && p.values.kind === edge.kind,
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
              copyInto(
                x,
                { week, session: sessionIndex },
                t("gym.programs.builder.copiedFrom", {
                  name: `${t("gym.programs.weekN", { n: x.week + 1 })} · ${x.s.name ?? placeName(x.session)}`,
                }),
              )
            }
          >
            {t("gym.programs.weekN", { n: x.week + 1 })} · {x.s.name ?? placeName(x.session)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <TooltipProvider delayDuration={300}>
      <div
        ref={root}
        style={pageWidthStyle("wide")}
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
          // The title stays on one line, cut short at its end; its tooltip has all of it.
          title={
            isNew ? (
              heading
            ) : (
              <ProgramName
                name={heading}
                naming={namingProgram}
                onNaming={setNamingProgram}
                onName={rename}
              />
            )
          }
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
              {edge.back ?? t("gym.programs.builder.programs")}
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
              days={edge.tab}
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
              loads={edge.loads}
              did={edge.did}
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
            onAdd={box.add}
            onClose={() => {
              box.close();
              if (at !== null) box.restOn(at);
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
            <span className="text-sm font-medium text-foreground">{toast.words}</span>
            <Pressable
              className="text-sm font-medium text-foreground underline underline-offset-2"
              press={{ onClick: doUndo }}
            >
              {t("gym.programs.builder.undo")}
            </Pressable>
          </div>
        ) : null}
        {notUpdated ? (
          <Alert
            variant="destructive"
            className="fixed bottom-6 left-6 z-30 w-auto max-w-md shadow-lg phone:inset-x-4 phone:bottom-36 phone:left-4"
            data-cos="part:programs.sessionsNotUpdated"
          >
            <AlertTitle className="line-clamp-none">
              {edge.notUpdated ?? t("gym.programs.sessionsNotUpdated")}
            </AlertTitle>
            <AlertAction>
              <Button
                variant="outline"
                size="sm"
                className="max-md:h-11"
                disabled={updating}
                onClick={() => void doRefresh()}
              >
                {t("gym.programs.tryAgain")}
              </Button>
            </AlertAction>
          </Alert>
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
              // The block that was saved is the library's from now on.
              if (saving.kind === "block") {
                const kept = session.blocks[saving.at];
                if (kept) {
                  editSession(
                    replaceBlocks(session, saving.at, 1, markedFromLibrary([kept]), false),
                    updated
                      ? t("gym.programs.library.updated", { name })
                      : t("gym.programs.library.saved", { name }),
                  );
                }
              }
              setSaving(null);
              setNotice(
                updated
                  ? t("gym.programs.library.updated", { name })
                  : t("gym.programs.library.saved", { name }),
              );
            }}
            onUse={(item) => {
              editSession(
                replaceBlocks(
                  session,
                  saving.at,
                  saving.blocks.length,
                  markedFromLibrary(item.blocks),
                  !edge.loads,
                ),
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

/** The longest name a session's tab takes. */
const SESSION_NAME_MAX = 40;

/**
 * A session's tab: its number (or its day) and name; dragged to renumber, right-clicked for its
 * menu. Its name is written on it: a double-click or F2 opens it with the words selected, Enter
 * or a press elsewhere keeps what is written, Escape leaves it as it was, and nothing written
 * gives the number back (stage 101; Rename in its menu does the same, for a phone).
 */
function SessionPill({
  number,
  short,
  name,
  named,
  onRename,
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
  /** What stands in the number's place: a client's training day (`Mon`). */
  short: string | null;
  name: string;
  named: boolean;
  onRename: () => void;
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
  // The tab is no narrower while it is written on.
  const tab = useRef<HTMLDivElement>(null);
  const width = useRef(0);
  if (!naming) width.current = tab.current?.getBoundingClientRect().width ?? width.current;
  // Escape leaves the name as it was: the blur that follows keeps nothing.
  const left = useRef(false);
  return (
    <li
      className="relative shrink-0"
      data-drop="pill"
      data-session={number - 1}
      data-testid="session-pill"
      data-selected={selected || undefined}
      onDoubleClick={naming ? undefined : onRename}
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
        ref={tab}
        className={cn(
          "relative flex items-center gap-2 overflow-hidden rounded-full py-1 pr-4 pl-1",
          phone ? "h-12" : "h-11",
          selected ? "bg-primary text-primary-foreground" : "bg-muted text-foreground",
        )}
        style={naming && width.current ? { minWidth: width.current } : undefined}
      >
        <span
          className={cn(
            "grid h-9 min-w-9 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums",
            short && "px-2.5",
            selected ? "bg-foreground text-background" : "bg-background text-foreground",
          )}
        >
          {short ?? number}
        </span>
        {naming ? (
          <Input
            autoFocus={focus}
            className="h-8 w-40 border-transparent bg-transparent shadow-none"
            aria-label={t("gym.programs.builder.sessionName", { n: number })}
            placeholder={t("gym.programs.builder.name")}
            maxLength={SESSION_NAME_MAX}
            defaultValue={named ? name : ""}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={(e) => {
              if (left.current) left.current = false;
              else onName(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                left.current = true;
                onName(named ? name : "");
              }
            }}
          />
        ) : (
          <Pressable
            className={cn(
              "max-w-56 truncate text-base font-medium whitespace-nowrap after:absolute after:inset-0 phone:max-w-40",
              selected && "after:cursor-text",
            )}
            press={{
              onClick: onSelect,
              onKeyDown: (e: ReactKeyboardEvent) => {
                if (e.key === "F2") {
                  e.preventDefault();
                  onRename();
                }
              },
              "aria-current": selected ? "true" : undefined,
              "aria-label": named
                ? t("gym.programs.builder.pill", { n: short ?? number, name })
                : name,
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

/**
 * The program's name in the header, changed where it stands: a double click, or ⋯ → Program
 * name. Enter or leaving the field keeps what was typed, Escape puts the old name back.
 */
function ProgramName({
  name,
  naming,
  onNaming,
  onName,
}: {
  name: string;
  naming: boolean;
  onNaming: (naming: boolean) => void;
  onName: (name: string) => void;
}) {
  const left = useRef(false);
  if (!naming)
    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: a double click is a shortcut; ⋯ → Program name does the same from the keyboard
      <span
        className="block min-w-0 max-w-full truncate"
        title={name}
        onDoubleClick={() => onNaming(true)}
      >
        {name}
      </span>
    );
  return (
    <Input
      autoFocus
      className="h-9 w-96 max-w-full"
      aria-label={t("gym.programs.programName")}
      defaultValue={name}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => {
        if (!left.current) onName(e.target.value);
        left.current = false;
        onNaming(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") left.current = true;
        if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
      }}
    />
  );
}
