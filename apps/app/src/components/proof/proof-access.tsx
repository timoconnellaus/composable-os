// Whether this business has anything that says who can have it (stage 170, ADR 2300), and whether
// this account checks the cards people show for it (`proof:check`): from the host's own menu and
// the session's navPermissions, never the role.
import { useRouteContext } from "@tanstack/react-router";
import { useMyPlaces } from "#/lib/places";

export function useProofAccess(): { sellsByWho: boolean; checks: boolean } {
  const { navPermissions } = useRouteContext({ from: "/_app" });
  const places = useMyPlaces();
  return {
    // Settings holds "Proof for prices" only where something can ask for it.
    sellsByWho: (places.data?.settings ?? []).some((group) =>
      group.entries.some((entry) => entry.ref === "proof"),
    ),
    checks: navPermissions.includes("proof:check"),
  };
}
