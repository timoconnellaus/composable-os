// Signed-in layout: a viewport-high (h-dvh) shell that never scrolls itself. The top bar (the
// business's name, Today, the slice links with their dots, search, Ask AI and the account menu;
// stage 86 Part C), the open slice's menu as a sidebar under it (a drawer on phones, with the
// links in a scrolling row under the bar), the page, which brings its own fixed header and single
// scroll region (PageLayout), and the assistant docked on the right when open (a sheet on
// phones). It sits outside the page, so it stays put across page changes. Plus
// the app-wide command palette, shortcut sheet and create dialogs.
import { Button } from "@composable-os/ui/components/button";
import { Kbd } from "@composable-os/ui/components/kbd";
import { SidebarInset, SidebarProvider } from "@composable-os/ui/components/sidebar";
import {
  createFileRoute,
  Link,
  notFound,
  Outlet,
  redirect,
  useRouterState,
} from "@tanstack/react-router";
import { HammerIcon, SearchIcon, SparklesIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import {
  AppCommandsProvider,
  type CreateKind,
  type CreateOptions,
  useAppCommands,
  useAppCommandsState,
} from "../components/app-commands.tsx";
import { AppSidebar } from "../components/app-sidebar.tsx";
import { usePendingCount } from "../components/approvals/hooks.ts";
import { AssistantPanel } from "../components/assistant/assistant-panel.tsx";
import {
  AssistantProvider,
  PANEL_ID,
  useAssistant,
} from "../components/assistant/assistant-provider.tsx";
import { ThreadProvider, useThreadUnread } from "../components/assistant/thread-provider.tsx";
import { VoiceProvider } from "../components/assistant/voice.tsx";
import { CommandPalette } from "../components/command-palette.tsx";
import { PhoneSliceLinks, TopBar, useTopLinks } from "../components/frame/top-bar.tsx";
import { NotFoundPage } from "../components/not-found.tsx";
import { NotificationBell } from "../components/notifications/notification-bell.tsx";
import { CreateOrganisationDialog } from "../components/organisations/create-organisation-dialog.tsx";
import { CreatePersonDialog } from "../components/people/create-person-dialog.tsx";
import { usePagePoint } from "../components/places/page-point.ts";
import { PlaceTabs } from "../components/places/place-tabs.tsx";
import { FixedRoleLayout } from "../components/screens/fixed-role-shell.tsx";
import { ShortcutSheet } from "../components/shortcut-sheet.tsx";
import { CreateTaskDialog } from "../components/tasks/create-task-dialog.tsx";
import { UserMenu } from "../components/user-menu.tsx";
import { formatDateTime } from "../lib/format.ts";
import { useHotkey } from "../lib/hotkeys.ts";
import { useMessages } from "../lib/messages.ts";
import { callOp } from "../lib/operations.ts";
import { splitRoute } from "../lib/places.ts";
import { getSession } from "../server/session.public.ts";

/**
 * For a fixed-role account: where a record's page `/x/<object>/<id>` opens instead, the route of a
 * record screen on that object that `screens.mine` lists for it (`/s/<pack>/<key>?record=<id>`),
 * or null. It asks the host the one question such an account may ask (`screens.mine`); nothing
 * here decides who may read the record: the screen's own calls are the host's to answer.
 */
async function recordScreenFor(pathname: string): Promise<string | null> {
  const match = /^\/x\/([a-z][a-z0-9]*\.[a-z][a-z0-9]*)\/([A-Za-z0-9_-]{1,64})\/?$/.exec(pathname);
  if (!match) return null;
  const [, object, id] = match as unknown as [string, string, string];
  const mine = await callOp("screens.mine", {}).catch(() => null);
  const screen = mine?.screens.find((s) => s.record?.object === object);
  if (!screen) return null;
  return `/s/${encodeURIComponent(screen.pack)}/${encodeURIComponent(screen.key)}?record=${encodeURIComponent(id)}`;
}

/**
 * Whether a fixed-role account's places (`places.mine`) open `pathname`: a tab's own route, the
 * home of one of its slices (stage 86 Part D), or a person's page under Members when Members is
 * theirs (a coach's basics, stage 79 step 12).
 */
async function placesOpen(pathname: string): Promise<boolean> {
  const mine = await callOp("places.mine", {}).catch(() => null);
  const routes = [
    ...(mine?.places ?? []).flatMap((p) =>
      p.tabs.flatMap((t) => t.parts.map((part) => splitRoute(part.route).path)),
    ),
    ...(mine?.slices ?? []).map((s) => s.home.route),
  ];
  const path = pathname.replace(/\/$/, "") || "/";
  if (routes.includes(path)) return true;
  return routes.includes("/people") && /^\/people\/[A-Za-z0-9_-]{1,64}$/.test(path);
}

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const {
      principal,
      user,
      packRole,
      navPermissions,
      signOutUrl,
      setupOpen,
      identityProvider,
      support,
    } = await getSession();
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
      !(await placesOpen(location.pathname))
    ) {
      // A record's own page (a notice's link, `/x/<object>/<id>`) opens the record screen the host
      // lists for this account on that object, if there is one (ADR 0708: a procedure's reader).
      const opens = await recordScreenFor(location.pathname);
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
    };
  },
  component: AppLayout,
  notFoundComponent: () => <NotFoundPage />,
});

function AppLayout() {
  const { packRole } = Route.useRouteContext();
  if (packRole) return <FixedRoleLayout />;
  return <FullLayout />;
}

