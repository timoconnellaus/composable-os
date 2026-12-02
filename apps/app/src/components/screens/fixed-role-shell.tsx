// The admin's small shell for a fixed-role account (stage 47, ADR 0660): a coach, the door, a
// rostered cleaner (ADR 0436). Its menu is the same answer the full shell reads (`places.mine`;
// stage 86 Part B: a coach sees one slice, so no links across the top, and its sidebar is Today
// and the slice's places), with a place's tabs over the page, its account menu and sign out; no
// record lists, dashboards, settings, assistant, search, notifications or create dialogs. Every
// pack role reaches `places.mine`, and a place holds only what the role may open (U3): nothing it
// renders asks the host for anything the role is refused. Whether an account gets this shell is
// the host's answer (`getSession`, read from the account); a page forced to show the full shell
// would have every other call refused by the host anyway.
import { Button } from "@composable-os/ui/components/button";
import { SidebarInset, SidebarProvider } from "@composable-os/ui/components/sidebar";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { SmartphoneIcon } from "lucide-react";
import { useEffect } from "react";
import { useMessages } from "#/lib/messages";
import { useMyPlaces } from "#/lib/places";
import { PlacesSidebar } from "../app-sidebar.tsx";
import { EmptyState } from "../empty-state.tsx";
import { PhoneSliceLinks, TopBar, useTopLinks } from "../frame/top-bar.tsx";
import { PlaceTabs } from "../places/place-tabs.tsx";
import { RouteLink } from "../places/route-link.tsx";
import { UserMenu } from "../user-menu.tsx";

export function FixedRoleLayout() {
  const { principal, signOutUrl } = useRouteContext({ from: "/_app" });
  const links = useTopLinks();
  // Marks the signed-in shell interactive, as the full shell does (the e2e specs wait for it).
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);
  return (
    <SidebarProvider className="h-dvh min-h-0 overflow-hidden" data-shell="fixed-role">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <TopBar
          links={links}
          end={
            <UserMenu
              principal={principal}
              signOutUrl={signOutUrl}
              confirmEmail={false}
              preferences={false}
            />
          }
        />
        <PhoneSliceLinks links={links} />
        <div className="flex min-h-0 min-w-0 flex-1">
          <PlacesSidebar className="md:top-14 md:h-[calc(100svh-3.5rem)]" />
          <SidebarInset className="min-h-0 min-w-0 overflow-hidden pr-[env(safe-area-inset-right)]">
            <div
              className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto"
              id="main"
              tabIndex={-1}
            >
              {/* A place's tabs over its page, as in the full shell. Its home is Today (the
                  index route), which shows FixedRoleHome when nothing is on it. */}
              <PlaceTabs />
              <div className="min-h-0 min-w-0 flex-1">
                <Outlet />
              </div>
            </div>
          </SidebarInset>
        </div>
      </div>
    </SidebarProvider>
  );
}

/** Home for a fixed-role account with nothing on Today: its places, or that its work is in the app. */
export function FixedRoleHome() {
  const t = useMessages("app");
  const mine = useMyPlaces();
  if (mine.isPending) return <Skeleton className="m-6 h-48" />;
  // Today itself is where this shows: the other places.
  const places = (mine.data?.places ?? []).filter((p) => p.key !== "today");
  if (!places.length) {
    return (
      <EmptyState
        icon={SmartphoneIcon}
        title={t("today.inTheApp")}
        description={t("today.inTheAppHelp")}
        className="mx-4 my-6 sm:mx-auto sm:max-w-xl"
      />
    );
  }
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-6 sm:px-6">
      <h1 className="text-xl font-semibold" data-page-title tabIndex={-1}>
        {t("today.nothingToday")}
      </h1>
      <div className="flex flex-wrap gap-2">
        {places.map((place) => (
          <Button key={place.key} asChild variant="outline">
            <RouteLink route={place.tabs[0]?.parts[0]?.route ?? "/"}>{place.label}</RouteLink>
          </Button>
        ))}
      </div>
    </div>
  );
}
