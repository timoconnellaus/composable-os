// Dragging a workout, a block, an exercise or a level. In a gap it moves. An exercise held still over another shows as a superset with it, and a closed workout opens.
import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { type Block, moveBlock, moveWorkout, type Week } from "./blocks.ts";
import type { ProgramExercise } from "./model.ts";
import {
  find,
  type Group,
  holds,
  join,
  joinableInLevels,
  moveInto,
  moveOut,
  moveWithin,
  single,
  supersetInLevel,
} from "./supersets.ts";

/** How long a finger holds a card to pick it up. Moving before that scrolls the page. */
const PICKS_UP = 350; // ms
const STARTS_AFTER = 6; // px, less is a press
export const HOLD = 800; // ms over another exercise
const STILL = 12; // px, moving more starts the wait again
const EDGE = 16; // px at a card's top and bottom that belong to the gap beside it
const LEAVES_BELOW = 24; // px under the last level that still count as the end of the levels
const SCROLLS_WITHIN = 56; // px of the top and bottom of the page
const SCROLLS_WITHIN_TOUCH = 88; // the weeks stand over its top on a phone

interface Gap {
  y: number;
  /** The gap is inside the superset the exercise is in. */
  inside: boolean;
  before: number;
  /** The block it would be in, when it leaves where it is. */
  block?: string;
  stays: boolean;
  /** The workout it would be in, for a block. */
  workout?: string;
  /** The progression it would become a level of. */
  into?: string;
}
type Target =
  | { kind: "gap" | "block" | "workout"; gap: Gap }
  | { kind: "join"; to: string }
  | undefined;

/** An exercise, or a block or workout with all that is in it. */
export type Fresh = ProgramExercise | Week;

export interface Drag {
  key: string;
  x: number;
  y: number;
  target: Target;
  /** The exercise or closed workout it is held still over, and which hold it is. */
  held: { over: string; hold: number } | undefined;
  touch: boolean;
  /** From the library, not in the week yet. */
  fresh?: Fresh | undefined;
}

const cardOf = (list: HTMLElement, key: string) =>
  list.querySelector<HTMLElement>(`[data-exercise="${CSS.escape(key)}"]`);

/** Where it is laid out, wherever it is drawn while it glides there. */
const boxOf = (list: HTMLElement, el: HTMLElement | null | undefined) => {
  if (!el) return undefined;
  const { x, y } = list.getBoundingClientRect();
  const box = new DOMRect(x, y, el.offsetWidth, el.offsetHeight);
  for (
    let up: Element | null = el;
    up instanceof HTMLElement && up !== list;
    up = up.offsetParent
  ) {
    box.x += up.offsetLeft + (up === el ? 0 : up.clientLeft);
    box.y += up.offsetTop + (up === el ? 0 : up.clientTop);
  }
  return box;
};

const boxesOf = (list: HTMLElement, exercises: ProgramExercise[]) =>
  exercises.map((x) => boxOf(list, cardOf(list, x.key)) ?? new DOMRect());

/** The gaps of a list whose rows touch, for one that is in it. */
function gapsWithin(boxes: DOMRect[], at: number): Gap[] {
  return Array.from({ length: boxes.length + 1 }, (_, i) => {
    const above = boxes[i - 1];
    const below = boxes[i];
    const y =
      above && below
        ? (above.bottom + below.top) / 2
        : below
          ? below.top + 4
          : (above?.bottom ?? 0) - 4;
    return { y, inside: true, before: i, stays: i === at || i === at + 1 };
  });
}

/** The open progression whose levels it is over, if it can be one of them. */
function levelsUnder(list: HTMLElement, groups: Group[], key: string, y: number) {
  // A progression can't be a level of another.
  if (find(groups, key)?.levels) return undefined;
  for (const { key: progression, levels } of groups.flatMap((g) => g.exercises)) {
    if (!levels || !cardOf(list, levels[0]?.key ?? "")) continue;
    const boxes = boxesOf(list, levels);
    if (y > (boxes[0]?.top ?? 0) && y < (boxes.at(-1)?.bottom ?? 0) + LEAVES_BELOW)
      return { progression, boxes, at: levels.findIndex((l) => l.key === key) };
  }
  return undefined;
}

