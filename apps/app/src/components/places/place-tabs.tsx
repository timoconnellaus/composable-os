// A place's tabs (stage 79 step 6, ADR 1000): over the page of a place with more than one tab,
// one tab per list, screen or page the place holds for this person (`places.mine`). Each tab is a
// link to the route that exists today, so links and bookmarks keep working; the strip shows only
// on a tab's own page, not on a record opened from it. Navigation, not a screen kind: U1 (lists
// inside their place), U2 (each once), U3 (only what the person may open), U10 (44px on a phone).
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { useWhere } from "#/lib/places";
import { pointAt } from "#/lib/point";
import { RouteLink } from "./route-link.tsx";

export function PlaceTabs() {
  const here = useWhere();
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
            <TabsTrigger
              key={tab.key}
              value={tab.key}
              asChild
              className="flex-none px-0"
              {...pointAt({
                kind: "tab",
                place: here.place.key,
                tab: tab.key,
                label: `${tab.label} tab`,
              })}
            >
              <RouteLink route={tab.parts[0]?.route ?? "/"}>{tab.label}</RouteLink>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </nav>
  );
}
