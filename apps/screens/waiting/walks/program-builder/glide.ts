// How the list moves: cards glide to a new place, one that is put down settles, a hold fills up.
import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { HOLD } from "./drag.ts";

const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
const EASE_IN_OUT = "cubic-bezier(0.77, 0, 0.175, 1)";
/** How long a card takes to its new place. */
export const GLIDE = 220;
/** A hold shows only after this, so nothing flickers on the way past a card. */
const SHOWS_AFTER = 120;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const settle = (el: HTMLElement, from: string) =>
  el.animate(
    [calm() ? { opacity: 0 } : { opacity: 0, transform: from }, { opacity: 1, transform: "none" }],
    { duration: 200, easing: EASE_OUT },
  );

/**
 * Moves the list's rows from where they stood each time `order` changes. `carried` is the exercise
 * being dragged: it is put down where the pointer is, so it settles there instead of flying over.
 */
export function useGlide(
  list: RefObject<HTMLElement | null>,
  order: string,
  carried: string | undefined,
) {
  const tops = useRef(new Map<string, number>());
  const last = useRef({ order, carried });
  const note = () => {
    tops.current = new Map(rowsOf(list.current).map(([key, el]) => [key, el.offsetTop]));
  };
  // A card that opens or closes moves those below it without this list being drawn again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: one watcher for the list's life
  useEffect(() => {
    if (!list.current) return;
    const seen = new ResizeObserver(note);
    seen.observe(list.current);
    return () => seen.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (last.current.order !== order) {
      const dropped = carried ? undefined : last.current.carried;
      const shown = tops.current.has("joining");
      for (const [key, el] of rowsOf(list.current)) {
        const from = tops.current.get(key);
        // Its place in the superset was already being shown, so it is simply there.
        if (key === dropped && shown) continue;
        if (key === dropped) settle(el, "translateY(-8px) scale(0.97)");
        // What a superset adds slides up against the card it joins.
        else if (from === undefined) settle(el, "translateY(20px)");
        else {
          const by = from + new DOMMatrix(getComputedStyle(el).transform).f - el.offsetTop;
          if (Math.abs(by) < 1 || calm()) continue;
          el.animate([{ transform: `translateY(${by}px)` }, { transform: "none" }], {
            duration: GLIDE,
            easing: EASE_IN_OUT,
          });
        }
      }
    }
    last.current = { order, carried };
    note();
  });
}

const rowsOf = (list: HTMLElement | null) =>
  [...(list?.querySelectorAll<HTMLElement>(":scope > [data-row]") ?? [])].map(
    (el) => [el.dataset.row ?? "", el] as const,
  );

/** Fills the line while the pointer is held still, and empties it quickly when it moves off. */
export function useHoldFill(line: RefObject<HTMLElement | null>, hold: number | undefined) {
  useLayoutEffect(() => {
    const el = line.current;
    if (!el || hold === undefined) return;
    const still = calm();
    const fill = el.animate(
      still
        ? [
            { opacity: 0, transform: "none" },
            { opacity: 1, transform: "none" },
          ]
        : [{ transform: "scaleY(0)" }, { transform: "none" }],
      { duration: HOLD - SHOWS_AFTER, delay: SHOWS_AFTER, easing: "linear", fill: "both" },
    );
    return () => {
      const { transform, opacity } = getComputedStyle(el);
      fill.cancel();
      el.animate(
        still
          ? [
              { opacity, transform: "none" },
              { opacity: 0, transform: "none" },
            ]
          : [{ transform }, { transform: "scaleY(0)" }],
        { duration: 200, easing: EASE_OUT },
      );
    };
  }, [line, hold]);
}
