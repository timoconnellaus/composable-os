// One dashboard: /dashboards/<id>, with its filter values in the URL.
import { PageSkeleton } from "@composable-os/ui/components/page-skeleton";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { DashboardPage, validateFiltersSearch } from "#/components/dashboards/dashboard-page";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { opensWith, read } from "#/lib/page-reads";
import { useOp } from "#/lib/query";

export const Route = createFileRoute("/_app/dashboards/$id")({
  staticData: { pageWidth: "standard", skeleton: "cards" },
  validateSearch: validateFiltersSearch,
  loader: (page) => opensWith(page, [read("dashboard.get", { id: page.params.id })]),
  component: DashboardRoute,
});

function DashboardRoute() {
  const { id } = Route.useParams();
  const { filters = {} } = Route.useSearch();
  const { isAdmin } = Route.useRouteContext();
  const navigate = useNavigate({ from: "/dashboards/$id" });
  const dashboard = useOp("dashboard.get", { id });
  if (dashboard.isPending) {
    return (
      <PageLayout title="Dashboard" back={{ to: "/dashboards", label: "Dashboards" }}>
        <PageSkeleton shape="cards" label="Dashboard" />
      </PageLayout>
    );
  }
  if (dashboard.isError) {
    return (
      <PageLayout title="Dashboard" back={{ to: "/dashboards", label: "Dashboards" }}>
        <ErrorState title="Could not open this dashboard" error={dashboard.error} />
      </PageLayout>
    );
  }
  return (
    <DashboardPage
      key={id}
      dashboard={dashboard.data}
      values={filters}
      onValuesChange={(next) => navigate({ search: { filters: next }, replace: true })}
      isAdmin={isAdmin}
    />
  );
}
