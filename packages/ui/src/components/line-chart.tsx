// A line over time with each point's value above it (the gym's "heaviest set, week by week"), the
// marks its key draws, and two charts side by side. Written by hand from the gym file's drawings
// (design/apps/gym.figcraft: "Line chart / …", "Legend mark …", "Chart pair"), as the bar and radar
// charts are (stage 95 step 3): a drawing has no layout for the generator to read.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface LinePoint {
  /** What the point shows above it: "70%". */
  label: string;
  /** Null for a column the measure has no value in (a week without it): no dot, and a gap. */
  value: number | null;
}

/** The plot's box in the design: 84 high, the line between 24 and 70 down it. */
const HEIGHT = 84;
const TOP = 24;
const SPAN = 46;

/** How far down the plot a value sits, in px: the highest at the top of the span. */
export function lineGeometry(points: readonly LinePoint[]): { x: number; y: number | null }[] {
  const values = points.flatMap((p) => (p.value === null ? [] : [p.value]));
  const min = Math.min(...values);
  const max = Math.max(...values);
  return points.map((p, i) => ({
    // Each point is in the middle of its own column.
    x: (i + 0.5) / points.length,
    y:
      p.value === null
        ? null
        : TOP + (max === min ? SPAN / 2 : (1 - (p.value - min) / (max - min)) * SPAN),
  }));
}

/** The line's runs: the points with a value, broken where a column has none. */
function lineRuns(at: readonly { x: number; y: number | null }[]): { x: number; y: number }[][] {
  const runs: { x: number; y: number }[][] = [[]];
  for (const p of at) {
    if (p.y === null) runs.push([]);
    else runs[runs.length - 1]?.push({ x: p.x, y: p.y });
  }
  return runs.filter((run) => run.length > 0);
}

/**
 * A line chart: one line, a dot at each point and the point's value above it. `label` names the
 * chart for a screen reader, which is read the points as a list.
 */
function LineChart({
  label,
  points,
  className,
  ...props
}: Omit<ComponentProps<"div">, "children"> & { label: string; points: readonly LinePoint[] }) {
  const at = lineGeometry(points);
  return (
    <div
      data-slot="line-chart"
      role="img"
      aria-label={`${label}: ${points
        .filter((p) => p.value !== null)
        .map((p) => p.label)
        .join(", ")}`}
      className={cn("relative w-full", className)}
      style={{ height: HEIGHT }}
      {...props}
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 size-full"
        viewBox={`0 0 1 ${HEIGHT}`}
        preserveAspectRatio="none"
      >
        {lineRuns(at).map((run) => (
          <polyline
            key={run[0]?.x}
            points={run.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            className="stroke-foreground"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {points.map((point, i) => {
        const p = at[i];
        if (!p || p.y === null) return null;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a point is its place along the line; two may show the same value.
          <div key={i} aria-hidden="true">
            <span
              className="absolute size-1.75 -translate-1/2 rounded-full bg-foreground"
              style={{ left: `${p.x * 100}%`, top: p.y }}
            />
            <span
              className="absolute w-12 -translate-x-1/2 text-center text-[11px] leading-3.5 font-medium text-foreground"
              style={{ left: `${p.x * 100}%`, top: p.y - 22 }}
            >
              {point.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

type LineMarkTone = "line" | "grey";

/**
 * A line's mark for a chart's key (the `mark` of a `LegendKey`): the line as the chart draws it,
 * or the quieter grey of a line it is set against. A dashed or second line's mark is `RadarMark`'s
 * `intended` and `earlier`.
 */
function LineMark({
  tone = "line",
  className,
  ...props
}: Omit<ComponentProps<"svg">, "children"> & { tone?: LineMarkTone }) {
  return (
    <svg
      data-slot="line-mark"
      data-tone={tone}
      aria-hidden="true"
      viewBox="0 0 16 8"
      width={16}
      height={8}
      className={cn("block shrink-0", className)}
      {...props}
    >
      <line
        x1={0}
        y1={4}
        x2={16}
        y2={4}
        className={tone === "grey" ? "stroke-muted-foreground" : "stroke-foreground"}
        strokeWidth={tone === "grey" ? 1.5 : 2}
      />
    </svg>
  );
}

/** Two charts side by side, each taking what it needs. */
function ChartPair({
  className,
  children,
  ...props
}: ComponentProps<"div"> & { children?: ReactNode }) {
  return (
    <div
      data-slot="chart-pair"
      className={cn("flex w-full items-start gap-8", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export type { LineMarkTone };
export { ChartPair, LineChart, LineMark };
