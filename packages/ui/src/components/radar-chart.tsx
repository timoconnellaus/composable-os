import { cn } from "@composable-os/ui/lib/utils";
import type * as React from "react";

// Ours, from the design library (stage 95; design/README.md, Charts): how something is spread
// over a handful of measures, as a shape on a web. Up to three shapes, as the gym's designs draw
// them: `current` in the chart's colour with a tint inside, `earlier` as a line in the second
// colour, and `intended` as a dashed line in the ink. The figures are also a table a screen
// reader reads; the drawing itself is hidden from it. Written by hand: the generator refuses
// drawing parts. No chart library: the web is three rings and a few lines.

const WIDTH = 520;
const HEIGHT = 300;
/** The outer ring, where a value equal to `max` lies. */
const RADIUS = 100;
/** The rings: the three levels of the scale. */
const RINGS = [1 / 3, 2 / 3, 1];
/** How far out an axis's name sits: its near edge sideways, its middle up and down. */
const LABEL_X = 110;
const LABEL_Y = 117;
/** From the middle of a line of 11/14 text down to its baseline. */
const BASELINE = 4;

interface RadarShape {
  /** What the shape is, as the chart's key names it: "This program". */
  label: string;
  /** One value an axis, in the axes' order, from 0 to the chart's `max`. */
  values: readonly number[];
}

type RadarShapeKind = "current" | "earlier" | "intended";

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * Where everything lies for a number of axes: the first axis points up and the rest follow
 * clockwise. A web whose lowest point stops short of the bottom ring (five axes) sits a little
 * lower, so it looks centred in its frame.
 */
function radarGeometry(count: number) {
  const angles = Array.from({ length: count }, (_, i) => (i * 2 * Math.PI) / count);
  const lowest = Math.max(0, ...angles.map((a) => -Math.cos(a))) * RADIUS;
  const cx = WIDTH / 2;
  const cy = HEIGHT / 2 + Math.round(Math.round(RADIUS - lowest) / 20) * 5;
  const point = (index: number, share: number): [number, number] => {
    const angle = angles[index] ?? 0;
    return [
      round(cx + RADIUS * share * Math.sin(angle)),
      round(cy - RADIUS * share * Math.cos(angle)),
    ];
  };
  const polygon = (shares: readonly number[]) =>
    angles.map((_, i) => point(i, shares[i] ?? 0).join(",")).join(" ");
  const labels = angles.map((angle) => {
    const sin = Math.sin(angle);
    const anchor = Math.abs(sin) < 0.01 ? "middle" : sin > 0 ? "start" : "end";
    // At whole pixels, as the design library places them (its two variants follow this one rule).
    return {
      x: Math.round(cx + LABEL_X * sin),
      y: Math.round(cy - LABEL_Y * Math.cos(angle)) + BASELINE,
      anchor: anchor as "middle" | "start" | "end",
    };
  });
  return { cx, cy, point, polygon, labels };
}

/** A shape's values as shares of the scale: nothing below zero, and a missing value is zero. */
function shares(shape: RadarShape, count: number, max: number): number[] {
  return Array.from({ length: count }, (_, i) => {
    const value = shape.values[i] ?? 0;
    return Number.isFinite(value) && max > 0 ? Math.max(0, value) / max : 0;
  });
}

/**
 * A radar chart, 520 by 300, narrower where its place is. `axes` are the measures' names, three
 * or more, the first at the top; `max` is the value at the outer ring. `label` names the chart
 * to a screen reader, which reads the shapes' figures as a table (`valueText` writes a figure
 * there; as the number itself when left out). Each shape's `label` is the one its `LegendKey`
 * shows.
 */
