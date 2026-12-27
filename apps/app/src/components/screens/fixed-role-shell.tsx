// The admin's small shell for a fixed-role account (stage 47, ADR 0660): a coach, the door, a
// rostered cleaner (ADR 0436). Its menu is its places (`places.mine`, stage 79 step 12: the
// preset's coach menu for a coach), in the frame's slices (stage 86: a coach sees the links to
// their slices across the top, none when they see one), with a place's tabs over the page, its account menu
// and sign out; no record lists, dashboards, settings, assistant, search, notifications or create
// dialogs.
// Every pack role reaches `places.mine`, and a place holds only what the role may open (U3):
// nothing it renders asks the host for anything the role is refused. Whether an account gets this shell is the host's answer
// (`getSession`, read from the account); a page forced to show the full shell would have every
// other call refused by the host anyway.

import { Button } from "@composable-os/ui/components/button";
import { pageWidthClass } from "@composable-os/ui/components/page-layout";
import { SidebarProvider, useSidebar } from "@composable-os/ui/components/sidebar";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { cn } from "@composable-os/ui/lib/utils";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { SmartphoneIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useFocusOnNavigate } from "#/lib/focus-on-navigate";
import { useHotkey } from "#/lib/hotkeys";
import { useMyPlaces, useSide } from "#/lib/places";
import type { MySide } from "#/lib/side";
import { EmptyState } from "../empty-state.tsx";
import { SideAddMenu } from "../frame/side-add.tsx";
import { SideFrame, searchWords } from "../frame/side-frame.tsx";
import { SideSearch } from "../frame/side-search.tsx";
import { SliceFrame } from "../frame/slice-frame.tsx";
import { PlaceTabs, usePlaceTabsShown } from "../places/place-tabs.tsx";
import { RouteLink } from "../places/route-link.tsx";
import { UserMenu } from "../user-menu.tsx";

export function FixedRoleLayout() {
  // Marks the signed-in shell interactive, as the full shell does (the e2e specs wait for it).
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);
  const side = useSide();
  return (
    <SidebarProvider className="h-dvh overflow-hidden" data-shell="fixed-role">
      {side === null ? (
        <FixedRoleFrame />
      ) : (
        <FixedRoleSideFrame side={side === "loading" ? null : side} />
      )}
    </SidebarProvider>
  );
}

/**
 * The one side menu's frame for the same account (ADR 2700). Its search finds the pages of its own
 * menu and asks the host for no record, which the role is refused; Add has only what opens a page.
 */
function FixedRoleSideFrame({ side }: { side: MySide | null }) {
  const { principal, signOutUrl } = useRouteContext({ from: "/_app" });
  const [searching, setSearching] = useState(false);
  const tabs = usePlaceTabsShown();
  const add = (side?.add ?? []).filter((entry) => entry.route !== null);
  useFocusOnNavigate();
  useHotkey("mod+k", () => setSearching((open) => !open), { global: true });
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm shadow focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <SideFrame
        side={side}
        searchPlaceholder={searchWords(side, false)}
        onSearch={() => setSearching(true)}
        add={add.length ? <SideAddMenu add={add} onCreate={() => undefined} /> : undefined}
        userMenu={
          <UserMenu
            principal={principal}
            signOutUrl={signOutUrl}
            confirmEmail={false}
            preferences={false}
            named={false}
          />
        }
        placeTabs={tabs ? <PlaceTabs /> : undefined}
      >
        <Outlet />
      </SideFrame>
      <SideSearch
        open={searching}
        onOpenChange={setSearching}
        side={side}
        records={null}
        placeholder={searchWords(side, false)}
      />
    </>
  );
}

/**
 * The same frame as the full shell's (stage 86 Part C): the top bar with the business's name and
 * the links to the role's slices (none when it sees one), its menu as the sidebar, a place's tabs
 * over its page. Its bar's end is the account menu alone (in the drawer on a phone).
 */
function FixedRoleFrame() {
  const { principal, signOutUrl } = useRouteContext({ from: "/_app" });
  const { isMobile } = useSidebar();
  const tabs = usePlaceTabsShown();
  const userMenu = (
    <UserMenu
      principal={principal}
      signOutUrl={signOutUrl}
      confirmEmail={false}
      preferences={false}
    />
  );
  return (
    <SliceFrame
      placeTabs={tabs ? <PlaceTabs /> : undefined}
      end={
        isMobile
          ? { drawerFoot: <div className="border-t border-sidebar-border p-2">{userMenu}</div> }
          : { userMenu }
      }
    >
      {/* Its home is Today (the index route), which shows FixedRoleHome when nothing is on it. */}
      <Outlet />
    </SliceFrame>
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
        description="There is nothing for your account to open here. Sign in to the staff app on your phone."
        className="mx-4 my-6 sm:mx-auto sm:max-w-xl"
      />
    );
  }
  return (
    <div className={cn(pageWidthClass("narrow"), "grid gap-6 px-4 py-6 sm:px-6")}>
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