/** Every place it can be put down from here, as it is all laid out now. */
function gapsFor(list: HTMLElement, week: Week, key: string, y: number): Gap[] {
  const { blocks, groups } = week;
  const at = (all: ProgramExercise[]) => all.findIndex((x) => x.key === key);
  const over = levelsUnder(list, groups, key, y);
  if (!over && find(groups, key)?.parts?.as === "superset") return [];
  const inLevel = supersetInLevel(groups, key) ?? [];
  const within = cardOf(list, key) ? gapsWithin(boxesOf(list, inLevel), at(inLevel)) : [];
  if (over)
    return [
      ...gapsWithin(over.boxes, over.at).map((gap) =>
        over.at < 0 ? { ...gap, into: over.progression, stays: false } : gap,
      ),
      ...(inLevel.length > 0 ? within : []),
    ];
  const boxes = groups.map((g) => ({
    cards: boxesOf(list, g.exercises),
    foot: boxOf(list, list.querySelector<HTMLElement>(`[data-rest="${CSS.escape(g.id)}"]`)),
  }));
  const top = (i: number) => boxes[i]?.cards[0]?.top ?? 0;
  const bottom = (i: number) => boxes[i]?.foot?.bottom ?? boxes[i]?.cards.at(-1)?.bottom ?? 0;
  const own = groups.findIndex((g) => at(g.exercises) >= 0);
  const mates = groups[own]?.exercises ?? [];
  const single = mates.length === 1;
  let first = 0;
  const gaps = blocks.flatMap(({ id: block }) => {
    const from = first;
    const to = from + groups.filter((g) => g.block === block).length;
    first = to;
    // Its workout is closed.
    if (!list.querySelector(`[data-block="${block}"]`)) return [];
    const heading = boxOf(
      list,
      list.querySelector<HTMLElement>(`[data-clock="${block}"]`) ??
        list.querySelector<HTMLElement>(`[data-block="${block}"]`),
    );
    return Array.from({ length: to - from + 1 }, (_, n): Gap => {
      const i = from + n;
      const y =
        from === to
          ? (heading?.bottom ?? 0) + 4
          : i === from
            ? top(i) - 6
            : i === to
              ? bottom(i - 1) + 6
              : (bottom(i - 1) + top(i)) / 2;
      const here = groups[own]?.block === block && (i === own || i === own + 1);
      return { y, inside: false, before: i, block, stays: single && here };
    });
  });
  if (inLevel.length > 0) return [...gaps, ...within];
  return mates.length > 1 ? [...gaps, ...gapsWithin(boxes[own]?.cards ?? [], at(mates))] : gaps;
}

/** Between the blocks of every open workout, for one that is being moved. */
function blockGaps(list: HTMLElement, { workouts, blocks }: Week, moving: Block): Gap[] {
  const at = blocks.indexOf(moving);
  const box = (what: string, id: string | undefined) =>
    boxOf(list, list.querySelector<HTMLElement>(`[data-${what}="${id}"]`));
  return workouts.flatMap(({ id: workout }) => {
    if (!box("workout-end", workout)) return [];
    const own = blocks.filter((b) => b.workout === workout);
    const heading = box("workout", workout)?.bottom ?? 0;
    return Array.from({ length: own.length + 1 }, (_, n): Gap => {
      const [last, next] = [own[n - 1], own[n]];
      const above = box("block-end", last?.id)?.bottom;
      const below = box("block", next?.id)?.top;
      const y =
        above === undefined
          ? (heading + (below ?? heading + 16)) / 2
          : below === undefined
            ? above + 4
            : (above + below) / 2;
      const i = next ? blocks.indexOf(next) : last ? blocks.indexOf(last) + 1 : blocks.length;
      const stays = moving.workout === workout && (i === at || i === at + 1);
      return { y, inside: false, before: i, workout, stays };
    });
  });
}

/** Between the workouts, for one that is being moved. */
function workoutGaps(list: HTMLElement, { workouts }: Week, id: string): Gap[] {
  const at = workouts.findIndex((w) => w.id === id);
  const box = (what: string, i: number) =>
    boxOf(list, list.querySelector<HTMLElement>(`[data-${what}="${workouts[i]?.id}"]`));
  return Array.from({ length: workouts.length + 1 }, (_, i) => {
    const above = (box("workout-end", i - 1) ?? box("workout", i - 1))?.bottom;
    const below = box("workout", i)?.top;
    const y =
      above === undefined
        ? (below ?? 0) - 8
        : below === undefined
          ? above + 8
          : (above + below) / 2;
    // One from the library stands nowhere yet.
    const stays = at >= 0 && (i === at || i === at + 1);
    return { y, inside: false, before: i, stays };
  });
}

