import { cn } from "@composable-os/ui/lib/utils";
import type * as React from "react";

// Ours, from the design library (stage 95; design/README.md, Charts): a grid of numbers shaded by
// size. One colour, `chart-1`, at five strengths; the number is always there in words, so the
// shade never carries the value alone.

type HeatLevel = 0 | 1 | 2 | 3 | 4;

const shades: Record<HeatLevel, string | null> = {
  0: null,
  1: "opacity-14",
  2: "opacity-30",
  3: "opacity-50",
  4: "opacity-75",
};

/**
 * One cell of a heat map: its number over a shade. `level` is how strong the shade is, from 0
 * (nothing: the cell is empty, and its dash is quiet) to 4 (the most in the grid). The cell
 * fills the grid cell it sits in.
 */
function HeatCell({
  level = 0,
  value,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  level?: HeatLevel;
  /** The figure in words ("16"), or a dash for none. */
  value: string;
}) {
  const shade = shades[level];
  return (
    <div
      data-slot="heat-cell"
      data-level={level}
      className={cn(
        "relative flex min-h-10 flex-col items-center justify-center overflow-hidden",
        className,
      )}
      {...props}
    >
      {shade ? (
        <span aria-hidden="true" className={cn("absolute inset-0 bg-chart-1", shade)} />
      ) : null}
      <span
        className={cn(
          "relative font-medium text-xs tabular-nums",
          shade ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {value}
      </span>
    </div>
  );
}

export { HeatCell };
