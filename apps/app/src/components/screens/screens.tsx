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
// What a screen reads is fetched before it is drawn, on hover and as it opens (lib/screen-reads.ts),
// and when it closes everything its client read or sent is forgotten (lib/open-screens.ts).

import {
  OWN_HEADER,
  SCREEN_BLOCKS,
  SCREEN_SKELETONS,
  SCREEN_WIDTHS,
  SCREENS,
} from "virtual:cos-screens";
import type { HookCalls, ScreenLinks } from "@composable-os/client";
import { FieldError } from "@composable-os/ui/components/field";
import type { PageWidth } from "@composable-os/ui/components/page-layout";
import { PageSkeleton, type SkeletonShape } from "@composable-os/ui/components/page-skeleton";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { named } from "@composable-os/ui/lib/cos-name";
import {
  type QueryClient,
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { TriangleAlertIcon } from "lucide-react";
import {
  Component,
  type ComponentType,
  createElement,
  type ErrorInfo,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { EmptyState } from "#/components/empty-state";
import { InAppLinks } from "#/components/in-app-links";

export { NotFoundPage } from "#/components/not-found";

import { ADDRESS_RULES, addressLookup } from "#/lib/address-lookup";
import { useLiveRefresh } from "#/lib/live";
import {
  MY_SCREENS_KEY,
  type MyScreen,
  myScreensQuery,
  readMyScreens,
  useMyScreens,
} from "#/lib/my-screens";
import { openScreens } from "#/lib/open-screens";
import { PageReads, readDrawn } from "#/lib/page-reads";
import { pointAt } from "#/lib/point";
import { recordHref } from "#/lib/schema";
import { fetchReads } from "#/lib/screen-reads";
import { refreshOtherScreens, staffClient } from "#/lib/staff-client";
import { textsHooks } from "#/lib/texts";

export { type MyScreen, myScreensQuery, readMyScreens, useMyScreens };

/**
 * A screen's `useQuery`: TanStack Query's, and read again when what it read changes, for a read
 * that answers with a ticket (a pack's live read, stage 74; lib/live.ts).
 */
function useScreenQuery(options: Parameters<typeof useQuery>[0]) {
  const result = useQuery(options);
  useLiveRefresh(options.queryKey, result.refetch);
  return result;
}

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
 * the desk. Stage 169: Who's in now.
 */
const CORE_SCREENS: Readonly<Record<string, () => Promise<ComponentType>>> = {
  desk: () =>
    import("#/components/agreements/sign-at-desk").then((m) => m.SignAtDeskScreen as ComponentType),
  door: () => import("#/components/door/whos-in").then((m) => m.WhosInScreen as ComponentType),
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
  // Who's in now: a search and a list.
  door: "narrow",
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

/** The shape of core's own screens while they load, as a pack's manifest gives its screens'. */
const CORE_SCREEN_SKELETONS: Readonly<Record<string, SkeletonShape>> = {
  desk: "form",
  door: "list",
};

/** A screen's shape while it loads (ADR 2900): its manifest's `skeleton`, which the build requires. */
export function screenSkeleton(pack: string, key: string): SkeletonShape {
  const shape =
    pack === "core"
      ? Object.hasOwn(CORE_SCREEN_SKELETONS, key)
        ? CORE_SCREEN_SKELETONS[key]
        : undefined
      : Object.hasOwn(SCREEN_SKELETONS, `${pack}/${key}`)
        ? SCREEN_SKELETONS[`${pack}/${key}`]
        : undefined;
  return shape ?? "cards";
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
  if (!View) {
    return <PageSkeleton shape={screenSkeleton("core", screen.key)} label={screen.label} />;
  }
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
  page,
}: {
  screen: MyScreen;
  /** It is the whole page, not a part of another: its skeleton is as long as a page. */
  page?: boolean;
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
      {...(page ? { page } : {})}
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

/** What a pack's screen is drawn from: the same for the page and for finding what it reads. */
interface Drawing {
  screen: MyScreen;
  recordId?: string | undefined;
  viewer: ScreenViewer;
  /** A fixed-role account reads a person's basics only (stage 79 step 12). */
  basicsOnly: boolean;
  /** The product's own words, for every pack (`screens.mine`). */
  words: Readonly<Record<string, string>> | undefined;
  go: (href: string) => void;
}

/** Whether a screen opens finished: its code and what it reads are here. */
export const screenReady = (queryClient: QueryClient, screen: MyScreen, recordId?: string) => {
  const scope = `${screen.pack}/${screen.key}`;
  return loadedScreens.has(scope) && openScreens(queryClient).ready(openingId(scope, recordId));
};

/** The name a screen's data is held under: the screen, on its record. */
const openingId = (scope: string, recordId?: string) => `${scope}/${recordId ?? ""}`;

/** A pack's hooks for one of its screens, over the staff client. */
function screenHooks(loaded: Loaded, scope: string, queryClient: QueryClient) {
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
}

/** Everything a pack's screen is given. */
function screenProps(
  loaded: Loaded,
  hooks: ReturnType<typeof screenHooks>,
  { screen, recordId, viewer, basicsOnly, words, go }: Drawing,
  queryClient: QueryClient,
): Record<string, unknown> {
  const scope = `${screen.pack}/${screen.key}`;
  // The product's own words for this pack's screens (`<pack>.<key>`) and for the packs it reads
  // (`uses`), which the pack's screen lays over its own (ADR 0980 decision 5).
  const packs = new Set([screen.pack, ...Object.keys(loaded.uses ?? {})]);
  const links: ScreenLinks = {
    screen: (key, record) =>
      `/s/${screen.pack}/${key}${record ? `?record=${encodeURIComponent(record)}` : ""}`,
    record: recordHref,
    list: (object) =>
      object === "person"
        ? "/people"
        : object === "organisation"
          ? "/organisations"
          : `/x/${object}`,
    go,
    refresh: () => refreshOtherScreens(queryClient, scope),
  };
  return {
    // One it names in `usesIfInstalled` is given only where the host says it is installed.
    ...Object.fromEntries(
      Object.entries(hooks.used).filter(
        ([pack]) => !loaded.uses?.[pack]?.ifInstalled || screen.with?.includes(pack),
      ),
    ),
    [screen.pack]: hooks.own,
    // A record screen takes its record as the prop it declares; another screen, the one of its own
    // records it has open (`?record=`, the builder's program), as `recordId`.
    ...(recordId ? { [screen.record?.as ?? "recordId"]: recordId } : {}),
    viewer,
    // A screen does not ask for more about people than their basics, such as their ages, which
    // the host would refuse.
    basicsOnly,
    // Where a picture of the library is read from here, as an app's own blocks are told.
    mediaUrl,
    links,
    // Every screen is given the texts hooks (stage 98, ADR 1320), for the conversation block a
    // pack places: the host decides each call, whatever the screen.
    texts: textsHooks,
    words: Object.fromEntries(
      Object.entries(words ?? {}).filter(([key]) => packs.has(key.slice(0, key.indexOf(".")))),
    ),
    // The host's rules and lookup for an address (ADR 1690), for a screen that asks for one.
    addresses: ADDRESSES,
  };
}

/** Loads the screen's code, then what it reads, found by drawing it in memory (ADR 2900). */
async function fetchScreen(
  drawing: Drawing,
  queryClient: QueryClient,
  found: (key: QueryKey) => void,
): Promise<void> {
  const { pack, key } = drawing.screen;
  const loaded = (await loadScreenCode(pack, key)) as Loaded | null;
  if (!loaded) return;
  const hooks = screenHooks(loaded, `${pack}/${key}`, queryClient);
  await fetchReads(
    queryClient,
    createElement(loaded.Component, screenProps(loaded, hooks, drawing, queryClient)),
    found,
  );
}

/** Who the signed-in account is, as a screen is told (the `_app` route's context). */
interface Reader {
  packRole: { name: string } | null;
  isAdmin: boolean;
}

/**
 * Gets a screen ready to open: its code and what it reads. `ahead` is for a link hovered or
 * focused, which waits for the code only and never sends more than one screen's reads at a time.
 */
export async function prepareScreen(
  queryClient: QueryClient,
  screen: MyScreen,
  {
    reader,
    words,
    recordId,
    ahead,
  }: { reader: Reader; words: Drawing["words"]; recordId?: string; ahead: boolean },
): Promise<void> {
  await preloadScreen(screen.pack, screen.key);
  if (screen.pack === "core") {
    const Core = loadedScreens.get(`core/${screen.key}`) as ComponentType | undefined;
    if (!Core) return;
    // The app's own reads: kept as the app's are, not forgotten as the screen closes.
    const fetch = () => new PageReads(queryClient, [readDrawn(() => createElement(Core))]).coming;
    if (ahead) openScreens(queryClient).fetchAhead(`core/${screen.key}`, fetch);
    else await fetch();
    return;
  }
  const scope = `${screen.pack}/${screen.key}`;
  const fetch = (found: (key: QueryKey) => void) =>
    fetchScreen(
      {
        screen,
        recordId,
        viewer: viewerOf(reader.packRole?.name ?? null, reader.isAdmin),
        basicsOnly: Boolean(reader.packRole),
        words,
        go: () => undefined,
      },
      queryClient,
      found,
    );
  const id = openingId(scope, recordId);
  if (ahead) openScreens(queryClient).openAhead(id, scope, fetch);
  else await openScreens(queryClient).open(id, scope, fetch);
}

function PackScreenView({
  screen,
  recordId,
  viewer,
  page,
}: {
  screen: MyScreen;
  /** It is the whole page, not a part of another: its skeleton is as long as a page. */
  page?: boolean;
  recordId?: string;
  viewer?: ScreenViewer;
}) {
  const scope = `${screen.pack}/${screen.key}`;
  const id = openingId(scope, recordId);
  // Wherever it is shown (its own page, a place's part), a screen drawn for its reader is told who.
  const context = useRouteContext({ from: "/_app" });
  const reader = viewer ?? viewerOf(context.packRole?.name ?? null, context.isAdmin);
  const basicsOnly = Boolean(context.packRole);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const words = useMyScreens().data?.words;
  const [failed, setFailed] = useState(false);
  // Opened through its route, its code and data are here already; shown as part of another page,
  // they are fetched now. Either way it is drawn once, finished, after its skeleton.
  const [ready, setReady] = useState(() => screenReady(queryClient, screen, recordId));
  const drawing = useMemo<Drawing>(
    () => ({
      screen,
      recordId,
      viewer: reader,
      basicsOnly,
      words,
      go: (href) => void navigate({ href }),
    }),
    [screen, recordId, reader, basicsOnly, words, navigate],
  );
  // What it is fetched for as it opens; a change after that is the open screen's own to read.
  const latest = useRef(drawing);
  latest.current = drawing;
  // What the screen read and sent is held no longer than it is open.
  useEffect(() => {
    let live = true;
    const screens = openScreens(queryClient);
    if (!screens.ready(id) || !loadedScreens.has(scope)) {
      if (!SCREENS[scope]) {
        setFailed(true);
        return;
      }
      loadScreenCode(latest.current.screen.pack, latest.current.screen.key)
        .then((loaded) => {
          if (!loaded) throw new Error("not in this build");
          // Closed while its code came: nothing is read for it.
          if (!live) return;
          return screens.open(id, scope, (found) =>
            fetchScreen(latest.current, queryClient, found),
          );
        })
        .then(
          () => live && setReady(true),
          () => live && setFailed(true),
        );
    } else {
      // It came between the first drawing and now (a click while the hover still fetched).
      setReady(true);
    }
    const left = screens.show(id, scope);
    return () => {
      live = false;
      left();
    };
  }, [id, scope, queryClient]);
  const loaded = ready ? (loadedScreens.get(scope) as Loaded | undefined) : undefined;
  const hooks = useMemo(
    () => (loaded ? screenHooks(loaded, scope, queryClient) : null),
    [loaded, scope, queryClient],
  );
  const props = useMemo(
    () => (loaded && hooks ? screenProps(loaded, hooks, drawing, queryClient) : null),
    [loaded, hooks, drawing, queryClient],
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
  if (!loaded || !props) {
    return inHeader ? (
      <Skeleton className="h-9 w-28" aria-busy="true" />
    ) : (
      <PageSkeleton
        shape={screenSkeleton(screen.pack, screen.key)}
        label={screen.label}
        inPage={!page}
      />
    );
  }
  const Screen = loaded.Component;
  return (
    <ScreenBoundary label={screen.label} inHeader={inHeader}>
      <InAppLinks
        data-screen={scope}
        {...named("block", SCREEN_BLOCKS[scope] ?? scope)}
        {...pointAt({ kind: "block", block: scope, label: screen.label })}
      >
        <Screen {...props} />
      </InAppLinks>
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
