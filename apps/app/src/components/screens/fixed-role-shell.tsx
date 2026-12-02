// The admin's small shell for a fixed-role account (stage 47, ADR 0660): a coach, the door, a
// rostered cleaner (ADR 0436). Its menu is its places (`places.mine`, stage 79 step 12: the
// preset's coach menu for a coach), with a place's tabs over the page, its account menu and sign
// out; no record lists, dashboards, settings, assistant, search, notifications or create dialogs.
// Every pack role reaches `places.mine`, and a place holds only what the role may open (U3):
// nothing it renders asks the host for anything the role is refused. Whether an account gets this shell is the host's answer
// (`getSession`, read from the account); a page forced to show the full shell would have every
// other call refused by the host anyway.
import { Button } from "@composable-os/ui/components/button";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@composable-os/ui/components/sidebar";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { cn } from "@composable-os/ui/lib/utils";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { SmartphoneIcon } from "lucide-react";
import { useEffect } from "react";
import { useMyPlaces } from "#/lib/places";
import { PlacesSidebar } from "../app-sidebar.tsx";
import { SHELL_HEADER_HEIGHT } from "../assistant/dock-state.ts";
import { EmptyState } from "../empty-state.tsx";
import { PlaceTabs } from "../places/place-tabs.tsx";
import { RouteLink } from "../places/route-link.tsx";
import { UserMenu } from "../user-menu.tsx";

export function FixedRoleLayout() {
  const { principal, signOutUrl } = useRouteContext({ from: "/_app" });
  // Marks the signed-in shell interactive, as the full shell does (the e2e specs wait for it).
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);
  return (
    <SidebarProvider className="h-dvh overflow-hidden" data-shell="fixed-role">
      <PlacesSidebar />
      <SidebarInset className="min-h-0 min-w-0 overflow-hidden pr-[env(safe-area-inset-right)]">
        <header
          className={cn(
            "@container z-10 flex shrink-0 items-center gap-2 border-b bg-background px-4 pt-[env(safe-area-inset-top)]",
            SHELL_HEADER_HEIGHT,
          )}
          data-testid="app-header"
        >
          <SidebarTrigger aria-label="Toggle navigation" />
          <div className="flex-1" />
          <UserMenu
            principal={principal}
            signOutUrl={signOutUrl}
            confirmEmail={false}
            preferences={false}
          />
        </header>
        <div
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto"
          id="main"
          tabIndex={-1}
        >
          {/* A place's tabs over its page, as in the full shell. Its home is Today (the index
              route), which shows FixedRoleHome when nothing is on it. */}
          <PlaceTabs />
          <div className="min-h-0 min-w-0 flex-1">
            <Outlet />
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

/** Home for a fixed-role account with nothing on Today: its places, or that its work is in the app. */
export function FixedRoleHome() {
  const mine = useMyPlaces();
  if (mine.isPending) return <Skeleton className="m-6 h-48" />;
  // Today itself is where this shows: the other places.
  const places = (mine.data?.places ?? []).filter((p) => p.key !== "today");
  if (!places.length) {
    return (
      <EmptyState
        icon={SmartphoneIcon}
        title="Your work is in the app"
        noFirstStep="made-elsewhere"
        description="There is nothing for your account to open here. Sign in to the staff app on your phone."
        className="mx-4 my-6 sm:mx-auto sm:max-w-xl"
      />
    );
  }
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-6 sm:px-6">
      <h1 className="text-xl font-semibold" data-page-title tabIndex={-1}>
        Nothing on today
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
