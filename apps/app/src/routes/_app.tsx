// Signed-in layout: a viewport-high (h-dvh) shell that never scrolls itself. The frame
// (components/frame/slice-frame.tsx, stage 86 Part C): the top bar with the business's name, Today
// and the slice links, search, Build, Ask AI, notices and the user menu; the open slice's menu as
// a sidebar under it (a drawer on phones); a place's tabs; the page, which brings its own fixed
// header and single scroll region (PageLayout); and the assistant docked on the right when open (a
// sheet on phones). It sits outside the page, so it stays put across page changes. Plus the
// app-wide command palette, shortcut sheet and create dialogs.
import { Button } from "@composable-os/ui/components/button";
import { Kbd } from "@composable-os/ui/components/kbd";
import { SidebarProvider, useSidebar } from "@composable-os/ui/components/sidebar";
import type { QueryClient } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  notFound,
  Outlet,
  redirect,
  useRouterState,
} from "@tanstack/react-router";
import { HammerIcon, SearchIcon, SparklesIcon } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useMemo } from "react";
import {
  AppCommandsProvider,
  type CreateKind,
  type CreateOptions,
  useAppCommands,
  useAppCommandsState,
} from "../components/app-commands.tsx";
import { usePlaceBadges } from "../components/app-sidebar.tsx";
import { AssistantPanel } from "../components/assistant/assistant-panel.tsx";
import {
  AssistantProvider,
  PANEL_ID,
  useAssistant,
} from "../components/assistant/assistant-provider.tsx";
import { ThreadProvider, useThreadUnread } from "../components/assistant/thread-provider.tsx";
import { VoiceProvider } from "../components/assistant/voice.tsx";
import { CommandPalette } from "../components/command-palette.tsx";
import { SideAddMenu } from "../components/frame/side-add.tsx";
import { SideFrame, searchWords } from "../components/frame/side-frame.tsx";
import { SideSearch } from "../components/frame/side-search.tsx";
import { SliceFrame } from "../components/frame/slice-frame.tsx";
import { NotFoundPage } from "../components/not-found.tsx";
import { NotificationBell } from "../components/notifications/notification-bell.tsx";
import { CreateOrganisationDialog } from "../components/organisations/create-organisation-dialog.tsx";
import { CreatePersonDialog } from "../components/people/create-person-dialog.tsx";
import { usePagePoint } from "../components/places/page-point.ts";
import { PlaceTabs, usePlaceTabsShown } from "../components/places/place-tabs.tsx";
import { useProductName } from "../components/product-name.ts";
import {
  ReviewButton,
  ReviewProvider,
  useReviewAvailable,
} from "../components/review/review-mode.tsx";
import { FixedRoleLayout } from "../components/screens/fixed-role-shell.tsx";
import { readMyScreens } from "../components/screens/screens.tsx";
import { ShortcutSheet } from "../components/shortcut-sheet.tsx";
import { CreateTaskDialog } from "../components/tasks/create-task-dialog.tsx";
import { UserMenu } from "../components/user-menu.tsx";
import { useAiOn } from "../lib/ai.ts";
import { useFocusOnNavigate } from "../lib/focus-on-navigate.ts";
import { formatDateTime } from "../lib/format.ts";
import { useHotkey } from "../lib/hotkeys.ts";
import { unplacedNav } from "../lib/nav-unplaced.ts";
import { placeCommands, readMyPlaces, splitRoute, useMyPlaces, useSide } from "../lib/places.ts";
import { useOp } from "../lib/query.ts";
import { schemaObjectsQuery } from "../lib/schema.ts";
import { searchAdapter } from "../lib/search-adapter.ts";
import { readSession } from "../lib/session.ts";
import type { SideResult } from "../lib/side.ts";
import { keepTabFor } from "../lib/tab-person.ts";

/**
 * For a fixed-role account: where a record's page `/x/<object>/<id>` opens instead, the route of a
 * record screen on that object that `screens.mine` lists for it (`/s/<pack>/<key>?record=<id>`),
 * or null. It asks the host the one question such an account may ask (`screens.mine`); nothing
 * here decides who may read the record: the screen's own calls are the host's to answer.
 */
async function recordScreenFor(
  client: QueryClient,
  userId: string,
  pathname: string,
): Promise<string | null> {
  const match = /^\/x\/([a-z][a-z0-9]*\.[a-z][a-z0-9]*)\/([A-Za-z0-9_-]{1,64})\/?$/.exec(pathname);
  if (!match) return null;
  const [, object, id] = match as unknown as [string, string, string];
  const mine = await readMyScreens(client, userId).catch(() => null);
  const screen = mine?.screens.find((s) => s.record?.object === object);
  if (!screen) return null;
  return `/s/${encodeURIComponent(screen.pack)}/${encodeURIComponent(screen.key)}?record=${encodeURIComponent(id)}`;
}

