// A screen's page and the views drawn on it (stage 83 step 5; ADRs 1030 and 1032): what the TV's
// page block (`signage-tv`) hands every view's block, whichever pack declares it, and the remote's
// keys. Signage's, because the screen's page is: another pack's view block imports these types from
// `@composable-os/pack-signage/client`. Shared logic, no markup.
//
// A view's block never calls the host itself. The TV's page reads the view through its read tool,
// with exactly the arguments the screen shows (the host holds it to that), and hands the answer
// down as `data`. A view that moves on (the next block of a class's program, a timer started)
// calls `select` with new arguments: the page shows them at once and asks the host to put them on
// the screen (`screen.select`, for a view about no one person), so the remote never waits.

/** The keys a TV's remote sends that a screen answers. */
export type RemoteKey = "up" | "down" | "left" | "right" | "ok" | "back" | "play" | "mute";

/**
 * The remote's key for a keyboard event's `key`, or null. A TV remote sends the arrows, OK (Enter,
 * or Select), Back (Escape, Backspace or GoBack, often on release) and play and pause; a keyboard
 * stands in for one.
 */
export function remoteKeyOf(key: string): RemoteKey | null {
  switch (key) {
    case "ArrowUp":
      return "up";
    case "ArrowDown":
      return "down";
    case "ArrowLeft":
      return "left";
    case "ArrowRight":
      return "right";
    case "Enter":
    case "NumpadEnter":
    case "Select":
      return "ok";
    case "Escape":
    case "Backspace":
    case "GoBack":
    case "BrowserBack":
      return "back";
    case "MediaPlayPause":
    case "MediaPlay":
    case "MediaPause":
    case " ":
      return "play";
    // The sound, from a keyboard (a TV's remote has no key for it: Up on the timer does it).
    case "m":
    case "M":
      return "mute";
    default:
      return null;
  }
}

/** A view a screen may show (as `screen.current` lists those it may choose itself). */
export interface ScreenViewChoice {
  key: string;
  label: string;
  description: string | null;
  /** Its home tile's picture: SVG drawing for a 48 by 48 box, stroked (the view's `icon`). */
  icon?: string;
}

/** What the TV's page knows of the screen, for a view to draw with. */
export interface ScreenInfo {
  /** The name an admin gave the screen. */
  name: string;
  /** The business's name, or null. */
  business: string | null;
  /** The business's time zone: the clock, a day's date. */
  zone: string;
  /** How long each slide (or person, in a carousel) shows. */
  intervalSeconds: number;
  /** The views its menu offers (those it may choose itself and can open), in order. */
  menu: readonly ScreenViewChoice[];
  /** Where Back goes: the screen's home view, or null for its menu. */
  home: { view: string; args: Record<string, unknown> } | null;
  /** The host's time now, in milliseconds (the screen's clock, set right by the host's). */
  now(): number;
  /** The business's logo (a data: picture), or null: the business's name stands in. */
  logo?: string | null;
  /** The TV can't reach the host just now: its remote still works, and it catches up. */
  offline?: boolean;
  /** The timer's sound is off. */
  muted?: boolean;
  /** The page's copies of the library's pictures its slides name, by id (issue #851). */
  pictures?: ReadonlyMap<string, string>;
  /** The TV's own focus (the home tile, the setup row), for Signage's own views. */
  focus?: { homeIndex: number; setupRow: number };
}

/** What the TV's page hands a view's block. */
export interface ScreenViewProps<Data = unknown, Args = Record<string, unknown>> {
  /** The view's read answered this, for exactly `args` (or for the arguments just before). */
  data: Data;
  /** What the screen shows: the view's arguments. */
  args: Args;
  screen: ScreenInfo;
  /**
   * Show a view on this screen (one the screen may choose itself): drawn at once, put on the
   * screen by the host a moment later. A view moving on calls it with its own key.
   */
  select(view: string, args: Record<string, unknown>): void;
  /** Open a view from the menu, with the arguments it opens with (`initialArgs`). */
  open(view: string): void;
  /**
   * The view's own keys: the page offers each key here first, and does its own (Back goes home)
   * only when the view says it did not use it. Set while the view is drawn.
   */
  onKey(handler: ((key: RemoteKey) => boolean) | null): void;
  /** The page's origin, for what a view draws in a frame of its own (a slide's pictures). */
  origin: string;
}

/**
 * A view's component, as a pack's view block exports it. `initialArgs` (optional) gives the
 * arguments the screen opens the view with from its menu: today's date in the business's zone for
 * a day's view, the last ones it showed for a message. Null leaves the view out of the menu until
 * staff have shown it once.
 */
export type ScreenViewComponent<Data = unknown, Args = Record<string, unknown>> = ((
  props: ScreenViewProps<Data, Args>,
) => unknown) & {
  initialArgs?: (screen: ScreenInfo, last: Args | null) => Args | null;
  /** Its home tile's picture: SVG drawing for a 48 by 48 box, stroked. */
  icon?: string;
  /**
   * It keeps room at its foot for a timer running over it (the strip, as over a class's program),
   * and leaves OK to the screen when it doesn't use it: OK then opens the timer's menu. A view
   * without it gets the timer's chip in the corner instead.
   */
  timerStrip?: true;
};