/** With one that isn't in the week yet, as if it stood after the last. */
export function withFresh(week: Week, fresh: Fresh | undefined): Week {
  if (!fresh) return week;
  if (!("workouts" in fresh)) return { ...week, groups: [...week.groups, single(fresh, "")] };
  return {
    workouts: [...week.workouts, ...fresh.workouts],
    blocks: [...week.blocks, ...fresh.blocks],
    groups: [...week.groups, ...fresh.groups],
  };
}

const nearest = (gaps: Gap[], y: number) =>
  gaps.toSorted((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];

const inBox = (box: DOMRect | undefined, x: number, y: number, inset = 0) =>
  !!box && x >= box.left && x <= box.right && y >= box.top + inset && y <= box.bottom - inset;

export function useDrag(
  list: RefObject<HTMLElement | null>,
  week: Week,
  onWeek: (next: Week) => void,
  onOpen: (workout: string) => void,
) {
  const [drag, setDrag] = useState<Drag>();
  const now = useRef({ week, onWeek, onOpen });
  now.current = { week, onWeek, onOpen };
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);
  const finger = useRef<"holds" | "drags">(undefined);
  // The page scrolls under a finger unless it is told not to, by a listener that was there before.
  const onTouchMove = (e: TouchEvent) => {
    if (finger.current === "drags" && e.cancelable) e.preventDefault();
  };
  const onTouchEnd = (e: TouchEvent) => {
    // Letting go is not a press on what is under the finger.
    onTouchMove(e);
    if (e.touches.length === 0) finger.current = undefined;
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: they only read what finger holds
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const onMenu = (e: Event) => {
      if (finger.current) e.preventDefault();
    };
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd, { passive: false });
    el.addEventListener("touchcancel", onTouchEnd);
    el.addEventListener("contextmenu", onMenu);
    return () => {
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      el.removeEventListener("contextmenu", onMenu);
    };
  }, [list]);

  const onPointerDown = (e: PointerEvent<HTMLElement>, key: string, fresh?: Fresh) => {
    const on = e.target as HTMLElement;
    const touch = e.pointerType === "touch";
    // A pop-up's own presses reach here too. On a phone the library covers the week.
    if (e.button !== 0 || (touch && fresh) || !e.currentTarget.contains(on)) return;
    if (!fresh && !on.closest("header")) return;
    const control = on.closest("button, input");
    if (control && !control.hasAttribute("data-opens-card")) return;
    stop.current?.();

    const pointer = e.pointerId;
    const start = { x: e.clientX, y: e.clientY };
    let at = start;
    let still = start;
    let over: string | undefined;
    let target: Target;
    let hold = 0;
    let moving = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let holding: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;

    const show = () =>
      setDrag({
        key,
        ...at,
        target,
        fresh,
        touch,
        held: over && target?.kind !== "join" ? { over, hold } : undefined,
      });
    const look = () => {
      const el = list.current;
      if (!el) return;
      const week = withFresh(now.current.week, fresh);
      const { groups } = week;
      // Still over the library.
      if (fresh && at.x > (el.closest("main")?.getBoundingClientRect().right ?? 0)) {
        clearTimeout(timer);
        target = undefined;
        over = undefined;
        return;
      }
      if (week.workouts.some((w) => w.id === key)) {
        const gap = nearest(workoutGaps(el, now.current.week, key), at.y);
        target = !gap || gap.stays ? undefined : { kind: "workout", gap };
        return;
      }
      const block = week.blocks.find((b) => b.id === key);
      const closed = week.workouts.find((w) =>
        inBox(boxOf(el, el.querySelector<HTMLElement>(`[data-closed="${w.id}"]`)), at.x, at.y),
      )?.id;
      if (target?.kind === "join") {
        const { to } = target;
        const shown = boxOf(el, el.querySelector<HTMLElement>("[data-joining]"));
        const box = boxOf(el, cardOf(el, to));
        // Between the two counts as on them.
        if (
          box &&
          shown &&
          (joinableInLevels(groups, key).some((x) => x.key === to) ||
            !levelsUnder(el, groups, key, at.y)) &&
          inBox(new DOMRect(box.x, box.y, box.width, shown.bottom - box.y), at.x, at.y)
        )
          return;
      }
      const dragged = find(groups, key);
      // Not one it is in a superset with, and not the progression it is in.
      const outside =
        block || levelsUnder(el, groups, key, at.y)
          ? []
          : groups
              .filter((g) => !g.exercises.some((x) => x.key === key))
              // In a block with a block type it only takes a place in the round.
              .filter((g) => !week.blocks.find((b) => b.id === g.block)?.type)
              .flatMap((g) => g.exercises)
              .filter((x) => !holds(x, key));
      // A level that is a superset only moves among the levels.
      const under =
        closed ??
        (dragged?.parts?.as === "superset"
          ? undefined
          : [...joinableInLevels(groups, key), ...outside].find((x) =>
              inBox(boxOf(el, cardOf(el, x.key)), at.x, at.y, EDGE),
            )?.key);
      if (under !== over || Math.hypot(at.x - still.x, at.y - still.y) > STILL) {
        clearTimeout(timer);
        over = under;
        still = at;
        hold += 1;
        if (closed)
          timer = setTimeout(() => {
            now.current.onOpen(closed);
            // Once it is open.
            requestAnimationFrame(() => {
              if (!moving) return;
              look();
              show();
            });
          }, HOLD);
        else if (under)
          timer = setTimeout(() => {
            target = { kind: "join", to: under };
            show();
          }, HOLD);
      }
      const gap = closed
        ? undefined
        : nearest(block ? blockGaps(el, week, block) : gapsFor(el, week, key, at.y), at.y);
      target = !gap || gap.stays ? undefined : { kind: block ? "block" : "gap", gap };
    };
    const scroll = () => {
      const page = list.current?.closest("main");
      const box = page?.getBoundingClientRect();
      if (page && box && at.x < box.right) {
        const within = touch ? SCROLLS_WITHIN_TOUCH : SCROLLS_WITHIN;
        const by = at.y < box.top + within ? -8 : at.y > box.bottom - within ? 8 : 0;
        const before = page.scrollTop;
        page.scrollTop += by;
        if (page.scrollTop !== before) {
          look();
          show();
        }
      }
      frame = requestAnimationFrame(scroll);
    };
    const pickUp = () => {
      moving = true;
      getSelection()?.removeAllRanges();
      document.body.classList.add("select-none", "*:cursor-grabbing!");
      frame = requestAnimationFrame(scroll);
    };
    const onMove = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointer) return;
      at = { x: e.clientX, y: e.clientY };
      if (!moving) {
        const far = Math.hypot(at.x - start.x, at.y - start.y);
        if (touch) {
          if (far > STILL) end();
          return;
        }
        if (far < STARTS_AFTER) return;
        pickUp();
      }
      look();
      show();
    };
    const onUp = (e?: globalThis.PointerEvent) => {
      if (moving) {
        const { onWeek } = now.current;
        const week = withFresh(now.current.week, fresh);
        const { groups } = week;
        const onGroups = (groups: Group[]) => onWeek({ ...week, groups });
        if (target?.kind === "workout") onWeek(moveWorkout(week, key, target.gap.before));
        else if (target?.kind === "block")
          onWeek(moveBlock(week, key, target.gap.before, target.gap.workout ?? ""));
        else if (target?.kind === "join") onGroups(join(groups, key, target.to, "after"));
        else if (target?.gap.into)
          onGroups(moveInto(groups, key, target.gap.into, target.gap.before));
        else if (target)
          onGroups(
            target.gap.inside
              ? moveWithin(groups, key, target.gap.before)
              : moveOut(groups, key, target.gap.before, target.gap.block ?? ""),
          );
        // Letting go is not a press on what is under the pointer.
        const swallow = (e: MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
        };
        addEventListener("click", swallow, { capture: true, once: true });
        const done = () => setTimeout(() => removeEventListener("click", swallow, true));
        // After Escape the button is still down.
        if (e) done();
        else addEventListener("pointerup", done, { once: true });
      }
      end();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !moving) return;
      e.preventDefault();
      e.stopPropagation();
      target = undefined;
      onUp();
    };
    const end = () => {
      clearTimeout(timer);
      clearTimeout(holding);
      cancelAnimationFrame(frame);
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", end);
      removeEventListener("keydown", onKey, true);
      document.body.classList.remove("select-none", "*:cursor-grabbing!");
      stop.current = undefined;
      setDrag(undefined);
    };
    stop.current = end;
    if (touch) {
      finger.current = "holds";
      // The card can be drawn anew elsewhere while it is held. The touch stays with the old one.
      on.addEventListener("touchmove", onTouchMove, { passive: false });
      on.addEventListener("touchend", onTouchEnd, { passive: false, once: true });
      holding = setTimeout(() => {
        finger.current = "drags";
        pickUp();
        navigator.vibrate?.(10);
        look();
        show();
      }, PICKS_UP);
    }
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp);
    addEventListener("pointercancel", end);
    addEventListener("keydown", onKey, true);
  };
  return { drag, onPointerDown };
}