/**
 * Whether a fixed-role account's places (`places.mine`) open `pathname`: a tab's own route, or a
 * person's page under Members when Members is theirs (a coach's basics, stage 79 step 12).
 */
async function placesOpen(client: QueryClient, userId: string, pathname: string): Promise<boolean> {
  const mine = await readMyPlaces(client, userId).catch(() => null);
  const routes = (mine?.places ?? []).flatMap((p) =>
    p.tabs.flatMap((t) => t.parts.map((part) => splitRoute(part.route).path)),
  );
  const path = pathname.replace(/\/$/, "") || "/";
  if (routes.includes(path)) return true;
  return routes.includes("/people") && /^\/people\/[A-Za-z0-9_-]{1,64}$/.test(path);
}

export const Route = createFileRoute("/_app")({
  // The session and the menu come from the page's query cache (lib/session.ts, ADR 1250): a
  // navigation, or the hover that preloads it, asks the host only when they have gone stale.
  beforeLoad: async ({ location, context }) => {
    const {
      principal,
      user,
      packRole,
      navPermissions,
      signOutUrl,
      setupOpen,
      setupScreen,
      identityProvider,
      support,
      build,
      ai,
      sideMenu,
    } = await readSession(context.queryClient);
    if (!principal || !user) {
      throw redirect({ to: "/sign-in", search: { redirect: location.href } });
    }
    // A fixed-role account (a coach, the door, a rostered cleaner; ADR 0436) has the small shell
    // and its places only (stage 47, ADR 0660; stage 79 step 12): every other page is "not
    // found", before any of its loaders asks the host for anything the role is refused.
    if (
      packRole &&
      location.pathname !== "/" &&
      !location.pathname.startsWith("/s/") &&
      !(await placesOpen(context.queryClient, user.id, location.pathname))
    ) {
      // A record's own page (a notice's link, `/x/<object>/<id>`) opens the record screen the host
      // lists for this account on that object, if there is one (ADR 0708: a procedure's reader).
      const opens = await recordScreenFor(context.queryClient, user.id, location.pathname);
      if (opens) throw redirect({ href: opens });
      throw notFound();
    }
    // First visit after install: the admin finishes setting up first (skippable, ADR 0167).
    if (setupOpen && location.pathname !== "/setup" && !support) {
      throw redirect({ to: "/setup" });
    }
    return {
      principal,
      user,
      packRole,
      navPermissions,
      signOutUrl,
      identityProvider,
      support,
      isAdmin: user.role === "admin",
      build,
      ai,
      // Whether the business has the one side menu (ADR 2700); which frame is drawn, no more.
      sideMenu,
      // The product has a setup screen of its own, which an admin sees without the menu.
      setupScreen: setupScreen && user.role === "admin",
    };
  },
  // The shell's reads, started before it renders: the menu, the screens and the objects every
  // generic page needs. In the browser only, and never waited on: the shell draws its own
  // skeletons, and pages wait for what they need in their own loaders. The one side menu names the
  // open page (ADR 2700), so where there is one the server waits for the menu: a title does not change
  // once the page is up.
  loader: ({ context }) => {
    const { queryClient, user, packRole, sideMenu } = context;
    if (typeof window === "undefined") {
      if (!sideMenu) return;
      return readMyPlaces(queryClient, user.id).then(
        () => undefined,
        () => undefined,
      );
    }
    void readMyPlaces(queryClient, user.id).catch(() => undefined);
    void readMyScreens(queryClient, user.id).catch(() => undefined);
    // A fixed-role account reads no schema (its role is refused it).
    if (!packRole) void queryClient.prefetchQuery(schemaObjectsQuery());
  },
  component: AppLayout,
  notFoundComponent: () => <NotFoundPage />,
});

function AppLayout() {
  const { user, packRole, setupScreen } = Route.useRouteContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Before any screen's own effects, which read what the tab kept.
  useLayoutEffect(() => {
    try {
      keepTabFor(user.id, window.sessionStorage);
    } catch {
      // The browser refuses the tab's storage, so nothing was kept in it.
    }
  }, [user.id]);
  if (packRole) return <FixedRoleLayout />;
  if (setupScreen && pathname === "/setup") return <SetupLayout />;
  return <FullLayout />;
}

/**
 * The frame of a product's own setup screen (the gym's "Your gym"): the top bar with the
 * business's name and the account menu, and the screen. No menu: there is nowhere to go yet.
 */
