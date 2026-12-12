// The sheet's two drawings (design/apps/gym.figcraft, "Program sheet parts": Sparkline and
// History chart), written by hand as every drawing part is: a person's figures on one exercise,
// oldest first, as a small line beside the exercise and as a wider one over its area in the
// history. They scale the figures to their own box and draw nothing for fewer than two.
import type { ComponentProps } from "react";
import { cn } from "../ui-utils/utils.ts";

/** The figures as points across a box, the highest at the top; one figure is a level line. */
function across(points: readonly number[], width: number, height: number, pad: number) {
  const low = Math.min(...points);
  const high = Math.max(...points);
  const span = high - low;
  const step = points.length > 1 ? (width - pad * 2) / (points.length - 1) : 0;
  return points.map((value, i) => ({
    x: pad + i * step,
    y: span ? pad + (1 - (value - low) / span) * (height - pad * 2) : height / 2,
  }));
}

const path = (at: readonly { x: number; y: number }[]) =>
  at.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");

export interface SparklineProps extends Omit<ComponentProps<"svg">, "points"> {
  /** The figures, oldest first. */
  points?: readonly number[] | undefined;
}

/** A person's trend on one exercise: the line, and a dot on the latest figure. */
export function Sparkline({ points = [], className, ...props }: SparklineProps) {
  const at = across(points, 72, 22, 3);
  const last = at.at(-1);
  return (
    <svg
      viewBox="0 0 72 22"
      aria-hidden="true"
      className={cn("h-5.5 w-18 shrink-0", className)}
      {...props}
    >
      {at.length > 1 ? (
        <path
          d={path(at)}
          fill="none"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-muted-foreground"
        />
      ) : null}
      {last ? <circle cx={last.x} cy={last.y} r={2.5} className="fill-foreground" /> : null}
    </svg>
  );
}

export interface HistoryChartProps extends Omit<ComponentProps<"svg">, "points"> {
  /** The figures, oldest first. */
  points?: readonly number[] | undefined;
}

/** The history's chart: the figures as a line over its area, on a base line. */
export function HistoryChart({ points = [], className, ...props }: HistoryChartProps) {
  const at = across(points, 270, 66, 6);
  const first = at[0];
  const last = at.at(-1);
  return (
    <svg
      viewBox="0 0 270 70"
      aria-hidden="true"
      className={cn("h-17.5 w-full", className)}
      {...props}
    >
      {first && last && at.length > 1 ? (
        <>
          <path d={`${path(at)} L${last.x} 68 L${first.x} 68 Z`} className="fill-muted" />
          <path
            d={path(at)}
            fill="none"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-chart-1"
          />
        </>
      ) : null}
      <path d="M4 68 H266" strokeWidth={1} className="stroke-border" />
      {last ? <circle cx={last.x} cy={last.y} r={3} className="fill-foreground" /> : null}
    </svg>
  );
}
