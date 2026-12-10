// Main navigation (stage 79 step 6, ADR 1000): the caller's places, in the business's order and
// words, one entry each, as the host decides them (`places.mine`). A place opens its first tab;
// its other tabs are the strip over the page (place-tabs.tsx). A list is never a menu entry
// (U1), nothing appears twice (U2), each role sees its own (U3), and the machinery (Assistant,
// Automations, Trash, System status, Installed features) is in no entry (U14): each is still
// reached by its URL and by search, and step 11 puts them in Settings → Platform.
//
// On phone widths the shadcn Sidebar renders as a drawer (Sheet); following a link closes it, and
// each entry is a 44px target (U10).

import { AppSidebar as AppSidebarPart } from "@composable-os/ui/components/app-shell";
import {
  Sidebar,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@composable-os/ui/components/sidebar";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { useRouterState } from "@tanstack/react-router";
import { type Place, placeIcon, useMyPlaces, whereIs } from "#/lib/places";
import { pointAt } from "#/lib/point";
import { usePendingCount } from "./approvals/hooks.ts";
import { useDuplicateCount } from "./duplicates/hooks.ts";
import { RouteLink } from "./places/route-link.tsx";
import { useProductName } from "./product-name.ts";

/** A place's entry: its first tab's route, active while the page is any of its tabs. */
interface Badge {
  count: number;
  label: string;
  testId: string;
}

function PlaceLink({ place, active, badge }: { place: Place; active: boolean; badge?: Badge }) {
  const { setOpenMobile } = useSidebar();
  const Icon = placeIcon(place.icon);
  const route = place.tabs[0]?.parts[0]?.route ?? "/";
  return (
    <SidebarMenuItem
      data-testid={`place-nav-${place.key}`}
      {...pointAt({ kind: "place", place: place.key, label: `${place.label} in the menu` })}
    >
      <SidebarMenuButton
        asChild
        tooltip={place.label}
        isActive={active}
        className="max-md:h-11 max-md:text-base"
      >
        <RouteLink
          route={route}
          aria-current={active ? "page" : undefined}
          onClick={() => setOpenMobile(false)}
        >
          <Icon />
          <span>{place.label}</span>
        </RouteLink>
      </SidebarMenuButton>
      {badge?.count ? (
        <SidebarMenuBadge
          className="rounded-full bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground peer-data-[active=true]/menu-button:text-primary-foreground"
          aria-label={`${badge.count} ${badge.label}`}
          data-testid={badge.testId}
        >
          {badge.count > 99 ? "99+" : badge.count}
        </SidebarMenuBadge>
      ) : null}
    </SidebarMenuItem>
  );
}

const holds = (place: Place, ref: string) =>
  place.tabs.some((t) => t.parts.some((p) => p.ref === ref));

/**
 * A place's count: what waits for the person's OK on the place holding Approvals, else the
 * possible duplicates on the place holding Duplicates.
 */
function badgeOf(
  place: Place,
  pending: number | undefined,
  duplicates: number | undefined,
): Badge | undefined {
  if (holds(place, "approvals")) {
    return { count: pending ?? 0, label: "waiting for review", testId: "approvals-count" };
  }
  if (holds(place, "duplicates")) {
    return {
      count: duplicates ?? 0,
      label: "possible duplicates to review",
      testId: "duplicates-count",
    };
  }
  return undefined;
}

/** The full shell's menu: the places, with the counts waiting on Approvals and Duplicates. */
export function AppSidebar() {
  const pendingCount = usePendingCount();
  const duplicateCount = useDuplicateCount();
  return <PlacesSidebar badgeOf={(place) => badgeOf(place, pendingCount, duplicateCount)} />;
}

/**
 * The places as a sidebar. A fixed-role account's small shell (ADR 0660, stage 79 step 12) shows
 * the same menu with no counts: it reads neither approvals nor duplicates.
 */
export function PlacesSidebar({
  badgeOf: badge = () => undefined,
}: {
  badgeOf?: (place: Place) => Badge | undefined;
}) {
  const productName = useProductName();
  const mine = useMyPlaces();
  const { pathname, search } = useRouterState({ select: (s) => s.location });
  const places = mine.data?.places ?? [];
  const view =
    typeof (search as { view?: unknown }).view === "string"
      ? (search as { view: string }).view
      : null;
  const here = whereIs(places, pathname, view);
  return (
    <Sidebar
      aria-label="Main navigation"
      className="h-dvh pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      {/* What the sidebar holds is packages/ui's AppSidebar (from the design library): the
          product's name over the menu. The Sidebar around it is the frame (the drawer on a phone,
          its edge), so the part fills it, draws no edge of its own and scrolls a long menu. */}
      <AppSidebarPart
        className="h-full w-full overflow-y-auto border-r-0 bg-transparent"
        productName={productName}
        menu={
          <SidebarMenu data-testid="places-nav">
            {mine.isPending
              ? Array.from({ length: 6 }, (_, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: placeholders have no identity.
                  <SidebarMenuItem key={i}>
                    <Skeleton className="h-8 w-full" />
                  </SidebarMenuItem>
                ))
              : places.map((place) => (
                  <PlaceLink
                    key={place.key}
                    place={place}
                    active={here?.place.key === place.key}
                    badge={badge(place)}
                  />
                ))}
          </SidebarMenu>
        }
      />
    </Sidebar>
  );
}
