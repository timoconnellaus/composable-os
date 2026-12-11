// What a page shows while its route's loader still waits for its data (the router's
// `defaultPendingComponent`, router.tsx): the page's frame with its title and body as skeletons,
// in the shell, which stays. Shown only when the wait is longer than `defaultPendingMs`: a page
// whose data the hover already fetched opens with it at once (ADR 1250).
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { useMatch } from "@tanstack/react-router";
import { PageLayout } from "./layout/page-layout.tsx";

export function PagePending() {
  // Pages of their own (the desk, the TV, sign-in) draw their own waiting: this is the shell's.
  const inShell = useMatch({ from: "/_app", shouldThrow: false });
  if (!inShell) return null;
  return (
    <PageLayout title={<Skeleton className="h-7 w-40" />}>
      <div aria-busy="true" data-testid="page-pending" className="grid gap-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    </PageLayout>
  );
}
