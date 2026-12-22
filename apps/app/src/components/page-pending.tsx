// What a page shows while its route's loader still waits for its data (the router's
// `defaultPendingComponent`, router.tsx): the page's frame with its title and body as skeletons,
// in the shell, which stays. Shown only when the wait is longer than `defaultPendingMs`: a page
// whose data the hover already fetched opens with it at once (ADR 1250). Its width is the page's
// own (its route's `pageWidth`; a pack's screen's from its manifest), so the title stands where
// the loaded page's will.
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { useMatch, useMatches } from "@tanstack/react-router";
import { PageLayout, useRoutePageWidth } from "./layout/page-layout.tsx";
import { screenWidth } from "./screens/screens.tsx";

export function PagePending() {
  // Pages of their own (the desk, the TV, sign-in) draw their own waiting: this is the shell's.
  const inShell = useMatch({ from: "/_app", shouldThrow: false });
  const routeWidth = useRoutePageWidth();
  // A pack's screen: the page is one route for every screen, and the screen says its width.
  const screen = useMatches({
    select: (matches) => {
      const params = matches.at(-1)?.params as { pack?: string; screen?: string } | undefined;
      return params?.pack && params.screen ? `${params.pack}/${params.screen}` : null;
    },
  });
  if (!inShell) return null;
  const [pack, key] = screen?.split("/") ?? [];
  const width = routeWidth ?? (pack && key ? screenWidth(pack, key) : "standard");
  return (
    <PageLayout width={width} title={<Skeleton className="h-7 w-40" />}>
      <div aria-busy="true" data-testid="page-pending" className="grid gap-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    </PageLayout>
  );
}
