// A shipped pack's staff screen in the admin (stage 47, ADR 0660): `/s/<pack>/<screen>`. Rendered
// only when the host lists it for the signed-in person (`screens.mine`); any other is "not found",
// whatever the URL says. Client-only (`ssr: false`): a screen's data is read in the browser as the
// person, never rendered or dehydrated on the server. The route carries ids only: `?record=<id>`
// opens a record screen on that record (ADR 0708), as its tab on the record page does, for an
// account that cannot open the record page (a pack role following a notice's link); a screen
// that is not a record screen is given it as `recordId`, the one of its own records it has open
// (the program builder's open program, so the browser's back and the place's tab work); the
// block, and the host behind it, decide what that record shows.
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { PageLayout } from "#/components/layout/page-layout";
import {
  drawsOwnHeader,
  isBuiltScreen,
  myScreensQuery,
  NotFoundPage,
  prepareScreen,
  readMyScreens,
  ScreenView,
  screenReady,
  screenWidth,
} from "#/components/screens/screens";

/** A record id as the host makes them: letters, digits, `_` and `-`. */
const RECORD_ID = /^[A-Za-z0-9_-]{1,64}$/;

export const Route = createFileRoute("/_app/s/$pack/$screen")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { record?: string } =>
    typeof search.record === "string" && RECORD_ID.test(search.record)
      ? { record: search.record }
      : {},
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  loaderDeps: ({ search }) => ({ record: search.record }),
  // The list of the person's screens (cached, ADR 1250), the screen's code and what it reads
  // (ADR 2900), on hover and focus and as it opens: the screen opens finished, or as its skeleton
  // while this waits. What it read is forgotten when it closes (ADR 0660).
  loader: {
    // Opened again, the page waits for its data as it did the first time, as its skeleton.
    staleReloadMode: "blocking",
    handler: async ({ context, params, deps, cause }) => {
      const mine = await readMyScreens(context.queryClient, context.user.id);
      const screen = mine.screens.find((s) => s.pack === params.pack && s.key === params.screen);
      if (!screen || !isBuiltScreen(params.pack, params.screen)) return;
      await prepareScreen(context.queryClient, screen, {
        reader: context,
        words: mine.words,
        ...(deps.record ? { recordId: deps.record } : {}),
        ahead: cause === "preload",
      });
    },
  },
  component: ScreenPage,
});

function ScreenPage() {
  const { pack, screen } = Route.useParams();
  const { record } = Route.useSearch();
  const { user } = Route.useRouteContext();
  const mine = useSuspenseQuery(myScreensQuery(user.id));
  const found = mine.data.screens.find((s) => s.pack === pack && s.key === screen);
  // Listed by the host and held by this build (an org extension's screens are not built in).
  // Opened before what it reads is here (a click while its hover still fetched the code), the page
  // shows the title over the skeleton, as the pending page does, until the screen is drawn.
  const queryClient = useQueryClient();
  const firstHeader = useCallback((): "own" | "page" | "waiting" => {
    if (!drawsOwnHeader(pack, screen)) return "page";
    return found && screenReady(queryClient, found, record) ? "own" : "waiting";
  }, [pack, screen, record, found, queryClient]);
  const [header, setHeader] = useState(firstHeader);
  const held = useRef<HTMLDivElement>(null);
  // One title per page: a screen drawn from its design brings its own header (its title and its
  // actions, such as the exercise bank's Add exercise), and the page then draws none. The build
  // says which screens draw one (the first guess, so the page opens right); what the screen shows
  // decides, since a screen can show a part with no design yet (an open program in the builder).
  useLayoutEffect(() => {
    setHeader(firstHeader());
    const box = held.current;
    if (!box) return;
    const look = () => {
      // Still its skeleton: keep the guess, or go back to the page's title if the screen before it
      // had a header of its own. A screen that opens with nothing to show, or could not
      // be loaded, draws no header, so the page has its title.
      const drawn = box.querySelector("[data-screen]");
      const own = Boolean(drawn?.querySelector('[data-slot="page-header"]'));
      // A page's skeleton, the page's own or the block's: one inside a page (`inPage`) is a part.
      if (!own && box.querySelector('[data-slot="page-skeleton"]:not([data-in-page])')) {
        setHeader((was) => (was === "own" ? "waiting" : was));
        return;
      }
      setHeader(own ? "own" : "page");
    };
    look();
    // Before the browser paints: never two titles, nor none.
    const watch = new MutationObserver(() => flushSync(look));
    watch.observe(box, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, [firstHeader]);
  if (!found || !isBuiltScreen(pack, screen)) return <NotFoundPage />;
  return (
    // The screen's width is its own (its pack's manifest says it), not the route's: one route
    // draws every pack's screens.
    <PageLayout
      title={found.label}
      width={screenWidth(pack, screen)}
      header={header !== "own"}
      // The screen's own actions, on their way.
      actions={header === "waiting" ? <Skeleton className="h-9 w-24" /> : null}
    >
      <div ref={held} className="contents">
        {/* Keyed by the screen and its record: moving between them closes one and opens the other. */}
        <ScreenView
          key={`${pack}/${screen}/${record ?? ""}`}
          screen={found}
          page
          {...(record ? { recordId: record } : {})}
        />
      </div>
    </PageLayout>
  );
}
