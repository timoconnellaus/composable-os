// The Signage pack's headless entry (stage 83 step 5; ADR 0418): functions and hooks over the typed
// client, no markup. A client app imports it as `@composable-os/pack-signage/client`; the blocks
// (the TV's page, the views, the staff screens) render what it returns. It holds no rules: what a
// screen may show and choose, who runs the screens and what a slide may hold are the host's. The
// staff hooks call core's `screen.*` operations (held to screens:control) and this pack's slide
// tools; the TV's page calls nothing here (it reads as the screen, on the desk origin).
import {
  type ClientHolding,
  type PackClient,
  packHooks,
  type UseMutation,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type { slideCheck, slideCreate, slideRemove, slides, slideUpdate } from "../tools.ts";

export * from "../slide-html.ts";
export * from "./audio.ts";
export * from "./pictures.ts";
export * from "./rotation.ts";
export * from "./screen.ts";
export * from "./timer.ts";
export * from "./tv.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** A view as the host answers it: `<pack>.<view>`, its label, and whether the remote may choose it. */
export interface ViewSummary {
  key: string;
  label: string;
  description: string | null;
  selfSelect: boolean;
  /** It may run over the view a screen shows (the timer). */
  over?: boolean;
}

/** What a screen shows: a view and its arguments, who put it there and when. */
export interface Showing {
  view: string;
  label: string;
  args: Record<string, unknown>;
  setAt: string;
  setBy: { kind: "staff" | "screen"; name: string };
}

/** A screen's settings (core's `screen.configure`). */
export interface ScreenSettings {
  home: { view: string; label: string; args: Record<string, unknown> } | null;
  idle: { from: string; until: string } | null;
  intervalSeconds: number;
}

export interface ScreenRow {
  id: string;
  name: string;
  paired: boolean;
  lastSeenAt: string | null;
  state: "active" | "lapsed";
  showing: Showing | null;
  /** A view running over what it shows (a timer). */
  over?: Showing | null;
  settings: ScreenSettings;
}

export interface ScreenConfigureInput {
  deviceId: string;
  homeView?: string;
  homeArgs?: Record<string, unknown>;
  idle?: { from: string; until: string };
  intervalSeconds?: number;
}

/** The operations this entry calls, as the generated client types them. */
export type SignageOperations = {
  "screen.list": {
    kind: "query";
    input: Record<string, never>;
    output: {
      screens: ScreenRow[];
      views: ViewSummary[];
      /** The host's time as it answered (a host from before it said so leaves it out). */
      now?: string;
    };
  };
  "screen.show": {
    kind: "mutation";
    input: {
      deviceId: string;
      view?: string;
      args?: Record<string, unknown>;
      /** A view to run over it (the timer), or null to stop the one running. */
      over?: { view: string; args?: Record<string, unknown> } | null;
    };
    output: { deviceId: string; showing: Showing | null; over: Showing | null };
  };
  "screen.configure": {
    kind: "mutation";
    input: ScreenConfigureInput;
    output: { deviceId: string; settings: ScreenSettings };
  };
  "screen.pair": {
    kind: "mutation";
    input: { code: string; name: string };
    output: { id: string; name: string };
  };
  "x.signage.slides": { kind: "query" } & Io<typeof slides>;
  "x.signage.slideCheck": { kind: "mutation" } & Io<typeof slideCheck>;
  "x.signage.slideCreate": { kind: "mutation" } & Io<typeof slideCreate>;
  "x.signage.slideUpdate": { kind: "mutation" } & Io<typeof slideUpdate>;
  "x.signage.slideRemove": { kind: "mutation" } & Io<typeof slideRemove>;
};

export type Slide = SignageOperations["x.signage.slides"]["output"]["slides"][number];
export type SlideInput = SignageOperations["x.signage.slideCreate"]["input"];

/** The client of every operation this entry calls (ADR 0453). */
export type SignageClient = PackClient<SignageOperations>;

// --- Plain functions (display only) --------------------------------------------------------------

/** Who put a view on a screen, as a line under it: "From the remote", "By Sam". */
export function setByLabel(showing: Showing): string {
  return showing.setBy.kind === "screen" ? "From the screen's remote" : `By ${showing.setBy.name}`;
}

/**
 * The order a screen's menu lists the views it may choose: the timer, the day's views, a message,
 * the slides, then any others by name; home is the menu itself and is left out.
 */
export function menuOrder<T extends { key: string; label: string }>(views: readonly T[]): T[] {
  const first = [
    "signage.timer",
    "bookings.classes",
    "programs.class",
    "signage.message",
    "signage.slides",
  ];
  const rank = (key: string) => {
    const at = first.indexOf(key);
    return at === -1 ? (key === "signage.idle" ? 100 : 50) : at;
  };
  return views
    .filter((v) => v.key !== "signage.home")
    .sort((a, b) => rank(a.key) - rank(b.key) || a.label.localeCompare(b.label));
}

/** What the host's refusal of a slide said, each reason as its own line. */
export function slideProblemsOf(error: unknown): string[] {
  const details = (error as { details?: { problems?: unknown; details?: { problems?: unknown } } })
    ?.details;
  const problems = details?.problems ?? details?.details?.problems;
  if (Array.isArray(problems)) {
    return problems
      .map((p) =>
        p && typeof p === "object" ? String((p as { message?: unknown }).message ?? "") : "",
      )
      .filter(Boolean);
  }
  const message = (error as { message?: unknown })?.message;
  return typeof message === "string" && message ? [message] : ["That did not save. Try again."];
}

// --- Hooks ---------------------------------------------------------------------------------------

export type { UseMutation } from "@composable-os/client";

/** The app's `useQuery`, as far as these hooks use it: the screens are read again on a timer. */
export type UseQuery = <T>(options: {
  queryKey: readonly unknown[];
  queryFn: () => Promise<T>;
  /** Asked again every this many ms (TanStack's refetchInterval). */
  refetchInterval?: number | false;
  enabled?: boolean;
  gcTime?: number;
}) => { data: T | undefined; isPending: boolean; error: unknown; refetch?: () => unknown };

/** The operations each hook calls (ADR 0453): staff who run the screens (screens:control). */
export const SIGNAGE_HOOKS_CALL = {
  useScreens: ["screen.list"],
  useShow: ["screen.show"],
  useConfigure: ["screen.configure"],
  usePair: ["screen.pair"],
  useSlides: ["x.signage.slides"],
  useSlideCheck: ["x.signage.slideCheck"],
  useSlideCreate: ["x.signage.slideCreate"],
  useSlideUpdate: ["x.signage.slideUpdate"],
  useSlideRemove: ["x.signage.slideRemove"],
} as const;

/** How often the staff screen reads the screens again (what each shows changes from its remote). */
export const SCREENS_REFRESH_MS = 10_000;

/**
 * Hooks for a React app: `const signage = createSignageHooks({ useQuery, useMutation }, api)`.
 * `api` is the staff client of someone who runs the screens; the hooks it cannot back are not
 * there.
 */
export function createSignageHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, SIGNAGE_HOOKS_CALL, (api: SignageClient) => allSignageHooks(react, api));
}

