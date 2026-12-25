// A shipped pack's staff screen in the admin (stage 47, ADR 0660): `/s/<pack>/<screen>`. Rendered
// only when the host lists it for the signed-in person (`screens.mine`); any other is "not found",
// whatever the URL says. Client-only (`ssr: false`): a screen's data is read in the browser as the
// person, never rendered or dehydrated on the server. The route carries ids only: `?record=<id>`
// opens a record screen on that record (ADR 0708), as its tab on the record page does, for an
// account that cannot open the record page (a pack role following a notice's link); a screen
// that is not a record screen is given it as `recordId`, the one of its own records it has open
// (the program builder's open program, so the browser's back and the place's tab work); the
// block, and the host behind it, decide what that record shows.
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState } from "react";
import { PageLayout } from "#/components/layout/page-layout";
import {
  drawsOwnHeader,
  isBuiltScreen,
  type MyScreen,
  myScreensQuery,
  NotFoundPage,
  preloadScreen,
  readMyScreens,
  ScreenView,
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
  // The list of the person's screens (cached, ADR 1250) and the screen's code, both on hover: the
  // screen opens drawn, its own data asked for as it mounts (a pack's block reads through its
  // hooks, and what it read is forgotten when it closes, ADR 0660).
  loader: async ({ context, params }) => {
    const mine = await readMyScreens(context.queryClient, context.user.id);
    if (!mine.screens.some((s) => s.pack === params.pack && s.key === params.screen)) return;
    if (isBuiltScreen(params.pack, params.screen)) await preloadScreen(params.pack, params.screen);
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
  const [ownHeader, setOwnHeader] = useState(() => drawsOwnHeader(pack, screen));
  const held = useRef<HTMLDivElement>(null);
  // One title per page: a screen drawn from its design brings its own header (its title and its
  // actions, such as the exercise bank's Add exercise), and the page then draws none. The build
  // says which screens draw one (the first guess, so the page opens right); what the screen shows
  // decides, since a screen can show a part with no design yet (an open program in the builder).
  useLayoutEffect(() => {
    setOwnHeader(drawsOwnHeader(pack, screen));
    const box = held.current;
    if (!box) return;
    const look = () => {
      // Still loading (no screen drawn yet): keep the guess.
      const drawn = box.querySelector("[data-screen]");
      if (!drawn?.childElementCount) return;
      setOwnHeader(Boolean(drawn.querySelector('[data-slot="page-header"]')));
    };
    look();
    const watch = new MutationObserver(look);
    watch.observe(box, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, [pack, screen]);
  if (!found || !isBuiltScreen(pack, screen)) return <NotFoundPage />;
  return (
    // The screen's width is its own (its pack's manifest says it), not the route's: one route
    // draws every pack's screens.
    <PageLayout title={found.label} width={screenWidth(pack, screen)} header={!ownHeader}>
      {record && <SameRecord mine={mine.data.screens} open={found} record={record} />}
      <div ref={held} className="contents">
        {/* Keyed by the screen and its record: moving between them closes one and opens the other. */}
        <ScreenView
          key={`${pack}/${screen}/${record ?? ""}`}
          screen={found}
          {...(record ? { recordId: record } : {})}
        />
      </div>
    </PageLayout>
  );
}

/**
 * The screens on this kind of record, each a link to it on this one (ADR 2071): a class's list and
 * its levels. Nothing with one, so a pack alone on its record reads as it did.
 */
function SameRecord({
  mine,
  open,
  record,
}: {
  mine: readonly MyScreen[];
  open: MyScreen;
  record: string;
}) {
  if (!open.record) return null;
  const { object } = open.record;
  const screens = mine.filter(
    (s) => s.record?.object === object && s.record.at !== "header" && isBuiltScreen(s.pack, s.key),
  );
  if (screens.length < 2) return null;
  return (
    <nav aria-label="Views" className="mb-4">
      <ul className="flex flex-wrap gap-1 border-b">
        {screens.map((s) => {
          const here = s === open;
          return (
            <li key={`${s.pack}/${s.key}`}>
              <Link
                to="/s/$pack/$screen"
                params={{ pack: s.pack, screen: s.key }}
                search={{ record }}
                replace
                aria-current={here ? "page" : undefined}
                className="-mb-px flex min-h-11 items-center border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-[current=page]:border-primary aria-[current=page]:text-foreground"
              >
                {s.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
