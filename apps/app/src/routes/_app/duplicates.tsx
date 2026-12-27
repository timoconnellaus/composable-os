// Duplicates (stage 16, ADR 0247): likely duplicates found by the scan, by plain rules with a
// stated reason and no score. Review them side by side, merge one at a time through the merge
// dialog or several at once (duplicate.mergeMany), or say they are not duplicates.
import { createFileRoute } from "@tanstack/react-router";
import {
  type DuplicateObject,
  DuplicatesSwitch,
  Review,
} from "#/components/duplicates/duplicate-review";
import { PageCount, PageLayout } from "#/components/layout/page-layout";
import { opensWith, read } from "#/lib/page-reads";
import { preloadOp, useOp } from "#/lib/query";

export const Route = createFileRoute("/_app/duplicates")({
  staticData: { pageWidth: "narrow", skeleton: "list" },
  validateSearch: (search: Record<string, unknown>): { tab?: "organisations" } =>
    search.tab === "organisations" ? { tab: "organisations" } : {},
  loaderDeps: ({ search }) => ({ tab: search.tab }),
  loader: (page) =>
    opensWith(page, [
      read("duplicate.count", {}),
      read("duplicate.list", {
        object: page.deps.tab === "organisations" ? "organisation" : "person",
        limit: 100,
      }),
    ]),
  component: DuplicatesPage,
});

function DuplicatesPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const object: DuplicateObject = search.tab === "organisations" ? "organisation" : "person";
  const count = useOp("duplicate.count", {});
  return (
    <PageLayout
      title="Duplicates"
      count={
        <PageCount value={count.data?.[object]} isPending={count.isPending} noun="open pairs" />
      }
      description="Records that look like the same person or organisation, and why. Nothing merges until you say so."
      tabs={
        <DuplicatesSwitch
          object={object}
          onObject={(next) =>
            navigate({ search: next === "organisation" ? { tab: "organisations" } : {} })
          }
        />
      }
    >
      <Review key={object} object={object} />
    </PageLayout>
  );
}
