// What someone has done of one exercise over time: a dot for each time, where it falls between the
// first day and the last. The nearest one is read out above it as the mouse moves.
import { useState } from "react";
import { shortDate } from "./when.ts";

export interface HistoryPoint {
  day: string;
  value: number;
  /** What it is called beside its dot: "57.5". */
  short: string;
  /** All of that day's sets. */
  text: string;
}

const WIDTH = 350;
const HEIGHT = 128;
const TOP = 20;
const BOTTOM = 100;
const RIGHT = WIDTH - 18;
const NEAR = 44; // px, closer than this two values would touch

export function HistoryChart({
  caption,
  points,
  steps,
}: {
  caption: string;
  /** Oldest first. */
  points: HistoryPoint[];
  /** The names the values stand for, lowest first, where they are steps and not amounts. */
  steps?: string[];
}) {
  const [at, setAt] = useState<number>();
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  const left = steps ? 104 : 18;
  const from = Date.parse(first.day);
  const days = Date.parse(last.day) - from;
  const values = steps ? steps.map((_, i) => i) : points.map((p) => p.value);
  const low = Math.min(...values);
  const span = Math.max(...values) - low;
  const yOf = (v: number) =>
    span ? BOTTOM - ((v - low) / span) * (BOTTOM - TOP) : (TOP + BOTTOM) / 2;
  const dots = points.map((p) => ({
    ...p,
    x: days ? left + ((Date.parse(p.day) - from) / days) * (RIGHT - left) : (left + RIGHT) / 2,
    y: yOf(p.value),
  }));
  const top = dots.reduce((a, b) => (b.value > a.value ? b : a));
  const end = dots.at(-1) ?? top;
  const shown = at === undefined ? undefined : dots[at];

  return (
    <figure className="flex flex-col gap-1">
      <figcaption className="text-sm text-muted-foreground tabular-nums">
        {shown ? (
          <>
            {shortDate(shown.day)}: <span className="text-foreground">{shown.text}</span>
          </>
        ) : (
          caption
        )}
      </figcaption>
      <div
        role="img"
        aria-label={`${caption}. Every time is in the list below.`}
        onPointerLeave={() => setAt(undefined)}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - box.left) / box.width) * WIDTH;
          const near = dots.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
          setAt(dots.indexOf(near));
        }}
      >
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" aria-hidden>
          {steps?.map((name, i) => (
            <g key={name}>
              <line x1={left - 8} x2={RIGHT} y1={yOf(i)} y2={yOf(i)} className="stroke-border" />
              <text x={0} y={yOf(i) + 4} className="fill-muted-foreground text-[12px]">
                {name}
              </text>
            </g>
          ))}
          {steps ? null : (
            <line x1={left} x2={RIGHT} y1={BOTTOM + 8} y2={BOTTOM + 8} className="stroke-border" />
          )}
          {shown ? (
            <line
              x1={shown.x}
              x2={shown.x}
              y1={TOP - 8}
              y2={BOTTOM + 8}
              className="stroke-muted-foreground/50"
            />
          ) : null}
          <polyline
            points={dots.map((d) => `${d.x},${d.y}`).join(" ")}
            fill="none"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="stroke-kind-violet"
          />
          {dots.map((d) => (
            <circle
              key={`${d.day} ${d.value}`}
              cx={d.x}
              cy={d.y}
              r={d === shown ? 6 : 4}
              strokeWidth={2}
              className="fill-kind-violet stroke-popover"
            />
          ))}
          {steps ? null : (
            <g className="fill-foreground text-[12px] font-medium tabular-nums">
              <text x={top.x} y={top.y - 9} textAnchor="middle">
                {top.short}
              </text>
              {end === top ? null : (
                <text
                  x={end.x}
                  y={end.x - top.x < NEAR ? end.y + 18 : end.y - 9}
                  textAnchor="middle"
                >
                  {end.short}
                </text>
              )}
            </g>
          )}
          <g className="fill-muted-foreground text-[12px]">
            {days ? (
              <text x={left - (steps ? 8 : 18)} y={HEIGHT - 3}>
                {shortDate(first.day)}
              </text>
            ) : null}
            <text x={days ? WIDTH : end.x} y={HEIGHT - 3} textAnchor={days ? "end" : "middle"}>
              {shortDate(last.day)}
            </text>
          </g>
        </svg>
      </div>
    </figure>
  );
}
