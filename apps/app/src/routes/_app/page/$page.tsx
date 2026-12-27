// The first view of a page of the one side menu that several lists make up (`/page/<page>`, ADR
// 2700): what the person's menu says is there, and only with the menu on.
import type { MyPlaces } from "@composable-os/core";
import { createFileRoute } from "@tanstack/react-router";
import { BoxIcon } from "lucide-react";
import { EmptyState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { PagePending } from "#/components/page-pending";
import { MixedList } from "#/components/places/mixed-list";
import { mixedQuery, sourcesOf } from "#/components/places/mixed-read";
import { countQueryOptions } from "#/lib/count";
import { opensWith, readList, readQuery } from "#/lib/page-reads";
import { readMyPlaces, useSide } from "#/lib/places";
import { readCached } from "#/lib/query";
import { schemaObjectsQuery } from "#/lib/schema";

export const Route = createFileRoute("/_app/page/$page")({
  staticData: { pageWidth: "wide", skeleton: "table" },
  // Rendered in the browser only: its data is read there, never in the server render (ADR 1250).
  ssr: false,
  // The kinds of record first: the page is drawn from them, and its lines are read by them.
  loader: async (page) => {
    const { queryClient, user, navPermissions } = page.context;
    const { objects } = await readCached(queryClient, schemaObjectsQuery());
    return opensWith(page, [
      async (client) => {
        const { side } = await readMyPlaces(client, user.id);
        const shown = pageOf(side, page.params.page);
        if (!shown?.columns) return;
        const sources = sourcesOf(shown, objects, navPermissions.includes("texts:read"));
        await Promise.all([
          readList(mixedQuery(shown, sources))(client),
          ...sources.map(
            (s) =>
              s.from === "records" &&
              readQuery(countQueryOptions(s.info.name, s.filter ?? undefined))(client),
          ),
        ]);
      },
    ]);
  },
  component: MenuPage,
});

const pageOf = (side: MyPlaces["side"] | null | undefined, key: string) =>
  side?.areas.flatMap((a) => a.pages).find((p) => p.key === key);

function MenuPage() {
  const { page: key } = Route.useParams();
  const side = useSide();
  if (side === "loading") return <PagePending />;
  const page = pageOf(side, key);
  if (page?.columns) return <MixedList key={key} page={page} columns={page.columns} />;
  return (
    <PageLayout title="Not found">
      <EmptyState
        icon={BoxIcon}
        title="This page isn’t here"
        description="Choose another page from the menu."
      />
    </PageLayout>
  );
}
