// The phases across the top, with a tile for each week. A solid week was written; a striped one repeats its phase's first.
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { type RefObject, useLayoutEffect } from "react";
import { Carried } from "./drag-parts.tsx";
import type { CardAction } from "./exercise-card.tsx";
import { usePhaseDrag } from "./phase-drag.ts";
import { striped, written } from "./phase-look.ts";
import { PhaseMenu } from "./phase-menu.tsx";
import type { Phase, PhaseLabel, PlacedWeek } from "./phases.ts";
import { intoLine } from "./week-bar.tsx";

export function PhaseStrip({
  strip,
  phases,
  weeks,
  labels,
  shown,
  onShow,
  onLabel,
  onNewLabel,
  onLength,
  onMove,
  actionsFor,
  adding,
  changed,
}: {
  /** The numbers of the weeks that have a date with another workout. */
  changed: number[];
  strip: RefObject<HTMLElement | null>;
  phases: Phase[];
  weeks: PlacedWeek[];
  labels: PhaseLabel[];
  shown: string;
  onShow: (week: string) => void;
  onLabel: (phase: string, label: string | undefined) => void;
  onNewLabel: (phase: string) => void;
  onLength: (phase: Phase, weeks: number) => void;
  onMove: (phase: string, before: number) => void;
  actionsFor: (phase: Phase, i: number) => CardAction[];
  adding: CardAction[];
}) {
  const { drag, onPointerDown } = usePhaseDrag(strip, onMove);
  const nameOf = (p: Phase) =>
    labels.find((l) => l.id === p.label)?.name ?? `Phase ${phases.indexOf(p) + 1}`;
  const dragged = drag && phases.find((p) => p.id === drag.id);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when another week is shown
  useLayoutEffect(() => {
    strip.current && intoLine(strip.current);
  }, [shown]);
  return (
    <nav
      ref={strip}
      aria-label="Weeks"
      className="relative flex items-end gap-4 overflow-x-auto p-1 pb-2"
    >
      {phases.map((phase, i) => {
        const label = labels.find((l) => l.id === phase.label);
        const name = nameOf(phase);
        return (
          <section
            key={phase.id}
            data-phase={phase.id}
            aria-label={name}
            className={cn(
              "shrink-0 transition-opacity duration-150",
              drag?.id === phase.id && "opacity-40",
            )}
          >
            <header className="flex h-9 items-center justify-between gap-1">
              <h2
                className="cursor-grab text-sm font-semibold whitespace-nowrap select-none"
                onPointerDown={(e) => onPointerDown(e, phase.id)}
              >
                {name}
              </h2>
              <PhaseMenu
                phase={phase}
                name={name}
                labels={labels}
                onLabel={(to) => onLabel(phase.id, to)}
                onNewLabel={() => onNewLabel(phase.id)}
                onLength={(to) => onLength(phase, to)}
                actions={actionsFor(phase, i)}
              />
            </header>
            <div className="flex gap-1">
              {weeks
                .filter((w) => w.phase === phase)
                .map((w) => (
                  <Button
                    key={w.id}
                    variant="ghost"
                    aria-label={[
                      `Week ${w.number}`,
                      ...(w.repeats ? [`repeats week ${w.repeats.number}`] : []),
                      ...(changed.includes(w.number) ? ["with a day changed"] : []),
                    ].join(", ")}
                    title={changed.includes(w.number) ? "Has a day changed" : undefined}
                    aria-current={w.id === shown}
                    className={cn(
                      "h-10 w-11 rounded-md p-0 text-sm font-semibold text-foreground tabular-nums",
                      "relative border-2 border-transparent bg-origin-border hover:brightness-95 pointer-coarse:h-11",
                      w.id === shown && "border-foreground",
                    )}
                    style={(w.repeats ? striped : written)(label?.colour)}
                    onClick={() => onShow(w.id)}
                  >
                    {w.repeats ? (
                      <span className="rounded bg-background/80 px-1 font-medium">{w.number}</span>
                    ) : (
                      w.number
                    )}
                    {changed.includes(w.number) ? (
                      <span
                        aria-hidden
                        className="absolute top-1 right-1 size-1.5 rounded-full bg-foreground"
                      />
                    ) : null}
                  </Button>
                ))}
            </div>
          </section>
        );
      })}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            aria-label="Add a week or a phase"
            title="Add"
            className="h-10 w-11 shrink-0 rounded-md p-0 pointer-coarse:h-11"
          >
            <PlusIcon aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {adding.map((a) => (
            <DropdownMenuItem key={a.label} onSelect={a.onSelect}>
              {a.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {drag?.gap ? (
        <span
          aria-hidden
          data-gap="phase"
          className="pointer-events-none absolute inset-y-1 left-0 w-1 rounded-full bg-foreground"
          style={{ transform: `translateX(${drag.gap.x - 2}px)` }}
        />
      ) : null}
      {drag && dragged ? (
        <Carried
          x={drag.x}
          y={drag.y}
          picture={<span className="text-xs tabular-nums">{dragged.weeks.length}</span>}
        >
          {nameOf(dragged)}
        </Carried>
      ) : null}
    </nav>
  );
}
