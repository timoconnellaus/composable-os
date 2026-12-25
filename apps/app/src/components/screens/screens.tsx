// The shipped packs' staff screens in the admin (stage 47, ADR 0660). The host says which screens
// the signed-in person may open (`screens.mine`); the navigation, the record tabs and the screen's
// page render that answer and nothing else. A screen not in it renders "not found", and a block's
// own calls are the host's to refuse anyway.
//
// A screen's code is built into the admin (screens-plugin.ts) as one chunk each, loaded when it
// is opened. It is given its pack's hooks over the staff client (#/lib/staff-client: the host's
// HTTP surface on this origin, with the staff session; a live read's screen is read again when what
// it read changes, stage 74) and nothing from the shell but its record's
// id and its links (where its pack's screens and a record's page are, stage 96 step 7). Each screen is wrapped in an error boundary, so one that throws leaves the shell standing.
// When a screen closes, everything its client read or sent is forgotten (`forgetScreen`).

import { OWN_HEADER, SCREEN_BLOCKS, SCREEN_WIDTHS, SCREENS } from "virtual:cos-screens";
import type { HookCalls, ScreenLinks } from "@composable-os/client";
import { FieldError } from "@composable-os/ui/components/field";
import type { PageWidth } from "@composable-os/ui/components/page-layout";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { named } from "@composable-os/ui/lib/cos-name";
import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { TriangleAlertIcon } from "lucide-react";
import {
  Component,
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
  useEffect,
  useMemo,
  useState,
} from "react";
import { EmptyState } from "#/components/empty-state";

export { NotFoundPage } from "#/components/not-found";

import type { CoreOutput } from "@composable-os/core";
import { ADDRESS_RULES, addressLookup } from "#/lib/address-lookup";
import { useLiveRefresh } from "#/lib/live";
import { callOp } from "#/lib/operations";
import { pointAt } from "#/lib/point";
import { readCached } from "#/lib/query";
import { recordHref } from "#/lib/schema";
import { forgetScreen, refreshOtherScreens, staffClient } from "#/lib/staff-client";
import { textsHooks } from "#/lib/texts";

type MyScreens = CoreOutput<"screens.mine">["screens"];
export type MyScreen = MyScreens[number];

/**
 * The screens the host lets the signed-in person open (`screens.mine`), keyed by the account, so
 * another account signed in on the same page never sees this one's list. Kept for minutes and
 * asked again after a write that can change it (SHELL_WRITES, lib/query.ts) or a refusal (below).
 */
export function myScreensQuery(userId: string) {
  return queryOptions({
    queryKey: [...MY_SCREENS_KEY, userId],
    queryFn: () => callOp("screens.mine", {}),
    staleTime: 5 * 60_000,
  });
}

/** The cached `screens.mine`, else the call (refreshed in the background once stale). */
export function readMyScreens(client: QueryClient, userId: string) {
  return readCached(client, myScreensQuery(userId));
}

export function useMyScreens() {
  const { user } = useRouteContext({ from: "/_app" });
  return useQuery(myScreensQuery(user.id));
}

/**
 * A screen's `useQuery`: TanStack Query's, and read again when what it read changes, for a read
 * that answers with a ticket (a pack's live read, stage 74; lib/live.ts).
 */
function useScreenQuery(options: Parameters<typeof useQuery>[0]) {
  const result = useQuery(options);
  useLiveRefresh(options.queryKey, result.refetch);
  return result;
}

/** Every account's `screens.mine` (the key's prefix). */
export const MY_SCREENS_KEY = ["op", "screens.mine"] as const;

/** How often a screen's refusals may ask for the list again (the first asks at once). */
const REFUSAL_ASK_MS = 5_000;
let lastRefusalAsk = 0;

