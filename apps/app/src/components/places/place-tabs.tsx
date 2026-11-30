// A place's tabs (stage 79 step 6, ADR 1000): over the page of a place with more than one tab,
// one tab per list, screen or page the place holds for this person (`places.mine`). Each tab is a
// link to the route that exists today, so links and bookmarks keep working; the strip shows only
// on a tab's own page, not on a record opened from it. Navigation, not a screen kind: U1 (lists
// inside their place), U2 (each once), U3 (only what the person may open), U10 (44px on a phone).
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { useRouterState } from "@tanstack/react-router";
import { useMyPlaces, whereIs } from "#/lib/places";
import { RouteLink } from "./route-link.tsx";

export function PlaceTabs() {
  const mine = useMyPlaces();
  const { pathname, search } = useRouterState({ select: (s) => s.location });
  const view =
    typeof (search as { view?: unknown }).view === "string"
      ? (search as { view: string }).view
      : null;
  const here = whereIs(mine.data?.places ?? [], pathname, view);
  if (!here || !here.exact || here.place.tabs.length < 2) return null;
  return (
    <nav
      aria-label={here.place.label}
      className="shrink-0 border-b px-4 md:px-6"
      data-testid="place-tabs"
    >
      <Tabs value={here.tab.key}>
        <TabsList variant="line" className="h-11 w-full justify-start gap-4 overflow-x-auto p-0">
          {here.place.tabs.map((tab) => (
            <TabsTrigger key={tab.key} value={tab.key} asChild className="flex-none px-0">
              <RouteLink route={tab.parts[0]?.route ?? "/"}>{tab.label}</RouteLink>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </nav>
  );
}