function RadarChart({
  label,
  axes,
  max = 1,
  current,
  earlier,
  intended,
  valueText = String,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  /** What the chart shows: "Training types, this program". */
  label: string;
  axes: readonly string[];
  max?: number;
  /** The shape the chart is about. */
  current?: RadarShape;
  /** The same thing an earlier time, to compare with. */
  earlier?: RadarShape;
  /** What was meant or is needed: a target shape. */
  intended?: RadarShape;
  valueText?: (value: number) => string;
}) {
  const count = axes.length;
  const g = radarGeometry(count);
  const drawn = (shape: RadarShape | undefined) =>
    shape && count > 2 ? g.polygon(shares(shape, count, max)) : null;
  const points = { current: drawn(current), earlier: drawn(earlier), intended: drawn(intended) };
  const shapes = [current, earlier, intended].filter((s): s is RadarShape => Boolean(s));
  return (
    <div
      data-slot="radar-chart"
      className={cn("relative w-130 max-w-full shrink-0", className)}
      {...props}
    >
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        width={WIDTH}
        height={HEIGHT}
        className="block h-auto w-full"
      >
        {count > 2
          ? RINGS.map((ring) => (
              <polygon
                key={ring}
                points={g.polygon(axes.map(() => ring))}
                className="fill-none stroke-border"
                strokeWidth={1}
              />
            ))
          : null}
        {axes.map((axis, i) => {
          const [x, y] = g.point(i, 1);
          return (
            <line
              // biome-ignore lint/suspicious/noArrayIndexKey: an axis is its place around the web; two may share a name.
              key={`${i}:${axis}`}
              x1={g.cx}
              y1={g.cy}
              x2={x}
              y2={y}
              className="stroke-border"
              strokeWidth={1}
            />
          );
        })}
        {axes.map((axis, i) => {
          const at = g.labels[i];
          return (
            <text
              // biome-ignore lint/suspicious/noArrayIndexKey: an axis is its place around the web; two may share a name.
              key={`${i}:${axis}`}
              x={at?.x}
              y={at?.y}
              textAnchor={at?.anchor}
              className="fill-current text-[11px] text-muted-foreground leading-3.5"
            >
              {axis}
            </text>
          );
        })}
        {points.intended ? (
          <polygon
            data-shape="intended"
            points={points.intended}
            className="fill-none stroke-foreground"
            strokeWidth={1.5}
            strokeDasharray="4 3"
          />
        ) : null}
        {points.current ? (
          <polygon data-shape="current-area" points={points.current} className="fill-chart-1/16" />
        ) : null}
        {points.earlier ? (
          <polygon
            data-shape="earlier"
            points={points.earlier}
            className="fill-none stroke-chart-2"
            strokeWidth={2}
          />
        ) : null}
        {points.current ? (
          <polygon
            data-shape="current"
            points={points.current}
            className="fill-none stroke-chart-1"
            strokeWidth={2}
            strokeLinejoin="round"
          />
        ) : null}
      </svg>
      <table className="sr-only">
        <caption>{label}</caption>
        {shapes.length ? (
          <thead>
            <tr>
              <td />
              {shapes.map((shape) => (
                <th key={shape.label} scope="col">
                  {shape.label}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {axes.map((axis, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: an axis is its place around the web; two may share a name.
            <tr key={`${i}:${axis}`}>
              <th scope="row">{axis}</th>
              {shapes.map((shape) => (
                <td key={shape.label}>{valueText(shape.values[i] ?? 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * A radar shape's mark for the chart's key (the `mark` of a `LegendKey`): the line as the chart
 * draws it.
 */
function RadarMark({
  shape,
  className,
  ...props
}: Omit<React.ComponentProps<"svg">, "children"> & { shape: RadarShapeKind }) {
  return (
    <svg
      data-slot="radar-mark"
      data-shape={shape}
      aria-hidden="true"
      viewBox="0 0 16 8"
      width={16}
      height={8}
      className={cn("block shrink-0", className)}
      {...props}
    >
      {shape === "current" ? (
        <line x1={0} y1={4} x2={16} y2={4} className="stroke-chart-1" strokeWidth={2} />
      ) : null}
      {shape === "earlier" ? (
        <line x1={0} y1={4} x2={16} y2={4} className="stroke-chart-2" strokeWidth={2} />
      ) : null}
      {shape === "intended" ? (
        <line
          x1={0}
          y1={4}
          x2={16}
          y2={4}
          className="stroke-foreground"
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />
      ) : null}
    </svg>
  );
}

export type { RadarShape };
export { RadarChart, RadarMark, radarGeometry };
