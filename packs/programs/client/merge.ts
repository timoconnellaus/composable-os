// Two copies of one document changed apart, put together: what each changed from the copy both
// started with (`base`). Used when a program was saved somewhere else while it was open here
// (working-copy.ts), and to carry the undo steps over what came from there. Pure: no React.
//
// It never guesses. Where both changed the same thing, or it cannot tell which item of a list a
// change belongs to, that part is a clash: `mine` is kept in the result and `clash` is true, for the
// caller to ask about.

import type { Layout } from "../layout.ts";

export interface Merged<T> {
  value: T;
  /** Both changed the same part, so `value` holds mine there and theirs is not in it. */
  clash: boolean;
}

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v);

/** The same document: the order of an object's keys, and a key left undefined, do not count. */
export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => equal(v, b[i]));
  if (isObject(a) && isObject(b))
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => equal(a[k], b[k]));
  return false;
}

/** What an object is, more than what it holds: changed, its other values mean something else. */
const IDENTITY = ["kind", "exercise", "exercises", "progression"] as const;

/** The same things in the same places, whatever their values: nothing added, taken away or moved. */
export function sameShape(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => sameShape(v, b[i]));
  if (isObject(a) && isObject(b))
    return (
      IDENTITY.every((k) => typeof a[k] !== "string" || a[k] === b[k]) &&
      Object.keys({ ...a, ...b }).every((k) => sameShape(a[k], b[k]))
    );
  return Array.isArray(a) === Array.isArray(b);
}

export function merge<T>(base: T, mine: T, theirs: T): Merged<T> {
  if (equal(mine, theirs) || equal(base, theirs)) return { value: mine, clash: false };
  if (equal(base, mine)) return { value: theirs, clash: false };
  if (Array.isArray(base) && Array.isArray(mine) && Array.isArray(theirs)) {
    const list = mergeLists(base, mine, theirs);
    return { value: list.value as T, clash: list.clash };
  }
  if (isObject(base) && isObject(mine) && isObject(theirs)) {
    const other = (k: string) =>
      typeof base[k] === "string" && !(equal(base[k], mine[k]) && equal(base[k], theirs[k]));
    if (IDENTITY.some(other)) return { value: mine, clash: true };
    const value: Obj = {};
    let clash = false;
    for (const key of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const part = merge(base[key], mine[key], theirs[key]);
      if (part.value !== undefined) value[key] = part.value;
      clash ||= part.clash;
    }
    return { value: value as T, clash };
  }
  return { value: mine, clash: true };
}

/** A run of `base` (`from` up to `to`) that one side put `items` in place of. */
interface Hunk {
  from: number;
  to: number;
  items: unknown[];
}

function hunksOf(base: unknown[], side: unknown[]): Hunk[] {
  if (base.length === side.length)
    return side.flatMap((v, i) => (equal(v, base[i]) ? [] : [{ from: i, to: i + 1, items: [v] }]));
  // Items added or taken out: what both hold in the same order stays, the rest is what changed.
  let from = 0;
  while (from < base.length && from < side.length && equal(base[from], side[from])) from++;
  let end = 0;
  while (
    end < base.length - from &&
    end < side.length - from &&
    equal(base[base.length - 1 - end], side[side.length - 1 - end])
  )
    end++;
  const was = base.slice(from, base.length - end);
  const now = side.slice(from, side.length - end);
  const same = was.map((a) => now.map((b) => equal(a, b)));
  /** The most items `was` from `i` and `now` from `j` have in common, in order. */
  const common = Array.from({ length: was.length + 1 }, () => Array(now.length + 1).fill(0));
  const most = (i: number, j: number): number => common[i]?.[j] ?? 0;
  for (let i = was.length - 1; i >= 0; i--)
    for (let j = now.length - 1; j >= 0; j--)
      (common[i] as number[])[j] = same[i]?.[j]
        ? most(i + 1, j + 1) + 1
        : Math.max(most(i + 1, j), most(i, j + 1));
  const hunks: Hunk[] = [];
  let open: Hunk | null = null;
  for (let i = 0, j = 0; i < was.length || j < now.length; ) {
    if (same[i]?.[j]) {
      open = null;
      i++;
      j++;
      continue;
    }
    if (!open) {
      open = { from: from + i, to: from + i, items: [] };
      hunks.push(open);
    }
    if (j >= now.length || (i < was.length && most(i + 1, j) >= most(i, j + 1))) {
      i++;
      open.to++;
    } else open.items.push(now[j++]);
  }
  return hunks.flatMap((h) => paired(base, h));
}

