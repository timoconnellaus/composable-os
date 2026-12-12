// The counts beside the menu's entries (stage 79 step 6, ADR 1000): what waits for the person's OK
// on the place holding Approvals, and the possible duplicates on the place holding Duplicates. The
// menu itself is the frame's (frame/slice-frame.tsx, stage 86): the caller's places as
// `places.mine` gives them, grouped into slices. A list is never a menu entry (U1), nothing
// appears twice (U2), each role sees its own (U3), and the machinery (Assistant, Automations,
// Trash, System status, Installed features) is in no entry (U14).
import type { Place } from "#/lib/places";
import { usePendingCount } from "./approvals/hooks.ts";
import { useDuplicateCount } from "./duplicates/hooks.ts";
import type { Badge } from "./frame/slice-frame.tsx";

const holds = (place: Place, ref: string) =>
  place.tabs.some((t) => t.parts.some((p) => p.ref === ref));

/**
 * A place's count: what waits for the person's OK on the place holding Approvals, else the
 * possible duplicates on the place holding Duplicates.
 */
export function badgeOf(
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

/** The full shell's counts: Approvals' and Duplicates', each read once and shared. */
export function usePlaceBadges(): {
  badgeOf: (place: Place) => Badge | undefined;
  pending: number;
} {
  const pending = usePendingCount();
  const duplicates = useDuplicateCount();
  return { badgeOf: (place) => badgeOf(place, pending, duplicates), pending: pending ?? 0 };
}