/** One screen's failure, kept to the screen: the shell and the navigation stay. */
class ScreenBoundary extends Component<
  { label: string; inHeader?: boolean; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(_error: unknown, _info: ErrorInfo) {
    // Nothing of the error is logged or sent: a block's error may carry what it was showing.
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.inHeader) {
      return (
        <FieldError>{this.props.label} stopped working. Reload the page to try again.</FieldError>
      );
    }
    return (
      <EmptyState
        icon={TriangleAlertIcon}
        title={`${this.props.label} stopped working`}
        description="Reload the page to try again. The rest of the app still works."
        className="my-6"
      />
    );
  }
}

const mediaUrl = (id: string, width: number) =>
  `/api/media/${encodeURIComponent(id)}?w=${width <= 320 ? 320 : 640}`;

type Loaded = {
  Component: ComponentType<Record<string, unknown>>;
  createHooks: (react: unknown, client: unknown) => unknown;
  calls: Readonly<Record<string, readonly string[]>>;
  /** The other packs the screen reads (`uses`, ADR 1385): each one's hooks, by pack id. */
  uses?: Readonly<
    Record<string, Pick<Loaded, "createHooks" | "calls"> & { ifInstalled?: boolean }>
  >;
};

/**
 * Each screen's code once loaded, by `<pack>/<key>`: the route's loader starts the load on hover
 * (`preloadScreen`), so the screen opens with its code already here rather than after it mounts.
 * Only code is kept; a screen's data is still forgotten when it closes (`forgetScreen`).
 */
const loadedScreens = new Map<string, Loaded | ComponentType>();
const loadingScreens = new Map<string, Promise<Loaded | ComponentType | null>>();

function loadScreenCode(pack: string, key: string): Promise<Loaded | ComponentType | null> {
  const scope = `${pack}/${key}`;
  const held = loadedScreens.get(scope);
  if (held) return Promise.resolve(held);
  const loading = loadingScreens.get(scope);
  if (loading) return loading;
  const core = pack === "core" && Object.hasOwn(CORE_SCREENS, key) ? CORE_SCREENS[key] : undefined;
  const pending: Promise<Loaded | ComponentType | null> = core
    ? core()
    : SCREENS[scope]
      ? SCREENS[scope]().then((module) =>
          typeof module.Component === "function" && typeof module.createHooks === "function"
            ? {
                Component: module.Component as Loaded["Component"],
                createHooks: module.createHooks as Loaded["createHooks"],
                calls: module.calls,
                ...(module.uses ? { uses: module.uses as NonNullable<Loaded["uses"]> } : {}),
              }
            : null,
        )
      : Promise.resolve(null);
  const done = pending
    .then((loaded) => {
      if (loaded) loadedScreens.set(scope, loaded);
      return loaded;
    })
    .finally(() => loadingScreens.delete(scope));
  loadingScreens.set(scope, done);
  return done;
}

/** Starts loading a screen's code (a route loader, on hover); a failure shows when it opens. */
export function preloadScreen(pack: string, key: string): Promise<void> {
  return loadScreenCode(pack, key).then(
    () => undefined,
    () => undefined,
  );
}

/** What a screen is given to ask for an address: the host's rules and its lookup (ADR 1690). */
const ADDRESSES = { rules: ADDRESS_RULES, lookup: addressLookup };

/**
 * Core's own staff screens (`pack: "core"`, `CORE_SCREENS` in screens.mine): the admin's own
 * components, each a chunk of its own, given nothing from the shell. Stage 44 step 6: Sign at
 * the desk.
 */
const CORE_SCREENS: Readonly<Record<string, () => Promise<ComponentType>>> = {
  desk: () =>
    import("#/components/agreements/sign-at-desk").then((m) => m.SignAtDeskScreen as ComponentType),
};

/** Whether the build holds this screen (a screen the host lists that this build lacks: none). */
export const isBuiltScreen = (pack: string, key: string) =>
  pack === "core" ? Object.hasOwn(CORE_SCREENS, key) : `${pack}/${key}` in SCREENS;

/**
 * Whether a pack's screen draws its own page header (a view from its design, built with `--page`):
 * its page then draws none, so the page has one title (screens-plugin.ts reads it from the block).
 */
