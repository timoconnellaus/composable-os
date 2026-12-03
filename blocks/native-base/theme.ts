// The native base layer's look, in one place. Every text, icon and surface a native block draws
// takes its colour from here (the block lint refuses a colour of a block's own), so a dark theme is
// these values changed: the colours that aren't the brand's come in a light and a dark set, chosen
// by how dark the brand's background is. The brand colours come from `../brand.ts`, which cos writes from
// product.ts (`mobile.app.colours`); the rest is the base layer's and may be edited.
import { brand } from "../brand.ts";

/** Whether the brand's background is dark (its relative luminance under a half). */
function isDark(hex: string): boolean {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? [...value].map((c) => c + c).join("") : value.slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = Number.parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.5;
}

/**
 * The colours that are not the brand's (each pair drawn together reaches its contrast:
 * contrast.ts, checked by blocks/test/theme-contrast.test.tsx): a light set, and a dark set used when the brand's
 * background is dark, so quiet surfaces, borders and muted words stay readable on either.
 */
const LIGHT = {
  surface: "#f4f4f5",
  muted: "#52525b",
  border: "#e4e4e7",
  danger: "#b91c1c",
  onDanger: "#ffffff",
  success: "#059669",
  successSurface: "#dcfce7",
  dangerSurface: "#fee2e2",
  info: "#0284c7",
  warning: "#d97706",
  scrim: "rgba(0,0,0,0.3)",
} as const;
const DARK = {
  surface: "#27272a",
  muted: "#a1a1aa",
  border: "#3f3f46",
  danger: "#f87171",
  onDanger: "#18181b",
  success: "#34d399",
  successSurface: "#064e3b",
  dangerSurface: "#450a0a",
  info: "#38bdf8",
  warning: "#fbbf24",
  scrim: "rgba(0,0,0,0.6)",
} as const;

/** The brand's four colours, as `../brand.ts` gives them. */
export interface Brand {
  readonly primary: string;
  readonly onPrimary: string;
  readonly background: string;
  readonly text: string;
}

/** Every colour the native blocks draw with, for a brand (its own colours keep their types). */
export function coloursFor<B extends Brand>(brand: B) {
  const set = isDark(brand.background) ? DARK : LIGHT;
  const background: B["background"] = brand.background;
  const text: B["text"] = brand.text;
  const primary: B["primary"] = brand.primary;
  const onPrimary: B["onPrimary"] = brand.onPrimary;
  return {
    background,
    surface: set.surface,
    text,
    muted: set.muted,
    primary,
    onPrimary,
    border: set.border,
    danger: set.danger,
    /** What went well, and the quiet surfaces behind a yes and a no (the door scanner's). */
    success: set.success,
    successSurface: set.successSurface,
    dangerSurface: set.dangerSurface,
    info: set.info,
    warning: set.warning,
    /** Behind the screen while a sheet is open. */
    scrim: set.scrim,
    /** Words on the danger colour (a count on a tab's icon). */
    onDanger: set.onDanger,
    /** Behind a code to be scanned: a scanner reads dark on light, whatever the theme. */
    codeBackground: "#ffffff",
  } as const;
}

export const theme = {
  color: coloursFor(brand),
  space: { xs: 4, sm: 8, md: 16, lg: 24 },
  radius: 8,
  font: { body: 16, small: 13, title: 24 },
} as const;