function allSignageHooks(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  api: SignageClient,
) {
  const { useQuery, useMutation } = react;
  return {
    /** The screens, what each shows and its settings, and every view; read again every 10 s. */
    useScreens() {
      return useQuery({ ...api.query("screen.list", {}), refetchInterval: SCREENS_REFRESH_MS });
    },
    /** Put a view on a screen. */
    useShow() {
      return useMutation({ ...api.mutation("screen.show") });
    },
    /** Set a screen's home view, quiet hours and slide interval. */
    useConfigure() {
      return useMutation({ ...api.mutation("screen.configure") });
    },
    /** Pair a TV by the code it shows (an admin). */
    usePair() {
      return useMutation({ ...api.mutation("screen.pair") });
    },
    /** Every slide, in its turn. */
    useSlides() {
      return useQuery({ ...api.query("x.signage.slides", {}) });
    },
    /** What a screen would refuse in some HTML, before it is saved. */
    useSlideCheck() {
      return useMutation({ ...api.mutation("x.signage.slideCheck") });
    },
    useSlideCreate() {
      return useMutation({ ...api.mutation("x.signage.slideCreate") });
    },
    useSlideUpdate() {
      return useMutation({ ...api.mutation("x.signage.slideUpdate") });
    },
    useSlideRemove() {
      return useMutation({ ...api.mutation("x.signage.slideRemove") });
    },
  };
}

/** Every hook of this entry. A block takes the ones it calls: `Pick<SignageHooks, "useScreens">`. */
export type SignageHooks = ReturnType<typeof allSignageHooks>;
