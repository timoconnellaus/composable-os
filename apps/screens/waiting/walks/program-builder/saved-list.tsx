// The library's saved blocks or workouts, each with what is in it. Press one to add it, or drag it.
import { cn } from "@composable-os/ui/lib/utils";
import { LayersIcon, PlusIcon } from "lucide-react";
import type { PointerEvent, ReactNode } from "react";
import { typeText } from "./block-types.ts";
import { letterOf } from "./blocks.ts";
import { InMark } from "./in-mark.tsx";
import type { Saved, SavedKind } from "./saved.ts";
import { exerciseNames } from "./workout-heading.tsx";

const EMPTY: Record<SavedKind, string> = { block: "blocks", workout: "workouts" };

export function SavedList({
  kind,
  found,
  searching,
  disabled,
  countOf,
  onAdd,
  onDrag,
}: {
  kind: SavedKind;
  found: Saved[];
  searching: boolean;
  /** There is no place for it yet, though it can be dragged to one. */
  disabled: boolean;
  /** How many times it is there already. */
  countOf: (saved: Saved) => number;
  onAdd: (saved: Saved) => void;
  onDrag: (e: PointerEvent<HTMLElement>, saved: Saved) => void;
}) {
  return (
    <ul
      aria-label={kind === "block" ? "Saved blocks" : "Saved workouts"}
      className="min-h-0 flex-1 overflow-y-auto pb-4"
    >
      {found.map((saved) => (
        <li key={saved.id} className="border-b border-border">
          <div
            className={cn(
              "group/item relative flex items-start gap-3 px-4 py-3 select-none pointer-fine:cursor-grab",
              !disabled && "hover:bg-accent",
            )}
            onPointerDown={(e) => onDrag(e, saved)}
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-muted">
              <LayersIcon
                aria-hidden
                className={cn("size-5", !disabled && "pointer-fine:group-hover/item:hidden")}
              />
              {disabled ? null : (
                <PlusIcon
                  aria-hidden
                  className="hidden size-5 pointer-fine:group-hover/item:block"
                />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <button
                type="button"
                data-opens-card=""
                aria-label={`Add ${saved.name}`}
                disabled={disabled}
                className="cursor-[inherit] text-left font-semibold outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                onClick={() => onAdd(saved)}
              >
                {saved.name}
              </button>
              {kind === "block" ? <InBlock saved={saved} /> : <InWorkout saved={saved} />}
            </div>
            <InMark count={countOf(saved)} />
          </div>
        </li>
      ))}
      {found.length === 0 ? (
        <li className="px-4 py-6 text-center text-sm text-muted-foreground">
          {searching ? `No ${EMPTY[kind]} match` : `No saved ${EMPTY[kind]} yet`}
        </li>
      ) : null}
    </ul>
  );
}

const Muted = ({ children }: { children: ReactNode }) => (
  <p className="text-sm text-muted-foreground tabular-nums">{children}</p>
);

export function InBlock({ saved: { its } }: { saved: Saved }) {
  return its.blocks.map((block) => (
    <div key={block.id}>
      {block.type ? <Muted>{typeText(block)}</Muted> : null}
      <p className="text-sm">{exerciseNames(its, block) || "No exercises"}</p>
    </div>
  ));
}

export function InWorkout({ saved: { its } }: { saved: Saved }) {
  return (
    <ul aria-label="Blocks" className="mt-1 flex flex-col gap-1.5 text-sm">
      {its.blocks.map((block, i) => (
        <li key={block.id} className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-2">
          <span className="font-bold">{letterOf(i)}</span>
          <div>
            {block.name ? <span className="mr-2 font-medium">{block.name}</span> : null}
            <span className="text-muted-foreground tabular-nums">{typeText(block)}</span>
            <p>{exerciseNames(its, block) || "No exercises"}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
