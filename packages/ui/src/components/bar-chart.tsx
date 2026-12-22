import { cn } from "@composable-os/ui/lib/utils";
import type * as React from "react";

// Ours, from the design library's chart parts (stage 95; design/README.md, Charts): a chart is one
// colour, `chart-1`; a series to compare with is a grey bar and a target a tick, never a second
// colour; the dark ink is for the one bar the reader is asked to look at; a bar starts at zero.
// Every number a bar shows is also there in words, so the bars themselves are hidden from a
// screen reader. Written by hand from the generator's draft: the generator refuses drawing parts.

type BarTone = "main" | "quiet" | "strong";

const barTones: Record<BarTone, string> = {
  main: "bg-chart-1",
  quiet: "bg-border",
  strong: "bg-foreground",
};

/** A share (0 to 1) held between nothing and the whole, so a bar never leaves its track. */
function clampShare(share: number): number {
  if (!Number.isFinite(share)) return 0;
  return Math.min(1, Math.max(0, share));
}

/** A share of a track as a CSS percentage. */
function percent(share: number): string {
  return `${Math.round(clampShare(share) * 10000) / 100}%`;
}

/**
 * One bar of a chart. `tone="main"` is the series, `quiet` a series to compare with, `strong` the
 * one bar the reader is asked to look at. It fills its track unless `share` gives its length.
 */
function Bar({
  tone = "main",
  share,
  thin = false,
  className,
  style,
  ...props
}: React.ComponentProps<"div"> & {
  tone?: BarTone;
  /** The bar's length as a share of its track, 0 to 1: the value over the scale's largest. */
  share?: number;
  /** Half as tall: a bar under the main one to compare with, or a bar in a `BarCell`. */
  thin?: boolean;
}) {
  return (
    <div
      data-slot="bar"
      data-tone={tone}
      aria-hidden="true"
      className={cn("w-full rounded-[4px]", thin ? "h-1" : "h-2", barTones[tone], className)}
      style={share === undefined ? style : { ...style, width: percent(share) }}
      {...props}
    />
  );
}

/**
 * A mark across a bar where a target lies. In a `MeasureRow`'s `marks`, `at` places it along the
 * track. `label` says what it marks to a screen reader ("Target 60 kg"); without one it is
 * decoration, and the row's words or the chart's key must say it.
 */
function Tick({
  at,
  label,
  className,
  style,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  /** Where the target lies along the track, as a share of it, 0 to 1. */
  at?: number;
  label?: string;
}) {
  return (
    <div
      data-slot="tick"
      aria-hidden={label ? undefined : "true"}
      className={cn(
        "h-4 w-0.5 rounded-xs bg-foreground",
        at !== undefined && "absolute top-1/2 -translate-x-1/2 -translate-y-1/2",
        className,
      )}
      style={at === undefined ? style : { ...style, left: percent(at) }}
      {...props}
    >
      {label ? <span className="sr-only">{label}</span> : null}
    </div>
  );
}

/**
 * One measure as a bar on a shared scale: its name, its marks (a `Bar`, a thin quiet `Bar` under
 * it to compare with, a `Tick` for a target) and its value in words.
 */
function MeasureRow({
  label,
  marks,
  value,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  label: string;
  /** The bars and ticks, each with its `share` or `at` of the scale every row shares. */
  marks?: React.ReactNode;
  /** The figure in words ("26%"), beside the bar. */
  value?: string;
}) {
  return (
    <div
      data-slot="measure-row"
      className={cn("flex items-center gap-3 py-1", className)}
      {...props}
    >
      <span className="w-37 shrink-0 text-[13px] leading-4.5 text-foreground">{label}</span>
      <div className="relative flex min-h-4 min-w-0 flex-1 flex-col items-start justify-center gap-0.5">
        {marks}
      </div>
      <span className="w-26 shrink-0 text-right text-[13px] leading-4.5 text-muted-foreground tabular-nums">
        {value}
      </span>
    </div>
  );
}

/**
 * One entry of a chart's key: the mark as the chart draws it and what it stands for. A chart has
 * a key when it has two series or a tick. A `Bar` as the mark takes its width from the key
 * (`<Bar className="w-4" />`).
 */
