// The Add box and the library, as pure functions over a session (stage 100): blocks put in at a
// place and taken out again, what an add puts in for each kind of result, and where the sets of
// two that hold the same exercises differ. Nothing here knows who the program is for: a class's,
// one person's and an online program's sessions are edited the same way.
import type { Block, Item, Session } from "../layout.ts";
import {
  itemPrescriptions,
  lettered,
  sameExercises,
  sameWritten,
  withoutLoads,
} from "../library.ts";
import { t } from "../messages/en.ts";
import { cardSummary } from "./class-builder.ts";

export {
  alreadyIn,
  exercisesOf,
  type LibraryContent,
  type LibraryKind,
  type LibraryShape,
  lettered,
  libraryState,
  MAX_LIBRARY_BLOCKS,
  markedFromLibrary,
  matchRank,
  nameTaken,
  sameExercises,
  sameWritten,
  withoutLoads,
  withoutMark,
  writtenMark,
} from "../library.ts";

/** The most blocks a session holds (the layout's limit). */
export const MAX_SESSION_BLOCKS = 10;

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** How many more blocks a session can take. */
export const roomFor = (session: Session) =>
  Math.max(0, MAX_SESSION_BLOCKS - session.blocks.length);

/**
 * Blocks put into a session before the block at `at` (its length: after the last), the session's
 * own from then on, lettered in their new places. `noLoads` leaves their kilograms out, as a
 * class program takes them.
 */
export function insertBlocks(
  session: Session,
  at: number,
  blocks: readonly Block[],
  noLoads = false,
): Session {
  const place = Math.max(0, Math.min(at, session.blocks.length));
  const added = clone(noLoads ? withoutLoads(blocks) : [...blocks]);
  return {
    ...session,
    blocks: lettered([...session.blocks.slice(0, place), ...added, ...session.blocks.slice(place)]),
  };
}

/**
 * What one add puts into a session: as many of the blocks as the session has room for, before
 * the block at `at`. `left` is how many did not fit. Null when nothing goes in (no blocks to add,
 * or a full session), so nothing is recorded as added.
 */
export function addInto(
  session: Session,
  at: number,
  blocks: readonly Block[],
  noLoads = false,
): { session: Session; at: number; count: number; left: number } | null {
  const fits = blocks.slice(0, roomFor(session));
  if (!fits.length) return null;
  const place = Math.max(0, Math.min(at, session.blocks.length));
  return {
    session: insertBlocks(session, place, fits, noLoads),
    at: place,
    count: fits.length,
    left: blocks.length - fits.length,
  };
}

/** A session without `count` of its blocks from `at`: what one Undo takes out. */
export function removeBlocks(session: Session, at: number, count: number): Session {
  return {
    ...session,
    blocks: lettered(session.blocks.filter((_, i) => i < at || i >= at + count)),
  };
}

/** `count` blocks from `at` replaced by others ("Use that one"). */
export function replaceBlocks(
  session: Session,
  at: number,
  count: number,
  blocks: readonly Block[],
  noLoads = false,
): Session {
  return insertBlocks(removeBlocks(session, at, count), at, blocks, noLoads);
}

/** An empty block by its name: what the Add box's last row starts. */
export function blankBlock(name: string): Block {
  const trimmed = name.trim().slice(0, 60);
  return { label: "", ...(trimmed ? { name: trimmed } : {}), items: [] };
}

/** A block of one card: what an exercise added on its own becomes. */
export function blockOfCard(item: Item): Block {
  return { label: "", items: [item] };
}

/** What was added by one add, as the places of its blocks: enough to take it out again. */
export interface Added {
  at: number;
  count: number;
}

/** The adds still in place after one of them is taken out: those after it move up. */
export function withoutAdded<A extends Added>(adds: readonly A[], gone: A): A[] {
  return adds
    .filter((a) => a !== gone)
    .map((a) => (a.at > gone.at ? { ...a, at: a.at - gone.count } : a));
}

/** The adds after another goes in at `at`: those at or after it move down. */
export function withAdded<A extends Added>(adds: readonly A[], next: A): A[] {
  return [...adds.map((a) => (a.at >= next.at ? { ...a, at: a.at + next.count } : a)), next];
}

/** A block as written, whatever its letter: the letters follow the places. */
const unlettered = (block: Block) =>
  JSON.stringify(block, (key, value) => (key === "label" ? undefined : value));

/**
 * The adds still to be taken out on their rows after a change to the session: one whose blocks
 * are as they were added stays, at the place they are in now; one whose block was written in,
 * removed or parted is no longer taken out by a press on Undo (the agreed mock-up's rule).
 */
export function addsKept<A extends Added>(
  adds: readonly A[],
  before: readonly Block[],
  after: readonly Block[],
): A[] {
  const now = after.map(unlettered);
  return adds.flatMap((add) => {
    const run = before.slice(add.at, add.at + add.count).map(unlettered);
    if (run.length !== add.count) return [];
    let found = -1;
    for (let j = 0; j + run.length <= now.length; j++) {
      if (!run.every((b, i) => now[j + i] === b)) continue;
      // The same block twice in a session: the nearer one is this add's.
      if (found < 0 || Math.abs(j - add.at) < Math.abs(found - add.at)) found = j;
    }
    return found < 0 ? [] : [{ ...add, at: found }];
  });
}