export const drawsOwnHeader = (pack: string, key: string) =>
  pack !== "core" && OWN_HEADER.includes(`${pack}/${key}`);

/** Core's own screens' page widths, as a pack's manifest gives its screens'. */
const CORE_SCREEN_WIDTHS: Readonly<Record<string, PageWidth>> = {
  // Sign at the desk: a form.
  desk: "narrow",
};

/**
 * A screen's page width (docs/screen-standards.md, "Page widths"; ADR 1316): a pack's screen says
 * it in its manifest (`width`), and the build refuses one that says none (screens-plugin.ts). A
 * screen this build does not hold draws "not found", at the standard width.
 */
export function screenWidth(pack: string, key: string): PageWidth {
  const width =
    pack === "core"
      ? Object.hasOwn(CORE_SCREEN_WIDTHS, key)
        ? CORE_SCREEN_WIDTHS[key]
        : undefined
      : Object.hasOwn(SCREEN_WIDTHS, `${pack}/${key}`)
        ? SCREEN_WIDTHS[`${pack}/${key}`]
        : undefined;
  return width ?? "standard";
}

/** One of core's screens, loaded when shown, in the same boundary as a pack's. */
function CoreScreenView({ screen }: { screen: MyScreen }) {
  const [View, setView] = useState<ComponentType | null>(
    () => (loadedScreens.get(`core/${screen.key}`) as ComponentType | undefined) ?? null,
  );
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    if (!Object.hasOwn(CORE_SCREENS, screen.key)) {
      setFailed(true);
      return;
    }
    loadScreenCode("core", screen.key)
      .then((component) => {
        if (!live) return;
        if (component) setView(() => component as ComponentType);
        else setFailed(true);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [screen.key]);
  if (failed) {
    return (
      <EmptyState
        icon={TriangleAlertIcon}
        title={`${screen.label} could not be loaded`}
        description="Reload the page to try again."
        className="my-6"
      />
    );
  }
  if (!View) return <Skeleton className="h-48" aria-busy="true" />;
  return (
    <ScreenBoundary label={screen.label}>
      <div data-screen={`core/${screen.key}`}>
        <View />
      </div>
    </ScreenBoundary>
  );
}

/**
 * One screen, loaded when shown, with its pack's hooks as the prop named for the pack and its
 * record's id as the prop it declares. Forgets its data when it closes.
 */
export function ScreenView({
  screen,
  recordId,
  viewer,
}: {
  screen: MyScreen;
  /**
   * The record a record screen is shown on, or the one of its own records another screen has open
   * (`?record=`); absent when opened from the navigation.
   */
  recordId?: string;
  /** Who is reading, for a screen drawn differently by role (Today's classes); not a permission. */
  viewer?: ScreenViewer;
}) {
  if (screen.pack === "core") return <CoreScreenView screen={screen} />;
  return (
    <PackScreenView
      screen={screen}
      {...(recordId ? { recordId } : {})}
      {...(viewer ? { viewer } : {})}
    />
  );
}

/**
 * Whose screen it is, as a screen drawn for its reader takes it (Today's classes): the owner (an
 * admin), a coach (the fixed `staffmember` role), or other staff. The app says so from the
 * signed-in account; what each may read is still the host's: this only picks the view.
 */
export type ScreenViewer = "owner" | "coach" | "staff";

/** Whose screen it is, from the signed-in account: its fixed pack role, else whether an admin. */
export function viewerOf(packRole: string | null, isAdmin: boolean): ScreenViewer {
  if (packRole) return packRole.endsWith(".staffmember") ? "coach" : "staff";
  return isAdmin ? "owner" : "staff";
}

function PackScreenView({
  screen,
  recordId,
  viewer,
}: {
  screen: MyScreen;
  recordId?: string;
  viewer?: ScreenViewer;
}) {
  const scope = `${screen.pack}/${screen.key}`;
  // Wherever it is shown (its own page, a place's part), a screen drawn for its reader is told who.
  const context = useRouteContext({ from: "/_app" });
  const reader = viewer ?? viewerOf(context.packRole?.name ?? null, context.isAdmin);
  const [loaded, setLoaded] = useState<Loaded | null>(
    () => (loadedScreens.get(scope) as Loaded | undefined) ?? null,
  );
  const [failed, setFailed] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // The product's own words for this pack's screens (`<pack>.<key>`) and for the packs it reads
  // (`uses`), which the pack's screen lays over its own (ADR 0980 decision 5).
  const mine = useMyScreens();
  const words = useMemo(() => {
    const packs = new Set([screen.pack, ...Object.keys(loaded?.uses ?? {})]);
    return Object.fromEntries(
      Object.entries(mine.data?.words ?? {}).filter(([key]) =>
        packs.has(key.slice(0, key.indexOf("."))),
      ),
    );
  }, [mine.data?.words, screen.pack, loaded]);
  const links = useMemo<ScreenLinks>(
    () => ({
      screen: (key, record) =>
        `/s/${screen.pack}/${key}${record ? `?record=${encodeURIComponent(record)}` : ""}`,
      record: recordHref,
      list: (object) =>
        object === "person"
          ? "/people"
          : object === "organisation"
            ? "/organisations"
            : `/x/${object}`,
      go: (href) => void navigate({ to: href }),
      refresh: () => refreshOtherScreens(queryClient, scope),
    }),
    [screen.pack, navigate, queryClient, scope],
  );
  useEffect(() => {
    let live = true;
    if (!SCREENS[scope]) {
      setFailed(true);
      return;
    }
    loadScreenCode(screen.pack, screen.key)
      .then((module) => {
        if (!live) return;
        if (!module) {
          setFailed(true);
          return;
        }
        setLoaded(module as Loaded);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [scope, screen.pack, screen.key]);
  // What the screen read and sent is held no longer than it is open.
  useEffect(() => () => forgetScreen(queryClient, scope), [queryClient, scope]);
  const hooks = useMemo(() => {
    if (!loaded) return null;
    const react = { useQuery: useScreenQuery, useMutation, useState, useEffect };
    const refused = () => {
      // A refusal can mean a right was taken away: ask the host again at once, so a
      // screen that is no longer theirs goes now, not when the cached list goes stale.
      // Refusals that keep coming (retries, polling) ask at most once in a while.
      const now = Date.now();
      if (now - lastRefusalAsk < REFUSAL_ASK_MS) return;
      lastRefusalAsk = now;
      void queryClient.invalidateQueries({ queryKey: MY_SCREENS_KEY });
    };
    const make = (of: Pick<Loaded, "createHooks" | "calls">) =>
      of.createHooks(
        react,
        staffClient(
          of.calls as Record<string, HookCalls>,
          scope,
          refused,
          () => void refreshOtherScreens(queryClient, scope),
        ),
      );
    return {
      own: make(loaded),
      // The other packs the screen reads (`uses`, ADR 1385), over the same client and scope.
      used: Object.fromEntries(
        Object.entries(loaded.uses ?? {}).map(([pack, theirs]) => [pack, make(theirs)]),
      ),
    };
  }, [loaded, scope, queryClient]);
  // One it names in `usesIfInstalled` is given only where the host says it is installed.
  const given = Object.entries(hooks?.used ?? {}).filter(
    ([pack]) => !loaded?.uses?.[pack]?.ifInstalled || screen.with?.includes(pack),
  );
  // In a page's header there is room for a few words, not for a panel.
  const inHeader = screen.record?.at === "header";
  if (failed && inHeader) {
    return (
      <FieldError>{screen.label} could not be loaded. Reload the page to try again.</FieldError>
    );
  }
  if (failed) {
    return (
      <EmptyState
        icon={TriangleAlertIcon}
        title={`${screen.label} could not be loaded`}
        description="Reload the page to try again."
        className="my-6"
      />
    );
  }
  if (!loaded || !hooks) {
    return <Skeleton className={inHeader ? "h-9 w-28" : "h-48"} aria-busy="true" />;
  }
  const Screen = loaded.Component;
  const props: Record<string, unknown> = {
    ...Object.fromEntries(given),
    [screen.pack]: hooks.own,
  };
  // A record screen takes its record as the prop it declares; another screen, the one of its own
  // records it has open (`?record=`, the builder's program), as `recordId`.
  if (recordId) props[screen.record?.as ?? "recordId"] = recordId;
  props.viewer = reader;
  // A fixed-role account reads a person's basics only (stage 79 step 12): a screen does not ask
  // for more about them, such as their ages, which the host would refuse.
  props.basicsOnly = Boolean(context.packRole);
  // Where a picture of the library is read from here, as an app's own blocks are told.
  props.mediaUrl = mediaUrl;
  props.links = links;
  // Every screen is given the texts hooks (stage 98, ADR 1320), for the conversation block a
  // pack places: the host decides each call, whatever the screen.
  props.texts = textsHooks;
  props.words = words;
  // The host's rules and lookup for an address (ADR 1690), for a screen that asks for one.
  props.addresses = ADDRESSES;
  return (
    <ScreenBoundary label={screen.label} inHeader={inHeader}>
      <div
        data-screen={scope}
        {...named("block", SCREEN_BLOCKS[scope] ?? scope)}
        {...pointAt({ kind: "block", block: scope, label: screen.label })}
      >
        <Screen {...props} />
      </div>
    </ScreenBoundary>
  );
}

/** Record tab values of screens: `s:<pack>.<screen>`. */
export const isScreenTab = (tab: unknown): tab is string =>
  typeof tab === "string" && /^s:[a-z][a-z0-9]*\.[a-zA-Z0-9]+$/.test(tab);

/**
 * Where a record of `object` is edited in a screen made for it, for a document field's "Open in"
 * link on the generic record page (U14): a record screen on the object (its tab on this page,
 * `s:<pack>.<screen>`), else a screen in the menu that writes the object (its page). Null when no
 * screen the signed-in person may open edits it.
 */
export function useEditingScreen(
  object: string,
): { label: string; tab: string } | { label: string; route: string } | null {
  const mine = useMyScreens();
  const built = (mine.data?.screens ?? []).filter((s) => isBuiltScreen(s.pack, s.key));
  // A screen in the page's header (ADR 1880) is no tab and edits nothing itself.
  const tab = built.find((s) => s.record?.object === object && s.record.at !== "header");
  if (tab) return { label: tab.label, tab: `s:${tab.pack}.${tab.key}` };
  const page = built.find((s) => s.place && !s.record && s.writes.includes(object));
  return page ? { label: page.label, route: page.route } : null;
}

/**
 * The fields of `object` that a record screen the signed-in person is given shows on its page
 * (`record.covers`, ADR 2132): the page's Details leaves them out.
 */
export function useCoveredFields(object: string): ReadonlySet<string> {
  const screens = useMyScreens().data?.screens;
  return useMemo(
    () =>
      new Set(
        (screens ?? [])
          .filter((s) => s.record?.object === object && isBuiltScreen(s.pack, s.key))
          .flatMap((s) => s.record?.covers ?? []),
      ),
    [screens, object],
  );
}

/**
 * The screen that is the page of `object`'s records (ADR 1260), when the signed-in person may
 * open it and this build holds it: a link to a record of the object opens that screen on it
 * (`<route>?record=<id>`) in place of the generic record page.
 */
export function useRecordPageScreen(object: string): {
  isPending: boolean;
  screen: { label: string; route: string } | null;
} {
  const mine = useMyScreens();
  const screen = (mine.data?.screens ?? []).find(
    (s) => s.page?.object === object && isBuiltScreen(s.pack, s.key),
  );
  return {
    isPending: mine.isPending,
    screen: screen ? { label: screen.label, route: screen.route } : null,
  };
}
