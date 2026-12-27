// The library's blocks and sessions, as pure functions (stage 100): what a saved block or session
// holds, whether two hold the same exercises, and how what is typed in the Add box is matched.
// Nothing here knows who a program is for: a class's, one person's and an online program's
// sessions are all blocks, so each can save to the library and add from it.
import type { Block, Item, Prescription, SetTarget } from "./layout.ts";

/** A block, or a whole session of blocks. */
export const LIBRARY_KINDS = ["block", "session"] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

/** A library item's content (`programs.libraryitem.content`): one block, or a session's blocks. */
export interface LibraryContent {
  blocks: Block[];
}

/** The most blocks a session holds, and so a library session. */
export const MAX_LIBRARY_BLOCKS = 10;

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const letterOf = (index: number) =>
  index < 26
    ? (LETTERS[index] as string)
    : `${LETTERS[Math.floor(index / 26) - 1]}${LETTERS[index % 26]}`;

/** Blocks lettered A, B, C in order and their cards A1, A2, B1: how the library keeps them. */
export function lettered(blocks: readonly Block[]): Block[] {
  return blocks.map((block, b) => {
    const letter = letterOf(b);
    return {
      ...block,
      label: letter,
      items: block.items.map((item, i) => ({ ...item, label: `${letter}${i + 1}` })),
    };
  });
}

/** Every prescription an item holds, whatever its kind (a progression item holds none). */
export function itemPrescriptions(item: Item): Prescription[] {
  if (item.kind === "all") return item.exercises;
  if (item.kind === "progression") return [];
  return [
    ...(item.exercises ?? []),
    ...item.levels.flatMap((level) => (level.mode === "one" ? [level.exercise] : level.exercises)),
  ];
}

/** The bank exercises blocks use, in the order they are written, each once. */
export function exercisesOf(blocks: readonly Block[]): string[] {
  const ids = blocks.flatMap((b) =>
    b.items.flatMap((item) => itemPrescriptions(item).map((p) => p.exercise)),
  );
  return [...new Set(ids)];
}

/** The progressions blocks name, each once. */
export function progressionsOf(blocks: readonly Block[]): string[] {
  return [
    ...new Set(
      blocks.flatMap((b) =>
        b.items.flatMap((item) => (item.kind === "progression" ? [item.progression] : [])),
      ),
    ),
  ];
}

/** What blocks are made of, whatever their names and sets: their exercises and progressions. */
export function madeOf(blocks: readonly Block[]): string {
  return [...exercisesOf(blocks), ...progressionsOf(blocks).map((p) => `p:${p}`)].sort().join("|");
}

/** Whether two hold the same exercises (and at least one). */
export function sameExercises(a: readonly Block[], b: readonly Block[]): boolean {
  const made = madeOf(a);
  return made !== "" && made === madeOf(b);
}

/** Blocks without the mark of where they came from: what the library keeps and compares. */
export function withoutMark(blocks: readonly Block[]): Block[] {
  return blocks.map(({ library: _mark, ...block }) => block);
}

/** Whether two are written the same: the same blocks, cards and sets, whatever their letters. */
export function sameWritten(a: readonly Block[], b: readonly Block[]): boolean {
  return JSON.stringify(lettered(withoutMark(a))) === JSON.stringify(lettered(withoutMark(b)));
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** One item of a list of library items, as these functions read it. */
export interface LibraryShape {
  id: string;
  kind: LibraryKind;
  name: string;
  blocks: Block[];
}

/**
 * The library's item that what is being saved already is: one of its kind with the same name, or
 * failing that one with the same exercises.
 */
export function alreadyIn<T extends LibraryShape>(
  library: readonly T[],
  kind: LibraryKind,
  name: string,
  blocks: readonly Block[],
): T | null {
  const ofKind = library.filter((item) => item.kind === kind);
  return (
    ofKind.find((item) => sameName(item.name, name)) ??
    ofKind.find((item) => sameExercises(item.blocks, blocks)) ??
    null
  );
}

/** Whether the library has one of this kind with this name. */
export function nameTaken(
  library: readonly LibraryShape[],
  kind: LibraryKind,
  name: string,
  but?: string,
): boolean {
  return library.some((item) => item.kind === kind && item.id !== but && sameName(item.name, name));
}

/** A set with no kilograms: a class program carries none (ADR 1300). */
function withoutLoad(set: SetTarget): SetTarget {
  if (!("load" in set)) return set;
  const { load: _, ...rest } = set as SetTarget & { load?: unknown };
  return rest as SetTarget;
}

const prescriptionWithoutLoads = (p: Prescription): Prescription => ({
  ...p,
  sets: p.sets.map(withoutLoad),
});

/** Blocks with their kilograms left out, as a class program takes them. */
export function withoutLoads(blocks: readonly Block[]): Block[] {
  return blocks.map((block) => ({
    ...block,
    items: block.items.map((item): Item => {
      if (item.kind === "all") {
        return { ...item, exercises: item.exercises.map(prescriptionWithoutLoads) };
      }
      if (item.kind === "progression") {
        return {
          ...item,
          levels: item.levels.map((l) => ({
            ...l,
            sets: l.sets.map(withoutLoad),
            ...(l.exercises ? { exercises: l.exercises.map(prescriptionWithoutLoads) } : {}),
          })),
        };
      }
      return {
        ...item,
        ...(item.exercises ? { exercises: item.exercises.map(prescriptionWithoutLoads) } : {}),
        levels: item.levels.map((level) =>
          level.mode === "one"
            ? { ...level, exercise: prescriptionWithoutLoads(level.exercise) }
            : { ...level, exercises: level.exercises.map(prescriptionWithoutLoads) },
        ),
      };
    }),
  }));
}

/**
 * How well what is typed matches something that can be added: 0 its name starts with it, 1 its
 * name (or whose it is) has it, 2 something inside it has it, 3 no match. Nothing typed matches
 * everything.
 */
export function matchRank(
  query: string,
  found: { name: string; about?: string | null; inside?: readonly string[] },
): 0 | 1 | 2 | 3 {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const name = found.name.toLowerCase();
  if (name.startsWith(q)) return 0;
  if (name.includes(q) || (found.about ?? "").toLowerCase().includes(q)) return 1;
  return (found.inside ?? []).some((x) => x.toLowerCase().includes(q)) ? 2 : 3;
}

/**
 * How a block is written, as a short mark: its name, cards and sets, whatever its letter and
 * whatever kilograms a person's program adds (the library keeps none). Two blocks written the
 * same have the same mark.
 */
export function writtenMark(block: Block): string {
  const [plain] = lettered(withoutLoads(withoutMark([block])));
  const text = JSON.stringify(plain);
  // FNV-1a, 32 bits: a mark to compare, not a secret.
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/** Blocks marked as the library's, as they are written now. */
export function markedFromLibrary(blocks: readonly Block[]): Block[] {
  return blocks.map((block) => ({ ...block, library: writtenMark(block) }));
}

/**
 * What a block says of the library: nothing (it never came from it), `library` (as the library
 * has it) or `changed` (written over since).
 */
export function libraryState(block: Block): "library" | "changed" | null {
  if (!block.library) return null;
  return writtenMark(block) === block.library ? "library" : "changed";
}
