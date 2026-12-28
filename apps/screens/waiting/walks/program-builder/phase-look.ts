// How a phase is coloured: a tint for a week that was written, stripes for one that repeats.
import type { CSSProperties } from "react";
import type { Colour } from "./phases.ts";

export const colourOf = (colour: Colour | undefined) =>
  colour ? `var(--kind-${colour})` : "var(--muted-foreground)";

const tint = (colour: Colour | undefined, percent: number) =>
  `color-mix(in oklab, ${colourOf(colour)} ${percent}%, var(--background))`;

export const written = (colour: Colour | undefined): CSSProperties => ({
  backgroundColor: tint(colour, 40),
});

export const striped = (colour: Colour | undefined): CSSProperties => ({
  backgroundColor: tint(colour, 10),
  backgroundImage: `repeating-linear-gradient(135deg, ${tint(colour, 40)} 0 2px, transparent 2px 8px)`,
});
