// Who may do what in the inbox's screens, from the permissions the host reports for the signed-in
// account (the session's navPermissions), never guessed from the role: a pack-role account holds
// none of them, and an account without `inbox:read` gets a plain "no access" page instead of the
// error a refused call would show. The host still checks every call.
import { useRouteContext } from "@tanstack/react-router";
import { LockIcon } from "lucide-react";
import { EmptyState } from "#/components/empty-state";

export function useInboxAccess(): { reads: boolean; works: boolean } {
  const { navPermissions } = useRouteContext({ from: "/_app" });
  return {
    reads: navPermissions.includes("inbox:read"),
    works: navPermissions.includes("inbox:work"),
  };
}

/** Who reads people's texts and who sends them (admins and members, ADR 1320 decision 9). */
export function useTextsAccess(): { reads: boolean; sends: boolean } {
  const { navPermissions } = useRouteContext({ from: "/_app" });
  return {
    reads: navPermissions.includes("texts:read"),
    sends: navPermissions.includes("texts:send"),
  };
}

export function NoInboxAccess({
  what = "the inbox",
  description = "An admin decides who reads and works the shared inbox.",
}: {
  what?: string;
  description?: string;
}) {
  return (
    <EmptyState
      icon={LockIcon}
      title={`You do not have access to ${what}`}
      description={description}
    />
  );
}
