// Dragging an exercise: into a gap it moves; held still over another, the two show as a superset.
import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";
import { type Group, join, moveOut, moveWithin } from "./supersets.ts";

const STARTS_AFTER = 6; // px, less is a press
export const HOLD = 800; // ms over another exercise
const STILL = 12; // px, moving more starts the wait again
const EDGE = 16; // px at a card's top and bottom that belong to the gap beside it
const SCROLLS_WITHIN = 56; // px of the top and bottom of the page

interface Gap {
  y: number;
  /** The gap is inside the superset the exercise is in. */
  inside: boolean;
  before: number;
  stays: boolean;
}
type Target = { kind: "gap"; gap: Gap } | { kind: "join"; to: string } | undefined;

export interface Drag {
  name: string;
  x: number;
  y: number;
  target: Target;
  /** The exercise it is held still over, and which hold it is, until the two join. */
  held: { over: string; hold: number } | undefined;
}

const cardOf = (list: HTMLElement, name: string) =>
  list.querySelector<HTMLElement>(`[data-exercise="${CSS.escape(name)}"]`);

/** Where a row is laid out, wherever it is drawn while it glides there. */
const boxOf = (list: HTMLElement, el: HTMLElement | null | undefined) => {
  if (!el) return undefined;
  const at = list.getBoundingClientRect();
  return new DOMRect(at.x + el.offsetLeft, at.y + el.offsetTop, el.offsetWidth, el.offsetHeight);
};

/** Every place the exercise can be put down, as it is laid out now. */
function gapsFor(list: HTMLElement, groups: Group[], name: string): Gap[] {
  const boxes = groups.map((g) => ({
    cards: g.exercises.map((x) => boxOf(list, cardOf(list, x.name)) ?? new DOMRect()),
    foot: boxOf(list, list.querySelector<HTMLElement>(`[data-rest="${CSS.escape(g.id)}"]`)),
  }));
  const top = (i: number) => boxes[i]?.cards[0]?.top ?? 0;
  const bottom = (i: number) => boxes[i]?.foot?.bottom ?? boxes[i]?.cards.at(-1)?.bottom ?? 0;
  const own = groups.findIndex((g) => g.exercises.some((x) => x.name === name));
  const single = groups[own]?.exercises.length === 1;
  const gaps: Gap[] = [];
  for (let i = 0; i <= groups.length; i++) {
    const y =
      i === 0 ? top(0) - 8 : i === groups.length ? bottom(i - 1) + 8 : (bottom(i - 1) + top(i)) / 2;
    gaps.push({ y, inside: false, before: i, stays: single && (i === own || i === own + 1) });
  }
  const cards = boxes[own]?.cards ?? [];
  if (single) return gaps;
  const at = groups[own]?.exercises.findIndex((x) => x.name === name) ?? 0;
  for (let i = 0; i <= cards.length; i++) {
    const above = cards[i - 1];
    const below = cards[i];
    const y =
      above && below
        ? (above.bottom + below.top) / 2
        : below
          ? below.top + 4
          : (above?.bottom ?? 0) - 4;
    gaps.push({ y, inside: true, before: i, stays: i === at || i === at + 1 });
  }
  return gaps;
}

const inBox = (box: DOMRect | undefined, x: number, y: number, inset = 0) =>
  !!box && x >= box.left && x <= box.right && y >= box.top + inset && y <= box.bottom - inset;

export function useDrag(
  list: RefObject<HTMLElement | null>,
  groups: Group[],
  onGroups: (next: Group[]) => void,
  /** Only reorder it among the ones it is with. */
  { within = false } = {},
) {
  const [drag, setDrag] = useState<Drag>();
  const now = useRef({ groups, onGroups });
  now.current = { groups, onGroups };
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);

  const onPointerDown = (e: PointerEvent<HTMLElement>, name: string) => {
    const on = e.target as HTMLElement;
    // A finger scrolls the page; it has the card's menu. A pop-up's own presses reach here too.
    if (e.button !== 0 || e.pointerType === "touch" || !e.currentTarget.contains(on)) return;
    if (!on.closest("header")) return;
    const control = on.closest("button, input");
    if (control && !control.hasAttribute("data-opens-card")) return;
    stop.current?.();

    const start = { x: e.clientX, y: e.clientY };
    let at = start;
    let still = start;
    let over: string | undefined;
    let target: Target;
    let hold = 0;
    let moving = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;

    const show = () =>
      setDrag({
        name,
        ...at,
        target,
        held: over && target?.kind !== "join" ? { over, hold } : undefined,
      });
    const look = () => {
      const el = list.current;
      if (!el) return;
      const { groups } = now.current;
      if (target?.kind === "join") {
        const { to } = target;
        const shown = boxOf(el, el.querySelector<HTMLElement>("[data-joining]"));
        const box = boxOf(el, cardOf(el, to));
        // Between the two counts as on them.
        if (
          box &&
          shown &&
          inBox(new DOMRect(box.x, box.y, box.width, shown.bottom - box.y), at.x, at.y)
        )
          return;
      }
      const mates = groups.find((g) => g.exercises.some((x) => x.name === name));
      const under = groups
        .filter((g) => g !== mates)
        .flatMap((g) => g.exercises)
        .find((x) => inBox(boxOf(el, cardOf(el, x.name)), at.x, at.y, EDGE))?.name;
      if (under !== over || Math.hypot(at.x - still.x, at.y - still.y) > STILL) {
        clearTimeout(timer);
        over = under;
        still = at;
        hold += 1;
        if (under)
          timer = setTimeout(() => {
            target = { kind: "join", to: under };
            show();
          }, HOLD);
      }
      const gap = gapsFor(el, groups, name)
        .filter((g) => g.inside || !within)
        .sort((a, b) => Math.abs(a.y - at.y) - Math.abs(b.y - at.y))[0];
      target = !gap || gap.stays ? undefined : { kind: "gap", gap };
    };
    const scroll = () => {
      const page = list.current?.closest("main");
      const box = page?.getBoundingClientRect();
      if (page && box) {
        const by =
          at.y < box.top + SCROLLS_WITHIN ? -8 : at.y > box.bottom - SCROLLS_WITHIN ? 8 : 0;
        const before = page.scrollTop;
        page.scrollTop += by;
        if (page.scrollTop !== before) {
          look();
          show();
        }
      }
      frame = requestAnimationFrame(scroll);
    };
    const onMove = (e: globalThis.PointerEvent) => {
      at = { x: e.clientX, y: e.clientY };
      if (!moving) {
        if (Math.hypot(at.x - start.x, at.y - start.y) < STARTS_AFTER) return;
        moving = true;
        getSelection()?.removeAllRanges();
        document.body.classList.add("select-none", "*:cursor-grabbing!");
        frame = requestAnimationFrame(scroll);
      }
      look();
      show();
    };
    const onUp = (e?: globalThis.PointerEvent) => {
      if (moving) {
        const { groups, onGroups } = now.current;
        if (target?.kind === "join") onGroups(join(groups, name, target.to, "after"));
        else if (target)
          onGroups(
            target.gap.inside
              ? moveWithin(groups, name, target.gap.before)
              : moveOut(groups, name, target.gap.before),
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
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp);
    addEventListener("pointercancel", end);
    addEventListener("keydown", onKey, true);
  };
  return { drag, onPointerDown };
}
