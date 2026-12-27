// What a page shows while its route's loader still waits for its data (the router's
// `defaultPendingComponent`, router.tsx): the page's frame, its title when it is known, and its
// body in the page's own shape (ADR 2900), in the shell, which stays. Shown only when the wait is
// longer than `defaultPendingMs`: a page whose data the hover already fetched opens with it at once
// (ADR 1250). Its width and shape are the page's own (its route's static data; a pack's screen's
// from its manifest), so everything stands where the loaded page's will.
import { PageSkeleton } from "@composable-os/ui/components/page-skeleton";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { useHydrated, useMatch, useMatches } from "@tanstack/react-router";
import { myScreensQuery } from "#/lib/my-screens";
import { PageLayout, useRoutePageWidth } from "./layout/page-layout.tsx";
import { drawsOwnHeader, screenSkeleton, screenWidth } from "./screens/screens.tsx";

export function PagePending() {
  // Pages of their own (the desk, the TV, sign-in) draw their own waiting: this is the shell's.
  const inShell = useMatch({ from: "/_app", shouldThrow: false });
  return inShell ? <ShellPending /> : null;
}

function ShellPending() {
  const routeWidth = useRoutePageWidth();
  const shape = useMatches({ select: (matches) => matches.at(-1)?.staticData.skeleton });
  // A pack's screen: the page is one route for every screen, and the screen says its own.
  const screen = useMatches({
    select: (matches) => {
      const params = matches.at(-1)?.params as { pack?: string; screen?: string } | undefined;
      return params?.pack && params.screen ? `${params.pack}/${params.screen}` : null;
    },
  });
  // Who is signed in is not known yet when the server draws this for a page it will refuse.
  const user = useMatch({ from: "/_app", select: (match) => match.context.user?.id });
  const mine = useQuery({ ...myScreensQuery(user ?? ""), enabled: Boolean(user) });
  const [pack, key] = screen?.split("/") ?? [];
  // The server draws no name (it reads no data), and React needs the browser's first draw the same.
  const hydrated = useHydrated();
  const label = hydrated
    ? mine.data?.screens.find((s) => s.pack === pack && s.key === key)?.label
    : undefined;
  return (
    <PageLayout
      width={routeWidth ?? (pack && key ? screenWidth(pack, key) : "standard")}
      title={label ?? <Skeleton className="h-7 w-40" />}
      // A screen's own header holds its actions, which are taller than its title.
      actions={pack && key && drawsOwnHeader(pack, key) ? <Skeleton className="h-9 w-24" /> : null}
    >
      <PageSkeleton
        shape={shape ?? (pack && key ? screenSkeleton(pack, key) : "cards")}
        {...(label ? { label } : {})}
        data-testid="page-pending"
      />
    </PageLayout>
  );
}