function FullLayout() {
  const { user } = Route.useRouteContext();
  const t = useMessages("app");
  const pending = usePendingCount();
  const links = useTopLinks(
    pending
      ? { count: pending, label: t("frame.approvalsWaiting", { count: pending }) }
      : undefined,
  );
  useFocusOnNavigate();
  const pagePoint = usePagePoint();
  return (
    <AppCommandsProvider>
      <AssistantProvider>
        <ThreadProvider>
          <VoiceProvider>
            <a
              href="#main"
              className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm shadow focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
            >
              {t("frame.skip")}
            </a>
            <SidebarProvider className="h-dvh min-h-0 overflow-hidden">
              {/* The top bar over the sidebar and the page (stage 86 Part C); the assistant docks
                  beside both, its header level with the bar. */}
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <TopBar links={links} end={<HeaderEnd />} />
                <PhoneSliceLinks links={links} />
                <div className="flex min-h-0 min-w-0 flex-1">
                  <AppSidebar className="md:top-14 md:h-[calc(100svh-3.5rem)]" />
                  <SidebarInset className="min-h-0 min-w-0 overflow-hidden pr-[env(safe-area-inset-right)]">
                    <SupportBanner />
                    <div
                      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto [view-transition-name:page]"
                      id="main"
                      tabIndex={-1}
                      {...pagePoint}
                    >
                      {/* A place's tabs, over the page of each (stage 79 step 6); the page fills
                          the rest, as it filled the whole before. */}
                      <PlaceTabs />
                      <div className="min-h-0 min-w-0 flex-1">
                        <Outlet />
                      </div>
                    </div>
                  </SidebarInset>
                </div>
              </div>
              <AssistantPanel canApprove={user.role !== "viewer"} />
            </SidebarProvider>
            <AppOverlays />
          </VoiceProvider>
        </ThreadProvider>
      </AssistantProvider>
    </AppCommandsProvider>
  );
}

/**
 * After a page change, moves focus to the new page's title when focus would otherwise be lost
 * (the clicked link unmounted, or nothing had focus), so keyboard and screen-reader users land
 * on the page they opened. Focus that is still somewhere sensible (a dialog, the palette) stays.
 */
function useFocusOnNavigate() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const frame = requestAnimationFrame(() => {
      const current = document.activeElement;
      if (current && current !== document.body && current.isConnected) return;
      document.querySelector<HTMLElement>("[data-page-title]")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);
}

/** Opens and closes the assistant panel (Cmd-J). */
function AssistantButton() {
  const t = useMessages("app");
  const assistant = useAssistant();
  const { unread } = useThreadUnread();
  return (
    <Button
      variant={assistant.open ? "secondary" : "ghost"}
      size="sm"
      className="relative"
      onClick={() => assistant.toggle()}
      aria-label={unread ? t("frame.askAiUnread", { count: unread }) : t("frame.askAi")}
      aria-expanded={assistant.open}
      aria-controls={assistant.open ? PANEL_ID : undefined}
      aria-keyshortcuts="Meta+J Control+J"
      data-testid="open-assistant"
    >
      <SparklesIcon />
      <span className="hidden @lg:inline">{t("frame.askAi")}</span>
      <Kbd className="hidden @lg:inline-flex">{t("frame.askAiKeys")}</Kbd>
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
  const t = useMessages("app");
  if (!support) return null;
  return (
    <div
      role="status"
      data-testid="support-banner"
      className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 bg-amber-500 px-4 py-1.5 text-sm font-medium text-amber-950"
    >
      <span>
        {t("frame.support", { email: support.staffEmail, at: formatDateTime(support.expiresAt) })}
      </span>
      <a href="/support/exit" className="underline underline-offset-2">
        {t("frame.endSupport")}
      </a>
    </div>
  );
}

/**
 * Build (stage 87, ADR 1090): the link to the builder, for the business's owner and admins
 * (`extensions:manage`). The frame draws it, not the product's menu, so no menu can remove it.
 */
function BuildLink() {
  const { isAdmin } = Route.useRouteContext();
  const t = useMessages("app");
  if (!isAdmin) return null;
  return (
    <Button variant="ghost" size="sm" asChild>
      <Link to="/build" data-testid="open-build" aria-label={t("frame.build")}>
        <HammerIcon />
        <span className="hidden @lg:inline">{t("frame.build")}</span>
      </Link>
    </Button>
  );
}

/** The top bar's end in the full shell: search, Ask AI, notices and the account menu. */
function HeaderEnd() {
  const { principal, signOutUrl } = Route.useRouteContext();
  const { openPalette } = useAppCommands();
  const t = useMessages("app");
  return (
    <>
      <Button
        variant="outline"
        className="size-11 gap-2 px-0 text-muted-foreground md:size-9 @5xl:h-9 @5xl:w-56 @5xl:justify-start @5xl:px-3 @6xl:w-64"
        onClick={openPalette}
        data-testid="open-palette"
        aria-label={t("frame.search")}
        aria-keyshortcuts="Meta+K Control+K"
      >
        {/* In a narrow bar (a tablet, the assistant docked beside) search is its icon, so the
            links across the top keep their room. */}
        <SearchIcon />
        <span className="hidden truncate @5xl:inline">{t("frame.searchPlaceholder")}</span>
        <Kbd className="ml-auto hidden @6xl:inline-flex">{t("frame.searchKeys")}</Kbd>
      </Button>
      <BuildLink />
      <AssistantButton />
      <NotificationBell />
      <UserMenu principal={principal} signOutUrl={signOutUrl} />
    </>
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
      <CommandPalette
        open={state.palette}
        onOpenChange={state.setPalette}
        onCreate={state.create}
        onShowShortcuts={() => state.setShortcuts(true)}
        isAdmin={isAdmin}
        navPermissions={navPermissions}
      />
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
