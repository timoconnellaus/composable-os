// The admin's small shell for a fixed-role account (stage 47, ADR 0660): a coach, the door, a
// rostered cleaner (ADR 0436). Its menu is the side menu the product gives its role (ADR 2700),
// with a page's tabs over the page, search over that menu, its account menu and sign out; no record
// lists, dashboards, settings, assistant, notifications or create dialogs.
// Every pack role reaches `places.mine`, and a menu holds only what the role may open (U3):
// nothing it renders asks the host for anything the role is refused. Whether an account gets this
// shell is the host's answer (`getSession`, read from the account); a page forced to show the full
// shell would have every other call refused by the host anyway.

import { Button } from "@composable-os/ui/components/button";
import { pageWidthClass } from "@composable-os/ui/components/page-layout";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { cn } from "@composable-os/ui/lib/utils";
import { Outlet, useRouteContext } from "@tanstack/react-router";
import { SmartphoneIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useFocusOnNavigate } from "#/lib/focus-on-navigate";
import { useHotkey } from "#/lib/hotkeys";
import { useMyPlaces, useSide } from "#/lib/places";
import { EmptyState } from "../empty-state.tsx";
import { FrameRow } from "../frame/frame-row.tsx";
import { SideAddMenu } from "../frame/side-add.tsx";
import { SideFrame, searchWords } from "../frame/side-frame.tsx";
import { SideSearch } from "../frame/side-search.tsx";
import { PlaceTabs, usePlaceTabsShown } from "../places/place-tabs.tsx";
import { RouteLink } from "../places/route-link.tsx";
import { UserMenu } from "../user-menu.tsx";

export function FixedRoleLayout() {
  // Marks the signed-in shell interactive, as the full shell does (the e2e specs wait for it).
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);
  return (
    <FrameRow data-shell="fixed-role">
      <FixedRoleFrame />
    </FrameRow>
  );
}

/**
 * The frame for the account. Its search finds the pages of its own
 * menu and asks the host for no record, which the role is refused; Add has only what opens a page.
 */
function FixedRoleFrame() {
  const side = useSide();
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
        {/* Its home is Today (the index route), which shows FixedRoleHome when nothing is on it. */}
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
