// Who may do what with credit and gift cards, from the permissions the host reports for the
// signed-in account, never guessed from the role. The host still checks every call.
import { useRouteContext } from "@tanstack/react-router";

export function useCreditAccess(): { gives: boolean; takesPayment: boolean; reports: boolean } {
  const { navPermissions } = useRouteContext({ from: "/_app" });
  return {
    gives: navPermissions.includes("orders:discount"),
    takesPayment: navPermissions.includes("orders:payments"),
    reports: navPermissions.includes("finance:read"),
  };
}
