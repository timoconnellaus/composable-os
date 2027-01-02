// The native base layer's look, in one place. Every text, icon and surface a native block draws
// takes its colour from here (the block lint refuses a colour of a block's own). The brand colours
// come from `../brand.ts`, which cos writes from product.ts (`mobile.app.colours`); the rest is
// the base layer's, in a light set and a dark set, and may be edited. A dark brand background takes
// the dark set, so quiet words, surfaces and the danger colours stay readable on it. A brand.ts that
// names a theme (`product`: a brand of the library's and light or dark) takes every colour from
// that theme instead (`brands.ts`, the library's), the one the web draws in: default, product and
// customer themes apply to the web and the phone alike (design/README.md, Themes). Icons are
// lucide's (`icon.tsx`), the set the web blocks use.
import { brand } from "../brand.ts";
import { type BrandName, brands } from "./brands.ts";
import { chosenMode } from "./mode.ts";

/** A `#rrggbb` colour's WCAG relative luminance, 0 (black) to 1 (white). */
function luminance(hex: string): number {
  const channel = (at: number) => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** True when a `#rrggbb` colour is darker than mid grey (WCAG relative luminance under 0.18). */
export function isDark(hex: string): boolean {
  return luminance(hex) < 0.18;
}

/** True when words in one `#rrggbb` colour can be read on another (WCAG contrast of 4.5 to 1). */
export function readsOn(ink: string, ground: string): boolean {
  const [a, b] = [luminance(ink), luminance(ground)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5;
}

/** A `#rrggbb` colour, see-through: `alpha` is 0 (clear) to 1 (solid). */
export function alpha(hex: string, alpha: number): string {
  const channel = (at: number) => Number.parseInt(hex.slice(at, at + 2), 16);
  return `rgba(${channel(1)},${channel(3)},${channel(5)},${alpha})`;
}

/** The base layer's own colours, for a light background and for a dark one. */
export const palettes = {
  light: {
    surface: "#f4f4f5",
    popover: "#ffffff",
    muted: "#686868",
    border: "#e5e5e5",
    danger: "#c9000a",
    dangerText: "#b91c1c",
    success: "#16a34a",
    successSurface: "#dcfce7",
    dangerSurface: "#fee2e2",
    info: "#0ea5e9",
    warning: "#f59e0b",
    child: "#7c3aed",
    scrim: "rgba(0,0,0,0.3)",
  },
  dark: {
    surface: "#18181b",
    popover: "#171717",
    muted: "#a1a1a1",
    border: "rgba(255,255,255,0.1)",
    danger: "#ff6467",
    dangerText: "#fca5a5",
    success: "#26c55f",
    successSurface: "#052e16",
    dangerSurface: "#450a0a",
    info: "#0ea5e9",
    warning: "#f59e0b",
    child: "#b79dff",
    scrim: "rgba(0,0,0,0.6)",
  },
} as const;

/**
 * The map's own colours (the library's `map/` roles), for a light map and a dark one: the pins,
 * the driven part of a route and the card over the map. The route itself takes the brand's colour.
 */
export const mapPalettes = {
  light: {
    land: "#eeeef0",
    pin: "#ffffff",
    pinInk: "#18181b",
    pinDone: "#52525b",
    pinDoneInk: "#ffffff",
    routeDriven: "#8f8f99",
    card: "#ffffff",
    halo: 0.3,
  },
  dark: {
    land: "#1a1a1e",
    pin: "#26262b",
    pinInk: "#fafafa",
    pinDone: "#3f3f46",
    pinDoneInk: "#d4d4d8",
    routeDriven: "#5f5f69",
    card: "#18181b",
    halo: 0.28,
  },
} as const;

/** The theme brand.ts names, when it names one. */
const named: { name: BrandName; mode: "light" | "dark" } | undefined =
  "product" in brand ? (brand.product as { name: BrandName; mode: "light" | "dark" }) : undefined;
/** Its look: the one the business chose (mode.ts), else the one the app was built with. */
const mode = named ? (chosenMode() ?? named.mode) : undefined;
const product = named && mode ? brands[named.name][mode] : undefined;
/**
 * The four brand colours: the named theme's, else brand.ts's own. Typed as brand.ts's own when it
 * names no theme, so a client app's colours stay its literals (theme.color.primary is product.ts's).
 */
type Own = typeof brand extends { product: unknown } ? NonNullable<typeof product> : typeof brand;
const own = (product ?? brand) as Own;

const dark = mode ? mode === "dark" : isDark(own.background);
const base = product ?? palettes[dark ? "dark" : "light"];
const map = mapPalettes[dark ? "dark" : "light"];

export const theme = {
  /** Whether the app is dark: what the phone draws itself (its clock, its keyboard) follows. */
  dark,
  color: {
    background: own.background,
    surface: base.surface,
    /** The ground of what floats over the screen: a notice. */
    popover: base.popover,
    text: own.text,
    /** Quiet words, readable (4.5:1) on the background and on `surface`. */
    muted: base.muted,
    primary: own.primary,
    onPrimary: own.onPrimary,
    /** The brand's colour for words: the brand colour where it reads on the background, else the text's. */
    primaryText:
      product?.primaryText ?? (readsOn(own.primary, own.background) ? own.primary : own.text),
    /** A small mark with no words on it: a progress bar, a chosen edge. The brand colour unless a theme says. */
    mark: product?.mark ?? own.primary,
    /** The same for a dot or a heart on the page, where a brand's fill may be too light to be seen. */
    markInk: product?.markInk ?? (readsOn(own.primary, own.background) ? own.primary : own.text),
    /** A chart's line and its latest point. The brand colour unless a theme says. */
    chart: product?.chart ?? own.primary,
    /** The lead card on a home: its ground, its words, and its small label and arrow. */
    hero: product?.hero ?? own.primary,
    onHero: product?.onHero ?? own.onPrimary,
    heroMark: product?.heroMark ?? own.onPrimary,
    border: base.border,
    /** A quiet button's edge (the design's native/buttonBorder): none until a brand gives it one. */
    buttonBorder: product?.buttonBorder ?? "transparent",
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
    /** What is a child's and not the member's own, in words and marks: 4.5:1 on `surface`. */
    child: base.child,
    /** Behind the screen while a sheet is open. */
    scrim: base.scrim,
    /** Behind a code to be scanned: a scanner reads dark on light, whatever the theme. */
    codeBackground: "#ffffff",
    /** The camera's ground, and what is drawn over its view: the same whatever the theme. */
    black: "#000000",
    white: "#ffffff",
    /** Words and marks over a picture (the design's native/onImage): light whatever the theme. */
    onImage: "#ffffff",
    /**
     * The app's chrome (its header and tab bar; the design's native/chrome roles, the web's top
     * bar): the background's own colours until a brand gives the bar its own.
     */
    chrome: product?.chrome ?? own.background,
    chromeText: product?.chromeText ?? own.text,
    chromeMuted: product?.chromeMuted ?? base.muted,
    chromeBorder: product?.chromeBorder ?? base.border,
    chromeCurrent: product?.chromeCurrent ?? own.text,
    /** The open tab's label: the mark's colour, or the brand's words where the mark is too light. */
    chromeCurrentText: product?.chromeCurrentText ?? own.text,
  },
  /** The map's colours: the pins and markers, the route and its casing, the card over the map. */
  map: {
    land: map.land,
    pin: map.pin,
    pinInk: map.pinInk,
    pinDone: map.pinDone,
    pinDoneInk: map.pinDoneInk,
    route: own.primary,
    routeCasing: own.onPrimary,
    routeDriven: map.routeDriven,
    vanHalo: alpha(own.primary, map.halo),
    card: map.card,
  },
  /** What lifts a layer off the one under it: a chosen segment, a notice, a pulled-up sheet, a card on the map. */
  shadow: {
    segment: "0px 1px 2px 0px rgba(0,0,0,0.12)",
    notice: "0px 4px 12px 0px rgba(0,0,0,0.16)",
    sheet: "0px -2px 16px 0px rgba(24,24,27,0.14)",
    card: "0px 4px 14px 0px rgba(24,24,27,0.16)",
  },
  space: { xs: 4, sm: 8, md: 16, lg: 24 },
  radius: 8,
  /** A button's corner, the brand's (the library's button-radius): 8 unless a theme says; 999 is round. */
  buttonRadius: product?.buttonRadius ?? 8,
  /**
   * Inter, the font every app screen is drawn in (packages/ui's theme, and the designs). The app
   * bundles it (app.config.ts, the expo-font plugin, family "Inter"); a company's own brand font
   * replaces it here and there.
   */
  font: {
    family: "Inter",
    body: 16,
    small: 13,
    heading: 18,
    title: 24,
    /**
     * A heading's face, weight and case, and a section head's size, as the brand draws them (the
     * library's heading roles): Inter, semibold, as written and 16 unless a theme says.
     */
    headingFamily: product?.headingFamily ?? "Inter",
    headingWeight: (product?.headingWeight ?? "600") as "400" | "600" | "800",
    headingCase: (product?.headingCase ?? "none") as "none" | "uppercase",
    sectionHead: product?.sectionHead ?? 16,
  },
  /** The least a press may be, each way: Apple's 44pt and Android's 48dp, the larger taken. */
  target: 48,
} as const;
