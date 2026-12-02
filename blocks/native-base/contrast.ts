// How readable one theme colour is on another: the WCAG 2 contrast ratio, and the pairs the native
// blocks draw together, each with the ratio it must reach (4.5 for words, 3 for icons and large
// words). The theme's test (blocks/test/theme-contrast.test.tsx) checks every pair on a light and a
// dark brand, and the workbench's palette draws them with their ratios.
import type { coloursFor } from "./theme.ts";

type Colours = ReturnType<typeof coloursFor>;
type Name = keyof Colours;

function channel(hex: string, at: number): number {
  const c = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** A #rgb or #rrggbb colour's relative luminance. */
export function luminance(colour: string): number {
  const v = colour.replace("#", "");
  const hex = v.length === 3 ? [...v].map((c) => c + c).join("") : v.slice(0, 6);
  return 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 2) + 0.0722 * channel(hex, 4);
}

/** The contrast ratio of two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** The pairs drawn together: what sits on what, and the ratio it needs. */
export const PAIRS: readonly { fg: Name; bg: Name; min: number; use: string }[] = [
  { fg: "text", bg: "background", min: 4.5, use: "words" },
  { fg: "text", bg: "surface", min: 4.5, use: "words on a list or quiet button" },
  { fg: "muted", bg: "background", min: 4.5, use: "secondary words" },
  { fg: "muted", bg: "surface", min: 4.5, use: "secondary words on a list" },
  { fg: "onPrimary", bg: "primary", min: 4.5, use: "a button's label" },
  { fg: "primary", bg: "background", min: 3, use: "the current tab, links" },
  { fg: "danger", bg: "background", min: 4.5, use: "an error line" },
  { fg: "danger", bg: "surface", min: 4.5, use: "an error on a list" },
  { fg: "danger", bg: "dangerSurface", min: 4.5, use: "a no (the door scanner)" },
  { fg: "text", bg: "dangerSurface", min: 4.5, use: "words on a no" },
  { fg: "success", bg: "background", min: 3, use: "a tick" },
  { fg: "text", bg: "successSurface", min: 4.5, use: "words on a yes" },
  { fg: "onDanger", bg: "danger", min: 4.5, use: "a count on a tab" },
  { fg: "warning", bg: "background", min: 3, use: "a warning icon" },
  { fg: "info", bg: "background", min: 3, use: "an info icon" },
  { fg: "border", bg: "background", min: 1.2, use: "a dividing line" },
];

export function checkPairs(colours: Colours) {
  return PAIRS.map((pair) => {
    const ratio = contrast(colours[pair.fg], colours[pair.bg]);
    return { ...pair, ratio, ok: ratio >= pair.min };
  });
}