function SetupLayout() {
  const { principal, signOutUrl } = Route.useRouteContext();
  const productName = useProductName();
  const settings = useOp("settings.get", {}, { staleTime: 60_000 });
  // Marks the page interactive, as the other shells do (the e2e specs wait for it).
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);
  return (
    <div className="flex h-dvh flex-col overflow-y-auto bg-background text-foreground">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-topbar-border bg-topbar px-4 text-topbar-foreground [&_[data-variant=ghost]]:hover:bg-topbar-muted [&_[data-variant=ghost]]:hover:text-topbar-foreground">
        <span className="truncate text-base font-semibold tracking-tight">
          {settings.data?.orgName ?? productName}
        </span>
        <span className="flex-1" />
        <UserMenu
          principal={principal}
          signOutUrl={signOutUrl}
          confirmEmail={false}
          preferences={false}
        />
      </header>
      <main id="main" className="flex flex-1 justify-center px-4 py-12 max-sm:py-6">
        <Outlet />
      </main>
    </div>
  );
}

function FullLayout() {
  const { user, ai } = Route.useRouteContext();
  const side = useSide();
  useFocusOnNavigate();
  const shell = (
    <ReviewProvider role={user.role}>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm shadow focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <SidebarProvider className="h-dvh overflow-hidden">
        {side === null ? <FullFrame /> : <FullSideFrame />}
        {ai && <AssistantPanel canApprove={user.role !== "viewer"} />}
      </SidebarProvider>
      <AppOverlays />
    </ReviewProvider>
  );
  return (
    <AppCommandsProvider>
      {ai ? (
        <AssistantProvider>
          <ThreadProvider>
            <VoiceProvider>{shell}</VoiceProvider>
          </ThreadProvider>
        </AssistantProvider>
      ) : (
        // AI is off (ADR 1800): no assistant is mounted, so its shortcut does nothing and every
        // "Ask AI" button of a page (ask-buttons.tsx) renders nothing.
        shell
      )}
    </AppCommandsProvider>
  );
}

