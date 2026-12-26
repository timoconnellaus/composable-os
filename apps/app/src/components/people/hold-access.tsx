// Whether this account may put someone on hold and see why (`people:hold`, stage 146), and pause
// their payments (`subscriptions:manage`) or ask for a refund (`orders:refund`): the session's navPermissions, never the role.
import { useRouteContext } from "@tanstack/react-router";
import { useOp } from "#/lib/query";

export function useHoldAccess(): {
  holds: boolean;
  pauses: boolean;
  refunds: boolean;
} {
  const { navPermissions } = useRouteContext({ from: "/_app" });
  return {
    holds: navPermissions.includes("people:hold"),
    pauses: navPermissions.includes("subscriptions:manage"),
    refunds: navPermissions.includes("orders:refund"),
  };
}

/** The business's zone: a hold ends as a day begins there. Undefined while it loads. */
export function useBusinessZone(): string | undefined {
  return useOp("settings.get", {}, { staleTime: 5 * 60_000 }).data?.timezone ?? undefined;
}
