// System status: the /api/health report.

import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { PageSkeleton } from "@composable-os/ui/components/page-skeleton";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { opensWith, readQuery } from "#/lib/page-reads";
import { EACH_OPENING_MS } from "#/lib/query";
import { getSystemHealth } from "../../server/system.ts";

const healthQuery = queryOptions({
  queryKey: ["system-health"],
  queryFn: () => getSystemHealth(),
  // What is failing now: asked again each time the page opens.
  staleTime: EACH_OPENING_MS,
});

export const Route = createFileRoute("/_app/status")({
  staticData: { pageWidth: "narrow", skeleton: "cards" },
  loader: (page) => opensWith(page, [readQuery(healthQuery)]),
  component: StatusPage,
});

function Ok({ ok, label }: { ok: boolean; label: string }) {
  return (
    <Badge variant={ok ? "default" : "destructive"} data-testid={`status-${label}`} data-ok={ok}>
      {ok ? "OK" : "Failing"}
    </Badge>
  );
}

function StatusPage() {
  const { data: health, error, isFetching, refetch } = useQuery(healthQuery);
  return (
    <PageLayout
      title="System status"
      actions={
        <Button variant="outline" size="sm" disabled={isFetching} onClick={() => void refetch()}>
          Refresh
        </Button>
      }
    >
      {health ? (
        <Report health={health} />
      ) : error ? (
        <ErrorState
          title="Could not read the system’s status"
          error={error}
          onRetry={() => void refetch()}
        />
      ) : (
        <PageSkeleton shape="cards" inPage label="System status" />
      )}
    </PageLayout>
  );
}

function Report({ health }: { health: Awaited<ReturnType<typeof getSystemHealth>> }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Health <Ok ok={health.status === "ok"} label="overall" />
        </CardTitle>
        <CardDescription>
          Version {health.version} · commit {health.commit.slice(0, 12)} · identity{" "}
          {health.identityProvider}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <div className="flex items-center justify-between">
          <span>
            Database migrations
            {"latest" in health.database && (
              <span className="text-muted-foreground">
                {" "}
                · {health.database.latest ?? "none"} · schema v
                {health.database.schemaVersion ?? "?"}
              </span>
            )}
          </span>
          <Ok ok={health.database.ok} label="database" />
        </div>
        <div className="flex items-center justify-between">
          <span>
            Runner ping
            {health.runner.ok && (
              <span className="text-muted-foreground"> · {health.runner.latencyMs} ms</span>
            )}
          </span>
          <Ok ok={health.runner.ok} label="runner" />
        </div>
        <div className="flex items-center justify-between">
          <span>
            Rate limits
            <span className="text-muted-foreground">
              {health.publicLimits.missing.length
                ? ` · missing ${health.publicLimits.missing.join(", ")}: calls go through unlimited`
                : " · bound"}
              {health.publicLimits.lastDown && ` · not counted on ${health.publicLimits.lastDown}`}
              {health.publicLimits.lastNoVisitor &&
                ` · web app named no visitor on ${health.publicLimits.lastNoVisitor}`}
            </span>
          </span>
          <Ok ok={health.publicLimits.ok} label="rate limits" />
        </div>
      </CardContent>
    </Card>
  );
}
