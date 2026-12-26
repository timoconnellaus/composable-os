// Whether this account reads health answers and doctors' letters (`agreements:health`, ADR 0643):
// the session's navPermissions, never the role. The host refuses anyone else, and keeps the try.
import { useRouteContext } from "@tanstack/react-router";

export function useReadsHealth(): boolean {
  return useRouteContext({ from: "/_app" }).navPermissions.includes("agreements:health");
}

/** Someone's first name, as staff say it on a screen about them. */
export const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] || name;
