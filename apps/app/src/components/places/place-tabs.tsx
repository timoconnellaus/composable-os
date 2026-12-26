// A place's tabs (stage 79 step 6, ADR 1000): over the page of a place with more than one tab,
// one tab per list, screen or page the place holds for this person (`places.mine`). Each tab is a
// link to the route that exists today, so links and bookmarks keep working; the strip shows only
// on a tab's own page, not on a record opened from it, where it holds that record's own screens
// when there are two or more (ADR 2071). Navigation, not a screen kind: U1 (lists
// inside their place), U2 (each once), U3 (only what the person may open), U10 (44px on a phone).
import { PlaceTabs as PlaceTabsPart } from "@composable-os/ui/components/app-shell";
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { Link } from "@tanstack/react-router";
import { type RecordScreens, screenPath, useRecordScreens } from "#/lib/my-screens";
import { type Place, useWhere } from "#/lib/places";
import { pointAt } from "#/lib/point";
import type { MySidePage } from "#/lib/side";
import { RouteLink } from "./route-link.tsx";

/** One page of the side menu with views: buttons under its name in place of a strip (ADR 2700). */
const hasViews = (place: Place) => (place as Partial<MySidePage>).views === true;

/**
 * Whether the page has a tab strip: a tab's own page, in a place of more than one tab, or a
 * record's screen with another beside it (a class's list and its levels, ADR 2071).
 */
export function usePlaceTabsShown(): boolean {
  const here = useWhere();
  const beside = useRecordScreens();
  return (
    beside !== null || Boolean(here?.exact && here.place.tabs.length >= 2 && !hasViews(here.place))
  );
}

/** The screens on the record that is open, each a link to it on this one. */
function RecordTabs({ beside: { record, open, screens } }: { beside: RecordScreens }) {
  return (
    <PlaceTabsPart
      aria-label="Views"
      className="shrink-0 overflow-x-auto"
      tabs={
        <Tabs value={screenPath(open)} className="h-full">
          <TabsList variant="line" className="h-full justify-start gap-4 p-0">
            {screens.map((s) => (
              <TabsTrigger
                key={screenPath(s)}
                value={screenPath(s)}
                asChild
                className="flex-none px-0"
              >
                <Link
                  to="/s/$pack/$screen"
                  params={{ pack: s.pack, screen: s.key }}
                  search={{ record }}
                  replace
                >
                  {s.label}
                </Link>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      }
    />
  );
}

export function PlaceTabs() {
  const here = useWhere();
  const beside = useRecordScreens();
  if (beside) return <RecordTabs beside={beside} />;
  if (!here?.exact || here.place.tabs.length < 2 || hasViews(here.place)) return null;
  return (
    // The strip is packages/ui's PlaceTabs; a place with more tabs than a phone is wide scrolls
    // sideways.
    <PlaceTabsPart
      aria-label={here.place.label}
      className="shrink-0 overflow-x-auto"
      data-testid="place-tabs"
      tabs={
        <Tabs value={here.tab.key} className="h-full">
          <TabsList variant="line" className="h-full justify-start gap-4 p-0">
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
      }
    />
  );
}