/** One exercise whose sets differ between what is being saved and what the library has. */
export interface SetsApart {
  exercise: string;
  name: string;
  here: string;
  there: string;
}

/** Each exercise's sets as a card's summary reads them, by exercise, in the order written. */
function setsOf(blocks: readonly Block[]): Map<string, string> {
  const found = new Map<string, string>();
  for (const block of blocks) {
    const inRounds = block.format?.kind === "rounds" || (block.rounds ?? 0) > 1;
    for (const item of block.items) {
      for (const p of itemPrescriptions(item)) {
        const text = cardSummary(p, inRounds).text;
        found.set(p.exercise, found.has(p.exercise) ? `${found.get(p.exercise)}, ${text}` : text);
      }
    }
  }
  return found;
}

/**
 * The exercises both hold whose sets differ. An exercise only one of them holds is not a
 * difference of sets (the two then hold different exercises, which `sameExercises` says).
 */
export function setsApart(
  here: readonly Block[],
  there: readonly Block[],
  name: (exercise: string) => string,
): SetsApart[] {
  const other = setsOf(there);
  return [...setsOf(here)]
    .filter(([exercise]) => other.has(exercise))
    .map(([exercise, sets]) => ({
      exercise,
      name: name(exercise),
      here: sets,
      there: other.get(exercise) as string,
    }))
    .filter((e) => e.here !== e.there);
}

/** How what is being saved stands to the library's one it was matched with. */
export type SameAs = "identical" | "sets" | "written" | "exercises";

/**
 * What the "already in the library" dialog says of the two: written the same; the same exercises
 * with different sets; the same exercises and sets, written differently (its name, its rounds);
 * or different exercises under the one name.
 */
export function sameAs(here: readonly Block[], there: readonly Block[]): SameAs {
  if (sameWritten(there, here)) return "identical";
  if (!sameExercises(there, here)) return "exercises";
  return setsApart(here, there, (id) => id).length ? "sets" : "written";
}

/** The name a session is saved to the library under, until the coach changes it. */
export function sessionSaveName(program: string, session: Pick<Session, "name">, number: number) {
  // Its own name when it has one (stage 101), else the program's name and its number.
  const own = session.name?.trim();
  return own || [program.trim(), String(number)].filter(Boolean).join(" ");
}

/** What the "Save to library" dialog does when a button is pressed. */
export interface LibraryStep {
  /** "Save as new" has been chosen: from now on the name is asked for, never the three answers. */
  asNew: boolean;
  /** Ask the host now; false: ask the coach for another name first. */
  send: boolean;
  answer?: "update" | "new";
}

/**
 * The dialog's next step (review 2, finding 4): Save (the name form), "Update it" or "Save as new".
 * "Save as new" under the name the other one has asks for a name first, and every Save after it
 * is sent as new, so the host does not answer with the three choices again.
 */
export function libraryStep(
  pressed: "save" | "update" | "new",
  state: { asNew: boolean; typed: string; sameName: string | null },
): LibraryStep {
  if (pressed === "update") return { asNew: state.asNew, send: true, answer: "update" };
  if (pressed === "save") {
    return state.asNew ? { asNew: true, send: true, answer: "new" } : { asNew: false, send: true };
  }
  const taken =
    state.sameName !== null &&
    state.sameName.trim().toLowerCase() === state.typed.trim().toLowerCase();
  return taken ? { asNew: true, send: false } : { asNew: true, send: true, answer: "new" };
}

/**
 * On a field that puts its words in the program as it is left (a set's number, a note) and shows
 * the program's again after: with nothing typed since, Cmd Z in it is the editor's. In any other
 * field it stays the field's own: a name being changed, a search, one that is not the editor's.
 */
export const KEPT_AS_LEFT = { "data-kept-as-left": true } as const;

/**
 * What a key does in an editor with the Add box (the class builder, the Library editor): Cmd K
 * opens the box, Cmd Z undoes and Shift Cmd Z redoes. Neither acts behind a dialog or a menu open
 * over the editor (review 2, finding 5), and Cmd Z in a field is the field's own (`typing`),
 * except in one with nothing typed since its last words went into the program.
 */
export function editorKey(press: {
  key: string;
  command: boolean;
  shift: boolean;
  /** A dialog or a menu is open over the editor. */
  overlay: boolean;
  enabled: boolean;
  /** In a field whose own undo it is (or, with Shift, its redo). */
  typing: boolean;
}): "open" | "undo" | "redo" | null {
  if (!press.command || press.overlay) return null;
  const key = press.key.toLowerCase();
  if (key === "k") return press.enabled ? "open" : null;
  if (key !== "z") return null;
  if (press.typing) return null;
  return press.shift ? "redo" : "undo";
}

/**
 * Undo of a library item's delete (review 2, finding 6): null once it is back, else what to tell
 * the person, the host's words when it gives them (a name taken while it was in the Trash).
 */
export async function undoDelete(restore: () => Promise<unknown>): Promise<string | null> {
  try {
    await restore();
    return null;
  } catch (error) {
    const said = (error as { message?: unknown } | null)?.message;
    return typeof said === "string" && said.trim() ? said : t("gym.programs.library.notRestored");
  }
}
