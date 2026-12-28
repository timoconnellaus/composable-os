// Dragging a phase by its name to another place along the strip.
import { type PointerEvent, type RefObject, useEffect, useRef, useState } from "react";

const STARTS_AFTER = 6; // px, less is a press
const SCROLLS_WITHIN = 40; // px of the strip's ends

interface PhaseDrag {
  id: string;
  x: number;
  y: number;
  /** Where it would go, from the strip's own left end. */
  gap?: { x: number; before: number } | undefined;
}

export function usePhaseDrag(
  strip: RefObject<HTMLElement | null>,
  onMove: (id: string, before: number) => void,
) {
  const [drag, setDrag] = useState<PhaseDrag>();
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);

  const onPointerDown = (e: PointerEvent<HTMLElement>, id: string) => {
    // A finger scrolls the strip; it has the phase's menu.
    if (e.button !== 0 || e.pointerType === "touch") return;
    stop.current?.();
    const start = { x: e.clientX, y: e.clientY };
    let now: PhaseDrag | undefined;

    const gapAt = (x: number) => {
      const el = strip.current;
      if (!el) return undefined;
      const phases = [...el.querySelectorAll<HTMLElement>("[data-phase]")];
      const own = phases.findIndex((p) => p.dataset.phase === id);
      const left = el.getBoundingClientRect().left - el.scrollLeft;
      const boxes = phases.map((p) => p.getBoundingClientRect());
      const gaps = Array.from({ length: boxes.length + 1 }, (_, i) => {
        const [before, after] = [boxes[i - 1]?.right, boxes[i]?.left];
        const at =
          before !== undefined && after !== undefined
            ? (before + after) / 2
            : (after ?? (before ?? 0) + 6);
        return { x: at - left, before: i };
      });
      const near = gaps.toSorted((a, b) => Math.abs(a.x + left - x) - Math.abs(b.x + left - x))[0];
      return near && near.before !== own && near.before !== own + 1 ? near : undefined;
    };
    const move = (e: globalThis.PointerEvent) => {
      if (!now && Math.hypot(e.clientX - start.x, e.clientY - start.y) < STARTS_AFTER) return;
      if (!now) document.body.classList.add("select-none", "*:cursor-grabbing!");
      const el = strip.current;
      const box = el?.getBoundingClientRect();
      if (el && box)
        el.scrollLeft +=
          e.clientX < box.left + SCROLLS_WITHIN
            ? -12
            : e.clientX > box.right - SCROLLS_WITHIN
              ? 12
              : 0;
      now = { id, x: e.clientX, y: e.clientY, gap: gapAt(e.clientX) };
      setDrag(now);
    };
    const up = () => {
      if (now?.gap) onMove(id, now.gap.before);
      end();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && now) end();
    };
    const end = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", end);
      removeEventListener("keydown", key);
      document.body.classList.remove("select-none", "*:cursor-grabbing!");
      stop.current = undefined;
      setDrag(undefined);
    };
    stop.current = end;
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", end);
    addEventListener("keydown", key);
  };
  return { drag, onPointerDown };
}
