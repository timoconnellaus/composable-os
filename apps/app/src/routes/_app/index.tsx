// Today, the first screen for every account (stage 79 step 8, ADR 1000). Dashboards are at
// `/dashboards`; none is "Home" any more.
import { createFileRoute } from "@tanstack/react-router";
import { TodayPage } from "#/components/today/today-page";
import { todayReads } from "#/components/today/today-reads";
import { opensWith } from "#/lib/page-reads";

export const Route = createFileRoute("/_app/")({
  staticData: { pageWidth: "standard", skeleton: "cards" },
  loader: (page) => opensWith(page, todayReads(page.context)),
  component: Today,
});

function Today() {
  const { packRole, isAdmin } = Route.useRouteContext();
  return <TodayPage isAdmin={isAdmin} packRole={packRole?.name ?? null} />;
}
