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
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { PageLayout } from "#/components/layout/page-layout";
import { getSystemHealth } from "../../server/system.ts";

export const Route = createFileRoute("/_app/status")({
  staticData: { pageWidth: "narrow" },
  loader: () => getSystemHealth(),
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
  const health = Route.useLoaderData();
  const router = useRouter();

  return (
    <PageLayout
      title="System status"
      actions={
        <Button variant="outline" size="sm" onClick={() => router.invalidate()}>
          Refresh
        </Button>
      }
    >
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
                {health.publicLimits.lastDown &&
                  ` · not counted on ${health.publicLimits.lastDown}`}
                {health.publicLimits.lastNoVisitor &&
                  ` · web app named no visitor on ${health.publicLimits.lastNoVisitor}`}
              </span>
            </span>
            <Ok ok={health.publicLimits.ok} label="rate limits" />
          </div>
        </CardContent>
      </Card>
    </PageLayout>
  );
}
