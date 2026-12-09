// The native base layer's look, in one place. Every text, icon and surface a native block draws
// takes its colour from here (the block lint refuses a colour of a block's own). The brand colours
// come from `../brand.ts`, which cos writes from product.ts (`mobile.app.colours`); the rest is
// the base layer's, in a light set and a dark set, and may be edited. A dark brand background takes
// the dark set, so quiet words, surfaces and the danger colours stay readable on it. Icons are
// lucide's (`icon.tsx`), the set the web blocks use.
import { brand } from "../brand.ts";

/** True when a `#rrggbb` colour is darker than mid grey (WCAG relative luminance under 0.18). */
export function isDark(hex: string): boolean {
  const channel = (at: number) => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5) < 0.18;
}

/** The base layer's own colours, for a light background and for a dark one. */
export const palettes = {
  light: {
    surface: "#f4f4f5",
    muted: "#63636b",
    border: "#e4e4e7",
    danger: "#dc2626",
    dangerText: "#b91c1c",
    success: "#10b981",
    successSurface: "#dcfce7",
    dangerSurface: "#fee2e2",
    info: "#0ea5e9",
    warning: "#f59e0b",
    scrim: "rgba(0,0,0,0.3)",
  },
  dark: {
    surface: "#18181b",
    muted: "#a1a1aa",
    border: "#27272a",
    danger: "#ef4444",
    dangerText: "#fca5a5",
    success: "#10b981",
    successSurface: "#052e16",
    dangerSurface: "#450a0a",
    info: "#0ea5e9",
    warning: "#f59e0b",
    scrim: "rgba(0,0,0,0.6)",
  },
} as const;

const base = palettes[isDark(brand.background) ? "dark" : "light"];

export const theme = {
  color: {
    background: brand.background,
    surface: base.surface,
    text: brand.text,
    /** Quiet words, readable (4.5:1) on the background and on `surface`. */
    muted: base.muted,
    primary: brand.primary,
    onPrimary: brand.onPrimary,
    border: base.border,
    /** What went wrong, as a border, an icon or a fill: 3:1 on the background. */
    danger: base.danger,
    /** Words that say what went wrong: 4.5:1 on the background, `surface` and `dangerSurface`. */
    dangerText: base.dangerText,
    /** What went well, and the quiet surfaces behind a yes and a no (the door scanner's). */
    success: base.success,
    successSurface: base.successSurface,
    dangerSurface: base.dangerSurface,
    info: base.info,
    warning: base.warning,
    /** Behind the screen while a sheet is open. */
    scrim: base.scrim,
    /** Behind a code to be scanned: a scanner reads dark on light, whatever the theme. */
    codeBackground: "#ffffff",
    /**
     * The app's chrome (its header and tab bar; the design's native/chrome roles, the web's top
     * bar): the background's own colours until a brand gives the bar its own.
     */
    chrome: brand.background,
    chromeText: brand.text,
    chromeMuted: base.muted,
    chromeBorder: base.border,
    chromeCurrent: brand.text,
  },
  space: { xs: 4, sm: 8, md: 16, lg: 24 },
  radius: 8,
  /**
   * Inter, the font every app screen is drawn in (packages/ui's theme, and the designs). The app
   * bundles it (app.config.ts, the expo-font plugin, family "Inter"); a company's own brand font
   * replaces it here and there.
   */
  font: { family: "Inter", body: 16, small: 13, title: 24 },
  /** The least a press may be, each way: Apple's 44pt and Android's 48dp, the larger taken. */
  target: 48,
} as const;
