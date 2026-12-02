// The frame's reads (stage 86 Parts C and D): the caller's slices from `places.mine`, where the
// page is among them, and `today.get`, read once for Today and the dots across the top (the host
// keeps it for 60 seconds; both use one cached query).
import type { CoreOutput } from "@composable-os/core";
import { useRouterState } from "@tanstack/react-router";
import { useMyPlaces } from "./places.ts";
import { useOp } from "./query.ts";
import { type SliceWhere, sliceAt } from "./slice-map.ts";

export type TodayAnswer = CoreOutput<"today.get">;

/** `today.get`, shared by Today and the top bar: read again every minute and on focus. */
export function useToday() {
  return useOp("today.get", {}, { refetchOnWindowFocus: true, refetchInterval: 60_000 });
}

/** How much waits in each slice (`today.get`'s `slices`), by key. */
export function useWaiting(): ReadonlyMap<string, number> {
  const today = useToday();
  return new Map((today.data?.slices ?? []).map((s) => [s.key, s.waiting]));
}

/** The current page's search: its saved view (`?view=`), if it names one. */
function viewOf(search: unknown): string | null {
  const view = (search as { view?: unknown } | null)?.view;
  return typeof view === "string" ? view : null;
}

/** Where the current page is among the caller's slices (`sliceAt`). */
export function useSliceWhere(): SliceWhere | null {
  const mine = useMyPlaces();
  const { pathname, search } = useRouterState({ select: (s) => s.location });
  if (!mine.data) return null;
  return sliceAt(mine.data, pathname, viewOf(search));
}