/** Opens and closes the assistant panel (Cmd-J). */
function AssistantButton({
  words = "hidden @lg:inline",
  shortcut = true,
}: {
  words?: string;
  /** Whether the button shows its shortcut beside its words. */
  shortcut?: boolean;
}) {
  const assistant = useAssistant();
  const { unread } = useThreadUnread();
  return (
    <Button
      variant={assistant.open ? "secondary" : "ghost"}
      size="sm"
      className="relative"
      onClick={() => assistant.toggle()}
      // The name holds the words shown, the shortcut too, so a person who says what they see is
      // understood (WCAG 2.5.3).
      aria-label={[shortcut ? "Ask AI ⌘J" : "Ask AI", unread && `${unread} unread`]
        .filter(Boolean)
        .join(", ")}
      aria-expanded={assistant.open}
      aria-controls={assistant.open ? PANEL_ID : undefined}
      aria-keyshortcuts="Meta+J Control+J"
      data-testid="open-assistant"
    >
      <SparklesIcon />
      <span className={words}>Ask AI</span>
      {shortcut && <Kbd className="hidden @lg:inline-flex">⌘J</Kbd>}
      {unread > 0 && (
        <span
          className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-medium text-primary-foreground tabular-nums"
          data-testid="assistant-unread"
          aria-hidden
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Button>
  );
}

/** Shown on every page while the signed-in user is a support user (ADR 0212). */
function SupportBanner() {
  const { support } = Route.useRouteContext();
  if (!support) return null;
  return (
    <div
      role="status"
      data-testid="support-banner"
      className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 bg-amber-500 px-4 py-1.5 text-sm font-medium text-amber-950"
    >
      <span>
        Support session ({support.staffEmail}) — access expires at{" "}
        {formatDateTime(support.expiresAt)}
      </span>
      <a href="/support/exit" className="underline underline-offset-2">
        End session
      </a>
    </div>
  );
}

/**
 * Build (stage 87, ADR 1090): the link to the builder, for the business's owner and admins
 * (`extensions:manage`). The frame draws it, not the product's menu, so no menu can remove it;
 * only the product can, whole (`build: false`, ADR 1420), and the session says so (`build`).
 */
function BuildLink({ words = "hidden @lg:inline" }: { words?: string }) {
  const { build } = Route.useRouteContext();
  if (!build) return null;
  return (
    <Button variant="ghost" size="sm" asChild>
      <Link to="/build" data-testid="open-build">
        <HammerIcon />
        <span className={words}>Build</span>
      </Link>
    </Button>
  );
}

/** Opens search, the command palette (Cmd-K). */
function SearchButton({ className }: { className?: string }) {
  const { openPalette } = useAppCommands();
  const { setOpenMobile } = useSidebar();
  return (
    <Button
      variant="outline"
      className={className}
      onClick={() => {
        setOpenMobile(false);
        openPalette();
      }}
      data-testid="open-palette"
      aria-label="Search or jump to"
      aria-keyshortcuts="Meta+K Control+K"
    >
      <SearchIcon />
      <span className="truncate">Search</span>
    </Button>
  );
}

/** Closes the phone's drawer when what is inside it is clicked: what it opens takes the screen. */
function DrawerCloses({ className, children }: { className?: string; children: ReactNode }) {
  const { setOpenMobile } = useSidebar();
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the buttons inside are what is clicked.
    // biome-ignore lint/a11y/useKeyWithClickEvents: the buttons inside handle their own keys.
    <div className={className} onClickCapture={() => setOpenMobile(false)}>
      {children}
    </div>
  );
}

/**
 * The full shell's frame: the top bar's end (search, Build, Ask AI, notices, the user menu; on a
 * phone, in the drawer under the menu, as the design's phone bar has room for notices only), the
 * counts on Today and on the menu's entries, the support banner and a place's tabs.
 */
function FullFrame() {
  const { principal, signOutUrl, ai } = Route.useRouteContext();
  const { isMobile } = useSidebar();
  const { badgeOf, pending } = usePlaceBadges();
  const pagePoint = usePagePoint();
  const tabs = usePlaceTabsShown();
  // The business's name across the top, else the deployment's label (the frame's).
  const settings = useOp("settings.get", {}, { staleTime: 60_000 });
  const userMenu = <UserMenu principal={principal} signOutUrl={signOutUrl} />;
  // Only for whoever may review: the bar keeps a slot for what it is given, drawn or not.
  const review = useReviewAvailable() ? <ReviewButton /> : undefined;
  return (
    <SliceFrame
      businessName={settings.data?.orgName}
      badgeOf={badgeOf}
      reviewCount={pending}
      banner={<SupportBanner />}
      placeTabs={tabs ? <PlaceTabs /> : undefined}
      mainProps={pagePoint}
      end={
        isMobile
          ? {
              review,
              notificationBell: <NotificationBell />,
              drawerFoot: (
                <div className="flex flex-col gap-2 border-t border-sidebar-border p-2">
                  <SearchButton className="h-11 w-full justify-start gap-2 px-3 text-muted-foreground" />
                  <DrawerCloses className="flex items-center gap-2">
                    <BuildLink />
                    {ai && <AssistantButton />}
                  </DrawerCloses>
                  {userMenu}
                </div>
              ),
            }
          : {
              search: (
                <SearchButton className="h-9 w-full justify-start gap-2 border-topbar-field-border bg-topbar-field px-3 text-topbar-muted-foreground hover:bg-topbar-muted hover:text-topbar-foreground @max-[64rem]:justify-center @max-[64rem]:px-0 @max-[64rem]:[&>span]:sr-only" />
              ),
              build: <BuildLink />,
              askAI: ai ? <AssistantButton /> : undefined,
              review,
              notificationBell: <NotificationBell />,
              userMenu,
            }
      }
    >
      <Outlet />
    </SliceFrame>
  );
}

/** Build and Ask AI have their words where the bar has room for them beside its wide search. */
const BAR_WORDS = "sr-only @5xl:not-sr-only";

/** The full shell in the one side menu's frame (ADR 2700): the same tools, one menu. */
function FullSideFrame() {
  const { principal, signOutUrl, ai } = Route.useRouteContext();
  const answer = useSide();
  const side = answer === "loading" ? null : answer;
  const { badgeOf } = usePlaceBadges();
  const pagePoint = usePagePoint();
  const tabs = usePlaceTabsShown();
  const { openPalette, create } = useAppCommands();
  const settings = useOp("settings.get", {}, { staleTime: 60_000 });
  const review = useReviewAvailable() ? <ReviewButton /> : undefined;
  return (
    <SideFrame
      side={side}
      businessName={settings.data?.orgName}
      searchPlaceholder={searchWords(side, true)}
      onSearch={openPalette}
      add={side?.add.length ? <SideAddMenu add={side.add} onCreate={create} /> : undefined}
      build={<BuildLink words={BAR_WORDS} />}
      askAI={ai ? <AssistantButton words={BAR_WORDS} shortcut={false} /> : undefined}
      review={review}
      notificationBell={<NotificationBell />}
      userMenu={<UserMenu principal={principal} signOutUrl={signOutUrl} named={false} />}
      tools={
        <>
          <BuildLink words="inline" />
          {ai && <AssistantButton words="inline" shortcut={false} />}
        </>
      }
      badgeOf={badgeOf}
      banner={<SupportBanner />}
      placeTabs={tabs ? <PlaceTabs /> : undefined}
      mainProps={pagePoint}
    >
      <Outlet />
    </SideFrame>
  );
}

/** Search with the one side menu, and what it finds that no menu holds (U16). */
function FullSideSearch() {
  const { isAdmin, navPermissions } = Route.useRouteContext();
  const state = useAppCommandsState();
  const answer = useSide();
  const side = answer === "loading" ? null : answer;
  const mine = useMyPlaces().data;
  const aiOn = useAiOn();
  const { setShortcuts } = state;
  const others = useMemo<SideResult[]>(
    () => [
      // A page the person may open that this role's side menu leaves out.
      ...placeCommands(mine ?? { places: [], settings: [] }).map((c) => ({
        id: c.id,
        kind: "other" as const,
        label: c.label,
        hint: c.kind === "settings" ? "Settings" : null,
        icon: c.icon,
        route: c.route,
        words: c.keywords,
      })),
      ...unplacedNav(mine, { isAdmin, navPermissions, aiOn }).map((item) => ({
        id: `nav:${item.to}`,
        kind: "other" as const,
        label: item.label,
        hint: item.to.startsWith("/settings/") ? "Settings" : null,
        icon: item.to.startsWith("/settings/") ? "settings" : null,
        route: item.to,
        words: item.keywords ?? [],
      })),
      {
        id: "import",
        kind: "other",
        label: "Import CSV",
        hint: null,
        icon: null,
        route: "/import",
        words: ["upload", "spreadsheet"],
      },
      {
        id: "shortcuts",
        kind: "other",
        label: "Keyboard shortcuts",
        hint: null,
        icon: null,
        route: null,
        run: () => setShortcuts(true),
        words: ["help", "keys", "hotkeys"],
      },
    ],
    [mine, isAdmin, navPermissions, aiOn, setShortcuts],
  );
  return (
    <SideSearch
      open={state.palette}
      onOpenChange={state.setPalette}
      side={side}
      records={searchAdapter}
      others={others}
      placeholder={searchWords(side, true)}
      onCreate={state.create}
    />
  );
}

/**
 * What `c` creates on a screen: a task about the record on a record page, a task on Tasks, an
 * organisation on the Organisations list, and a person on People and elsewhere.
 */
function createKindFor(pathname: string): { kind: CreateKind; options?: CreateOptions } {
  const record = /^\/(people|organisations)\/((?:per|org)_[^/]+)\/?$/.exec(pathname);
  if (record?.[2]) {
    const object = record[1] === "people" ? "person" : "organisation";
    return { kind: "task", options: { link: { object, id: record[2] } } };
  }
  if (pathname.startsWith("/tasks")) return { kind: "task" };
  if (pathname.startsWith("/organisations")) return { kind: "organisation" };
  return { kind: "person" };
}

/** Dialogs controlled by AppCommands, plus the global shortcuts that open them. */
function AppOverlays() {
  const { isAdmin, navPermissions } = Route.useRouteContext();
  const state = useAppCommandsState();
  const side = useSide();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useHotkey("mod+k", () => state.setPalette(!state.palette), { global: true });
  useHotkey("?", () => state.setShortcuts(true));
  // `c` creates in context (see createKindFor).
  useHotkey("c", () => {
    const target = createKindFor(pathname);
    state.create(target.kind, target.options);
  });
  // Marks the signed-in shell interactive; end-to-end tests wait for it before using shortcuts.
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);

  return (
    <>
      {side === null ? (
        <CommandPalette
          open={state.palette}
          onOpenChange={state.setPalette}
          onCreate={state.create}
          onShowShortcuts={() => state.setShortcuts(true)}
          isAdmin={isAdmin}
          navPermissions={navPermissions}
        />
      ) : (
        <FullSideSearch />
      )}
      <ShortcutSheet open={state.shortcuts} onOpenChange={state.setShortcuts} />
      <CreatePersonDialog
        open={state.creating === "person"}
        onOpenChange={(open) => state.setCreating(open ? "person" : null)}
      />
      <CreateOrganisationDialog
        open={state.creating === "organisation"}
        onOpenChange={(open) => state.setCreating(open ? "organisation" : null)}
      />
      <CreateTaskDialog
        open={state.creating === "task"}
        onOpenChange={(open) => state.setCreating(open ? "task" : null)}
        {...(state.createOptions.link ? { link: state.createOptions.link } : {})}
      />
    </>
  );
}
