// The first view of a page of the one side menu that several lists make up (`/page/<page>`, ADR
// 2700): what the person's menu says is there, and only with the menu on.
import { createFileRoute } from "@tanstack/react-router";
import { BoxIcon } from "lucide-react";
import { EmptyState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { PagePending } from "#/components/page-pending";
import { MixedList } from "#/components/places/mixed-list";
import { useSide } from "#/lib/places";
import { readCached } from "#/lib/query";
import { schemaObjectsQuery } from "#/lib/schema";

export const Route = createFileRoute("/_app/page/$page")({
  staticData: { pageWidth: "wide" },
  // Rendered in the browser only: its data is read there, never in the server render (ADR 1250).
  ssr: false,
  loader: ({ context }) => readCached(context.queryClient, schemaObjectsQuery()),
  component: MenuPage,
});

function MenuPage() {
  const { page: key } = Route.useParams();
  const side = useSide();
  if (side === "loading") return <PagePending />;
  const page = side?.areas.flatMap((a) => a.pages).find((p) => p.key === key);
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