/**
 * A run with items added or taken out, cut where an item was changed in its place: one that is the
 * same thing as only one of what is there now, and that as it. The others stay a run.
 */
function paired(base: unknown[], hunk: Hunk): Hunk[] {
  const was = base.slice(hunk.from, hunk.to);
  if (!was.length || was.length === hunk.items.length) return [hunk];
  const like = (a: unknown, b: unknown) =>
    exercisesOf(a).length > 0 && exercisesOf(b).length > 0 && sameThing(a, b);
  const out: Hunk[] = [];
  let [i, j] = [0, 0];
  const upTo = (toI: number, toJ: number) => {
    const items = hunk.items.slice(j, toJ);
    if (toI > i || items.length) out.push({ from: hunk.from + i, to: hunk.from + toI, items });
  };
  was.forEach((a, at) => {
    const found = hunk.items.flatMap((b, k) => (like(a, b) ? [k] : []));
    const k = found[0];
    if (k === undefined || found.length > 1 || k < j) return;
    if (was.filter((other) => like(other, hunk.items[k])).length > 1) return;
    upTo(at, k);
    out.push({ from: hunk.from + at, to: hunk.from + at + 1, items: [hunk.items[k]] });
    [i, j] = [at + 1, k + 1];
  });
  upTo(was.length, hunk.items.length);
  return out;
}

/** One item moved here from elsewhere in the list: not a change of the item that was here. */
const moved = (base: unknown[], at: number, now: unknown) =>
  base.some((v, i) => i !== at && equal(v, now));

/** The exercises (and progressions) something holds, however deep, in order. */
function exercisesOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(exercisesOf);
  if (!isObject(value)) return [];
  return Object.entries(value).flatMap(([key, v]) =>
    key === "exercise" || key === "progression"
      ? typeof v === "string"
        ? [v]
        : []
      : key === "exercises" && Array.isArray(v)
        ? v.flatMap((e) => (typeof e === "string" ? [e] : exercisesOf(e)))
        : exercisesOf(v),
  );
}

/**
 * Whether `now` is still what `was` in its place: its exercises, some added or taken out, or one of
 * several replaced. Otherwise something else took the place, and a change to what was there is not
 * a change to it. What holds no exercise (a set) is told by `moved` alone.
 */
function sameThing(was: unknown, now: unknown): boolean {
  const [a, b] = [exercisesOf(was), exercisesOf(now)];
  const within = (some: string[], all: string[]) => some.every((e) => all.includes(e));
  if (within(a, b) || within(b, a)) return true;
  return a.length > 1 && a.length === b.length && a.filter((e, i) => e !== b[i]).length <= 1;
}

/** One side moved items that hold exercises about, so a place no longer says which item it is. */
const reordered = (base: unknown[], side: unknown[]) =>
  base.length === side.length &&
  side.some(
    (v, i) =>
      !equal(v, base[i]) &&
      exercisesOf(v).length > 0 &&
      base.some((b, j) => j !== i && equal(v, b) && !equal(side[j], b)),
  );

