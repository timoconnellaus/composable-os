// The class program builder's reorder view (stage 93 step 21, decision 50; the mock-ups under
// "Class builder": reorder-a-drag-over-a-session, reorder-phone). Everything folds to one line with
// a handle: a block is dragged by its letter, a card within its block or into another, and dropped
// below every block it makes a new one. Held over a session's pill or a week's tile for 0.7 s,
// while a bar fills, the drag opens it, to be dropped there. Dropped anywhere else it goes back.
// The drag is a small chip under the pointer. On a phone a long press starts it. What a drop does
// to the layout is the pack client's (`moveBlock`, `moveCard`, `reorderInPhase`, `moveCardTo`,
// `moveSession`); this file only finds where the pointer is.

import {
  blockFacts,
  type CardAt,
  cardSummary,
  type Session,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { GripVerticalIcon } from "lucide-react";
import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import { cn } from "../ui-utils/utils.ts";
import { itemName, type Lookup, prescriptionOf, useShown } from "./class-session.tsx";

/** How long a drag held over a session or a week waits before it opens it. */
export const SPRING_MS = 700;

/** What is being dragged. */
export type Dragged =
  | { kind: "card"; week: number; session: number; at: CardAt; label: string }
  | { kind: "block"; week: number; session: number; block: number; label: string }
  | { kind: "pill"; session: number; label: string };

/** Where the pointer is: a card, a block, below every block, a session's pill, a week's tile. */
export type DropTarget =
  | { kind: "card"; at: CardAt }
  | { kind: "block"; block: number }
  | { kind: "new" }
  | { kind: "pill"; session: number }
  | { kind: "week"; week: number };

/** The drop target an element is marked as (`data-drop`, with its place). */
function targetOf(element: Element | null): DropTarget | null {
  const marked = element?.closest<HTMLElement>("[data-drop]");
  if (!marked) return null;
  const d = marked.dataset;
  const n = (v: string | undefined) => Number(v ?? -1);
  switch (d.drop) {
    case "card":
      return { kind: "card", at: { block: n(d.block), item: n(d.item) } };
    case "block":
      return { kind: "block", block: n(d.block) };
    case "new":
      return { kind: "new" };
    case "pill":
      return { kind: "pill", session: n(d.session) };
    case "week":
      return { kind: "week", week: n(d.week) };
    default:
      return null;
  }
}

const keyOf = (target: DropTarget | null) =>
  target ? `${target.kind}:${JSON.stringify(target)}` : "";

/**
 * A drag that follows the pointer (mouse, pen or a finger): started from a handle's pointer
 * down, it moves a chip with the pointer, says where it is over, springs a pill or a week open
 * after `SPRING_MS`, and on release hands the drop (or null: outside, so it goes back) up.
 */
export function useDrag({
  onDrop,
  onSpring,
}: {
  onDrop: (dragged: Dragged, target: DropTarget | null) => void;
  onSpring: (target: Extract<DropTarget, { kind: "pill" | "week" }>) => void;
}) {
  // A drag held from the start only where `ClassBuilderShown` says so (a frame of the design).
  const held = useShown().drag;
  const [dragged, setDragged] = useState<Dragged | null>(held?.dragged ?? null);
  const [point, setPoint] = useState<{ x: number; y: number } | null>(held?.point ?? null);
  const [over, setOver] = useState<DropTarget | null>(held?.springing ?? null);
  const [springing, setSpringing] = useState<string>(keyOf(held?.springing ?? null));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handlers = useRef({ onDrop, onSpring });
  handlers.current = { onDrop, onSpring };
  const overRef = useRef<DropTarget | null>(null);

  useEffect(() => {
    if (!dragged) return undefined;
    const stopSpring = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      setSpringing("");
    };
    const move = (e: PointerEvent) => {
      setPoint({ x: e.clientX, y: e.clientY });
      const target = targetOf(document.elementFromPoint(e.clientX, e.clientY));
      if (keyOf(target) === keyOf(overRef.current)) return;
      overRef.current = target;
      setOver(target);
      stopSpring();
      if (target && (target.kind === "pill" || target.kind === "week")) {
        // A pill dragged among the pills reorders them: it does not spring them open.
        if (dragged.kind === "pill") return;
        setSpringing(keyOf(target));
        timer.current = setTimeout(() => {
          setSpringing("");
          handlers.current.onSpring(target);
        }, SPRING_MS);
      }
    };
    const up = () => {
      stopSpring();
      handlers.current.onDrop(dragged, overRef.current);
      overRef.current = null;
      setDragged(null);
      setOver(null);
      setPoint(null);
    };
    const cancel = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      stopSpring();
      overRef.current = null;
      setDragged(null);
      setOver(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("keydown", cancel);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", cancel);
      stopSpring();
    };
  }, [dragged]);

  return {
    dragged,
    over,
    /** The key of the pill or week springing open now (its bar fills). */
    springing,
    keyOf,
    /** Starts a drag from a handle's pointer down. */
    start(e: ReactPointerEvent, what: Dragged) {
      e.preventDefault();
      setPoint({ x: e.clientX, y: e.clientY });
      setDragged(what);
    },
    chip:
      dragged && point ? (
        <div
          className="pointer-events-none fixed z-50 flex items-center gap-2 rounded-full bg-background px-4 py-2 text-sm font-medium text-foreground shadow-lg"
          style={{ left: point.x + 12, top: point.y + 8, rotate: "2deg" }}
          data-testid="drag-chip"
          aria-hidden
        >
          {dragged.label}
        </div>
      ) : null,
  };
}