function LegendKey({
  mark,
  label,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  mark?: React.ReactNode;
  label: string;
}) {
  return (
    <div
      data-slot="legend-key"
      className={cn("flex w-fit items-center gap-1.5", className)}
      {...props}
    >
      {/* A bar fills its place: the place is the design's 16 wide, so a bar's key is not lost. */}
      <div className="flex min-w-4 shrink-0 items-center">{mark}</div>
      <span className="shrink-0 text-[11px] leading-3.5 text-muted-foreground">{label}</span>
    </div>
  );
}

/**
 * One column of a `BarChart`: its value above the bar and its label under it. `share` is the
 * bar's height as a share of the chart's tallest bar, so every column of a chart is on one scale
 * and starts at zero; without it the column is the design's 160 tall and the bar fills it.
 * `hasMark` puts a word over a column that holds something the others lack. A screen reader is
 * read the label, the value and the mark as one item of the chart's list.
 */
function BarColumn({
  tone = "main",
  value,
  label,
  mark,
  hasMark = false,
  share,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  tone?: BarTone;
  /** The figure in words ("63"), over the bar. */
  value: string;
  label: string;
  mark?: string;
  hasMark?: boolean;
  /** The value over the chart's largest, 0 to 1. */
  share?: number;
}) {
  const marked = hasMark && mark;
  return (
    <div
      data-slot="bar-column"
      data-tone={tone}
      role="listitem"
      className={cn(
        "relative flex min-w-0 flex-1 flex-col items-center justify-end gap-1",
        share === undefined && "h-40",
        className,
      )}
      {...props}
    >
      {marked ? (
        <span aria-hidden="true" className="text-[11px] leading-3.5 text-muted-foreground">
          {mark}
        </span>
      ) : null}
      <span aria-hidden="true" className="font-medium text-foreground text-xs tabular-nums">
        {value}
      </span>
      <div
        aria-hidden="true"
        className={cn(
          "w-7 rounded-[4px]",
          barTones[tone],
          share === undefined ? "min-h-0 flex-1" : "shrink-0",
        )}
        style={
          share === undefined
            ? undefined
            : { height: `calc(var(--bar-height, 7.5rem) * ${clampShare(share)})` }
        }
      />
      <span aria-hidden="true" className="text-[11px] leading-3.5 text-muted-foreground">
        {label}
      </span>
      <span className="sr-only">
        {label}: {value}
        {marked ? ` (${mark})` : null}
      </span>
    </div>
  );
}

/**
 * `BarColumn`s on one baseline. `label` names the chart to a screen reader, which reads the
 * columns as a list. `barHeight` is how tall the tallest bar is drawn, in pixels (120 when left
 * out). `overlay` lies over the columns, edge to edge: a line drawn across them.
 */
function BarChart({
  label,
  columns,
  overlay,
  barHeight,
  className,
  style,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  /** What the chart shows: "Sets each week". */
  label: string;
  columns?: React.ReactNode;
  overlay?: React.ReactNode;
  barHeight?: number;
}) {
  return (
    <div
      data-slot="bar-chart"
      className={cn("relative flex items-start", className)}
      style={
        barHeight === undefined
          ? style
          : ({ ...style, "--bar-height": `${barHeight}px` } as React.CSSProperties)
      }
      {...props}
    >
      <div role="list" aria-label={label} className="flex min-w-0 flex-1 items-end gap-2">
        {columns}
      </div>
      {overlay ? <div className="pointer-events-none absolute inset-0">{overlay}</div> : null}
    </div>
  );
}

/**
 * A cell of a grid that shows its number as a `Bar` too, so a row or a column reads as a small
 * chart. The bar is drawn thin. With `hasValue` off only the bar shows, and the value is kept
 * for a screen reader.
 */
function BarCell({
  value,
  hasValue = true,
  bar,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  /** The figure in words ("10%"). */
  value?: string;
  hasValue?: boolean;
  /** A `Bar` with its `share` of the cell; nothing for no value. */
  bar?: React.ReactNode;
}) {
  return (
    <div
      data-slot="bar-cell"
      className={cn(
        "flex min-h-11 flex-col items-start justify-center gap-1 border-border border-l px-2.5 py-1.5",
        className,
      )}
      {...props}
    >
      {value ? (
        <span className={hasValue ? "font-medium text-foreground text-xs tabular-nums" : "sr-only"}>
          {value}
        </span>
      ) : null}
      <div className="flex items-start self-stretch *:data-[slot=bar]:h-1">{bar}</div>
    </div>
  );
}

export { Bar, BarCell, BarChart, BarColumn, LegendKey, MeasureRow, Tick };
