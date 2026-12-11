// A shipped pack's staff screen in the admin (stage 47, ADR 0660): `/s/<pack>/<screen>`. Rendered
// only when the host lists it for the signed-in person (`screens.mine`); any other is "not found",
// whatever the URL says. Client-only (`ssr: false`): a screen's data is read in the browser as the
// person, never rendered or dehydrated on the server. The route carries ids only: `?record=<id>`
// opens a record screen on that record (ADR 0708), as its tab on the record page does, for an
// account that cannot open the record page (a pack role following a notice's link); the block,
// and the host behind it, decide what that record shows.
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { PageLayout } from "#/components/layout/page-layout";
import {
  isBuiltScreen,
  myScreensQuery,
  NotFoundPage,
  preloadScreen,
  readMyScreens,
  ScreenView,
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
  if (!found || !isBuiltScreen(pack, screen)) return <NotFoundPage />;
  return (
    <PageLayout title={found.label}>
      {/* Keyed by the screen and its record: moving between them closes one and opens the other. */}
      <ScreenView
        key={`${pack}/${screen}/${record ?? ""}`}
        screen={found}
        {...(found.record && record ? { recordId: record } : {})}
      />
    </PageLayout>
  );
}