/** The bar that fills while a drag is held over a pill or a week. */
export function SpringBar({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-x-2 bottom-1 h-1 origin-left rounded-full bg-foreground",
        on ? "scale-x-100 transition-transform ease-linear" : "scale-x-0",
      )}
      style={on ? { transitionDuration: `${SPRING_MS}ms` } : undefined}
    />
  );
}

/** The reorder view: every block and card on one line, each with its handle. */
export function ReorderView({
  session,
  lookup,
  week,
  sessionIndex,
  drag,
}: {
  session: Session;
  lookup: Lookup;
  week: number;
  sessionIndex: number;
  drag: ReturnType<typeof useDrag>;
}) {
  const isOver = (key: string) => drag.keyOf(drag.over) === key;
  const handle = (label: string, onDown: (e: ReactPointerEvent) => void) => (
    <span
      className="grid size-8 shrink-0 cursor-grab touch-none place-items-center text-muted-foreground"
      onPointerDown={onDown}
      role="img"
      aria-label={t("gym.programs.builder.drag", { label })}
      data-testid="handle"
    >
      <GripVerticalIcon className="size-4" aria-hidden />
    </span>
  );
  return (
    <div className="flex flex-col gap-2 self-stretch" data-testid="reorder">
      {session.blocks.map((block, b) => {
        const blockKey = `block:${JSON.stringify({ kind: "block", block: b })}`;
        const draggingThis = drag.dragged?.kind === "block" && drag.dragged.block === b;
        return (
          <section
            // biome-ignore lint/suspicious/noArrayIndexKey: a block is its place
            key={b}
            className={cn(
              "flex flex-col gap-2 rounded-lg",
              draggingThis && "outline-1 outline-border outline-dashed",
            )}
            data-testid="reorder-block"
          >
            <div
              className={cn(
                "flex min-h-11 items-center gap-2 rounded-lg",
                isOver(blockKey) && "ring-2 ring-primary",
              )}
              data-drop="block"
              data-block={b}
            >
              {handle(block.label, (e) =>
                drag.start(e, {
                  kind: "block",
                  week,
                  session: sessionIndex,
                  block: b,
                  label: [block.label, block.name].filter(Boolean).join(" "),
                }),
              )}
              <span className="text-lg font-bold text-foreground">{block.label}</span>
              <span className="text-base font-semibold text-foreground">{block.name}</span>
              <span className="ml-auto text-sm text-muted-foreground">{blockFacts(block)}</span>
            </div>
            {block.items.map((item, i) => {
              const at = { block: b, item: i };
              const key = `card:${JSON.stringify({ kind: "card", at })}`;
              const name = itemName(item, lookup);
              const p = prescriptionOf(item);
              const facts =
                item.kind === "all"
                  ? p
                    ? cardSummary(p).text
                    : ""
                  : t("gym.programs.builder.levelsRange", {
                      from: item.levels[0]?.level ?? 1,
                      to: item.levels.at(-1)?.level ?? 1,
                    });
              const moving =
                drag.dragged?.kind === "card" &&
                drag.dragged.at.block === b &&
                drag.dragged.at.item === i &&
                drag.dragged.week === week &&
                drag.dragged.session === sessionIndex;
              return (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: a card is its place
                  key={i}
                  className={cn(
                    "flex min-h-12 items-center gap-2 rounded-lg bg-muted px-2",
                    moving && "bg-transparent outline-1 outline-border outline-dashed",
                    isOver(key) && "ring-2 ring-primary",
                  )}
                  data-drop="card"
                  data-block={b}
                  data-item={i}
                  data-testid="reorder-card"
                >
                  {handle(item.label, (e) =>
                    drag.start(e, {
                      kind: "card",
                      week,
                      session: sessionIndex,
                      at,
                      label: `${item.label} ${name}`,
                    }),
                  )}
                  <span className="w-8 text-sm font-semibold text-foreground">{item.label}</span>
                  <span className="min-w-0 flex-1 truncate text-base text-foreground">{name}</span>
                  <span className="pr-2 text-sm text-muted-foreground tabular-nums">{facts}</span>
                </div>
              );
            })}
          </section>
        );
      })}
      <div
        className={cn(
          "grid min-h-16 place-items-center rounded-lg border border-dashed border-border text-sm text-muted-foreground",
          drag.dragged?.kind === "card" ? "visible" : "invisible",
          isOver(`new:${JSON.stringify({ kind: "new" })}`) && "border-primary",
        )}
        data-drop="new"
        data-testid="drop-new-block"
      >
        {t("gym.programs.builder.newBlock")}
      </div>
    </div>
  );
}
