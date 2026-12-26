// The page's own names for pointing (stage 87 step 6, Part I): the place and tab it is in (the
// person's menu, `places.mine`), the saved view its address names, and its path. Marked on the
// page's frame, so whatever is pointed at inside it carries where it is.
import { useRouterState } from "@tanstack/react-router";
import { pageLabel } from "#/components/assistant/dock-state";
import { usePlaceWhere } from "#/lib/places";
import { pointAt } from "#/lib/point";

export function usePagePoint(): { "data-point": string } {
  const here = usePlaceWhere();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const search = useRouterState({ select: (s) => s.location.search }) as { view?: unknown };
  const view = typeof search.view === "string" ? search.view : undefined;
  return pointAt({
    kind: "page",
    label: here
      ? here.place.tabs.length > 1
        ? `${here.place.label} · ${here.tab.label}`
        : here.place.label
      : pageLabel(pathname),
    ...(here ? { place: here.place.key, tab: here.tab.key } : {}),
    ...(view ? { view } : {}),
    path: pathname,
  });
}
