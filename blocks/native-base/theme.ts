// The native base layer's look, in one place. Every text, icon and surface a native block draws
// takes its colour from here (the block lint refuses a colour of a block's own), so a dark theme is
// these values changed. The brand colours come from `../brand.ts`, which cos writes from
// product.ts (`mobile.app.colours`); the rest is the base layer's and may be edited.
import { brand } from "../brand.ts";

export const theme = {
  color: {
    background: brand.background,
    surface: "#f4f4f5",
    text: brand.text,
    /** Quiet words, readable (4.5:1) on the background and on `surface`. */
    muted: "#63636b",
    primary: brand.primary,
    onPrimary: brand.onPrimary,
    border: "#e4e4e7",
    danger: "#dc2626",
    /** What went well, and the quiet surfaces behind a yes and a no (the door scanner's). */
    success: "#10b981",
    successSurface: "#dcfce7",
    dangerSurface: "#fee2e2",
    info: "#0ea5e9",
    warning: "#f59e0b",
    /** Behind the screen while a sheet is open. */
    scrim: "rgba(0,0,0,0.3)",
    /** Behind a code to be scanned: a scanner reads dark on light, whatever the theme. */
    codeBackground: "#ffffff",
  },
  space: { xs: 4, sm: 8, md: 16, lg: 24 },
  radius: 8,
  /**
   * Inter, the font every app screen is drawn in (packages/ui's theme, and the designs). The app
   * bundles it (app.config.ts, the expo-font plugin, family "Inter"); a company's own brand font
   * replaces it here and there.
   */
  font: { family: "Inter", body: 16, small: 13, title: 24 },
} as const;
