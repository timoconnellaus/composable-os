import type { PageWidth } from "@composable-os/ui/components/page-layout";
import type { SkeletonShape } from "@composable-os/ui/components/page-skeleton";
import { dehydrate, hydrate } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { PagePending } from "./components/page-pending.tsx";
import { PRELOAD_DELAY_MS } from "./lib/preload-href.ts";
import { createQueryClient } from "./lib/query.ts";
import { drawWithRouter } from "./lib/screen-reads.ts";
import { routeTree } from "./routeTree.gen.ts";

/**
 * View transitions between pages, where the browser supports them and the user has not asked for
 * reduced motion. Only path changes animate: a filter or tab change (a search-param replace)
 * swaps in place. Browsers without view-transition types would animate every navigation, so
 * they get none.
 */
function viewTransition() {
  if (typeof window === "undefined" || typeof document.startViewTransition !== "function") {
    return false;
  }
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  if (!window.CSS?.supports?.("selector(:active-view-transition-type(page))")) return false;
  return {
    types: ({ pathChanged }: { pathChanged: boolean }) => (pathChanged ? ["page"] : false),
  } as const;
}

export function getRouter() {
  // One QueryClient per page load (and per server render). Route loaders fill it, on hover
  // (intent preloading) and on navigation; components read it with the same query options
  // (lib/query.ts: opQueryOptions), so a page opened after a hover renders with its data (ADR 1250).
  const queryClient = createQueryClient();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    // Scroll regions are the app's own (PageLayout, DataTable), restored per history entry by
    // useScrollMemory; the window never scrolls.
    scrollRestoration: false,
    // Hovering or focusing a link runs the next page's loaders, which warm the query cache, and
    // loads its code.
    defaultPreload: "intent",
    // Long enough that passing over the menu fetches nothing (lib/preload-href.ts).
    defaultPreloadDelay: PRELOAD_DELAY_MS,
    // The router keeps no loader data of its own: loaders only warm the query cache, so a preload
    // or navigation always runs them, and TanStack Query's staleTime decides whether any of them
    // asks the host (a fresh entry costs nothing). The pattern TanStack documents with Query.
    defaultPreloadStaleTime: 0,
    // A page fetched on a hover runs its loader as it opens, before it is drawn, not behind it.
    defaultStaleReloadMode: "blocking",
    // A page whose loader still waits shows its skeleton after this long (most open at once, from
    // the cache), and keeps it at least defaultPendingMinMs so it does not flash.
    defaultPendingComponent: PagePending,
    defaultPendingMs: 150,
    defaultPendingMinMs: 200,
    defaultViewTransition: viewTransition(),
    // What the server render read (the session the route guard asked for) goes to the page's own
    // QueryClient, so the first navigation after load does not ask for it again. Loaders read no
    // data on the server, so this is the guard's answers only.
    // Plain JSON: what operations and getSession answer.
    dehydrate: () => ({ queries: JSON.stringify(dehydrate(queryClient)) }),
    hydrate: (state: { queries: string }) => hydrate(queryClient, JSON.parse(state.queries)),
  });
  drawWithRouter(queryClient, router);
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
  interface StaticDataRouteOption {
    /**
     * The page's width, by its kind (docs/screen-standards.md, "Page widths"; ADR 1316): every
     * page in the shell (a route under `_app`) says which, once, here. Its frame (PageLayout), its
     * record layout and its loading page all read it.
     */
    pageWidth?: PageWidth;
    /** The shape the page shows while its loader waits (ADR 2900): `PageSkeleton`'s, by its kind. */
    skeleton?: SkeletonShape;
  }
}