function mergeLists(base: unknown[], mine: unknown[], theirs: unknown[]): Merged<unknown[]> {
  if (reordered(base, mine) || reordered(base, theirs)) return { value: mine, clash: true };
  const all = [
    ...hunksOf(base, mine).map((h) => ({ ...h, side: 0 })),
    ...hunksOf(base, theirs).map((h) => ({ ...h, side: 1 })),
  ].sort((a, b) => a.from - b.from || a.to - b.to);
  const value: unknown[] = [];
  let clash = false;
  let at = 0;
  const adds = (h: Hunk) => h.items.length > h.to - h.from;
  for (let i = 0; i < all.length; i++) {
    const hunk = all[i] as (typeof all)[number];
    const next = all[i + 1];
    value.push(...base.slice(at, hunk.from));
    at = hunk.to;
    const meets =
      next &&
      next.side !== hunk.side &&
      (next.from < hunk.to ||
        (next.from === hunk.from && next.to === hunk.to) ||
        // Both added items where the two touch: which goes first, or whether it is one, is not said.
        (next.from === hunk.to && adds(hunk) && adds(next)));
    if (!meets) {
      value.push(...hunk.items);
      continue;
    }
    // Both put in, or took out, the same: once.
    if (next.from === hunk.from && next.to === hunk.to && equal(next.items, hunk.items)) {
      value.push(...hunk.items);
      i++;
      continue;
    }
    // Both changed one item in place: what each changed inside it. Anything else (one took out or
    // added items where the other wrote) cannot be told apart.
    const single = (h: Hunk) => h.to - h.from === 1 && h.items.length === 1;
    const [a, b] = hunk.side === 0 ? [hunk, next] : [next, hunk];
    if (!single(a) || !single(b)) {
      // Something moved about besides: which item is where cannot be told.
      if (all.some((h) => h.items.some((now) => moved(base, h.from, now))))
        return { value: mine, clash: true };
      // Mine for as far as the two reach into each other; what was changed elsewhere stays.
      const tangled = [hunk];
      let end = hunk.to;
      const beside = (n: (typeof all)[number]) =>
        n.from === end && adds(n) && tangled.some((h) => h.side !== n.side && adds(h));
      for (let n = all[i + 1]; n && (n.from < end || n === next || beside(n)); n = all[i + 1]) {
        tangled.push(n);
        end = Math.max(end, n.to);
        i++;
      }
      at = hunk.from;
      for (const h of tangled.filter((t) => t.side === 0)) {
        value.push(...base.slice(at, h.from), ...h.items);
        at = h.to;
      }
      value.push(...base.slice(at, end));
      at = end;
      clash = true;
      continue;
    }
    if (
      [a.items[0], b.items[0]].some(
        (now) => moved(base, hunk.from, now) || !sameThing(base[hunk.from], now),
      )
    )
      return { value: mine, clash: true };
    const part = merge(base[hunk.from], a.items[0], b.items[0]);
    value.push(part.value);
    clash ||= part.clash;
    i++;
  }
  value.push(...base.slice(at));
  return { value, clash };
}

/**
 * Two copies of a program put together. A phase holds its weeks by number, and a week that repeats
 * runs its phase's first, so where one side added, took out or moved weeks and the other changed
 * the weeks' number or the phases too, neither can be read against the other: a clash.
 */
export function mergePrograms<T extends { layout: Layout }>(
  base: T,
  mine: T,
  theirs: T,
): Merged<T> {
  const counts = (doc: T) => doc.layout.weeks.length !== base.layout.weeks.length;
  const phases = (doc: T) =>
    !equal(doc.layout.phases ?? [], base.layout.phases ?? []) ||
    !equal(
      doc.layout.weeks.map((w) => Boolean(w.repeat)),
      base.layout.weeks.map((w) => Boolean(w.repeat)),
    );
  const apart =
    (counts(mine) && (counts(theirs) || phases(theirs))) || (counts(theirs) && phases(mine));
  if (!apart || equal(mine, theirs)) return merge(base, mine, theirs);
  // My weeks, and what each changed beside them (the title).
  const beside = (doc: T) => ({ ...doc, layout: mine.layout });
  return { value: merge(beside(base), beside(mine), beside(theirs)).value, clash: true };
}
