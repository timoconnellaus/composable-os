// Settings → Platform → Installed features (ADR 1000 decision 7): installed extensions (shipped and
// runtime) with version, status, declared permissions, run history and rollback (ADR 0025). A
// quarantined extension is announced at the top of the page and offers its last-known-good
// version. An extension's typed settings (ADR 0058) are edited in Settings → Your business, under
// the place they are about (stage 79 step 11): its card links there, and holds no form of its own
// (U2, one way in).

import type { CoreOutput } from "@composable-os/core";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@composable-os/ui/components/alert-dialog";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { FieldError } from "@composable-os/ui/components/field";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangleIcon, PuzzleIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { FieldOptionsEditor } from "#/components/settings/field-options-editor";
import { formatDateTime } from "#/lib/format";
import { OperationCallError } from "#/lib/operations";
import { useMyPlaces } from "#/lib/places";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/extensions")({ component: ExtensionsPage });

type Summary = CoreOutput<"extension.list">["items"][number];

const STATUS_VARIANT = {
  active: "secondary",
  disabled: "outline",
  quarantined: "destructive",
} as const;

function ExtensionsPage() {
  const { isAdmin } = Route.useRouteContext();
  const list = useOp("extension.list", {});
  const items = list.data?.items ?? [];
  const quarantined = items.filter((i) => i.status === "quarantined");
  return (
    <PageLayout
      title="Installed features"
      width="lg"
      back={{ to: "/settings", label: "Settings" }}
      description="Objects, fields and tools added as code. Each runs in a sandbox with only the permissions it declares."
    >
      {quarantined.map((ext) => (
        <Alert key={ext.id} variant="destructive">
          <AlertTriangleIcon aria-hidden />
          <AlertTitle className="text-foreground">{ext.label} was quarantined</AlertTitle>
          <AlertDescription className="text-muted-foreground">
            <p>{ext.statusReason}</p>
            {ext.lastGoodCommit && (
              <p>Roll back to its last-known-good version below, or enable it again once fixed.</p>
            )}
          </AlertDescription>
        </Alert>
      ))}
      {list.isPending && <Skeleton className="h-40 w-full" />}
      {list.error && <FieldError>{errorMessage(list.error)}</FieldError>}
      {list.isSuccess && items.length === 0 && (
        <EmptyState
          icon={PuzzleIcon}
          title="No features installed yet"
          noFirstStep="made-elsewhere"
          description={
            list.data.available.length
              ? "Features you install show here. Install one from those offered below."
              : "Features are added to your app when it is built or upgraded."
          }
        />
      )}
      {items.map((ext) => (
        <ExtensionCard key={ext.id} ext={ext} isAdmin={isAdmin} />
      ))}
      {(list.data?.available ?? []).map((ext) => (
        <AvailableCard key={ext.id} ext={ext} isAdmin={isAdmin} />
      ))}
    </PageLayout>
  );
}

/** An opt-in shipped extension no one has installed yet (ADR 0246). */
function AvailableCard({
  ext,
  isAdmin,
}: {
  ext: { id: string; version: string; label: string | null; description: string | null };
  isAdmin: boolean;
}) {
  const install = useOpMutation("extension.install", { invalidates: ["schema.", "record."] });
  const label = ext.label ?? ext.id;
  // A role accounts already hold that this pack adds its part to (ADR 0990): the host says so
  // and installs only once the admin confirms it (U11: say what will happen).
  const [joins, setJoins] = useState<{ keys: string[]; message: string } | null>(null);

  async function onInstall(confirmed: string[] = []) {
    try {
      await install.mutateAsync({ id: ext.id, shipped: true, joins: confirmed });
      setJoins(null);
      toast.success(`${label} installed`);
    } catch (error) {
      const details = error instanceof OperationCallError ? error.details : null;
      const listed = (details as { rule?: string; joins?: { key: string }[] } | null) ?? null;
      if (listed?.rule === "role_join" && listed.joins?.length) {
        setJoins({ keys: listed.joins.map((j) => j.key), message: errorMessage(error) });
        return;
      }
      setJoins(null);
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card data-testid={`extension-available-${ext.id}`}>
      <CardHeader className="flex flex-row flex-wrap items-start gap-3">
        <div className="grid min-w-0 flex-1 gap-1">
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            {label}
            <Badge variant="outline">available</Badge>
          </CardTitle>
          <CardDescription>
            {ext.id} · v{ext.version}
          </CardDescription>
          {ext.description && <p className="text-sm">{ext.description}</p>}
        </div>
        {isAdmin && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void onInstall()}
            disabled={install.isPending}
          >
            Install
          </Button>
        )}
      </CardHeader>
      <AlertDialog open={joins !== null} onOpenChange={(open) => !open && setJoins(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Install {label}?</AlertDialogTitle>
            <AlertDialogDescription data-testid="role-join">
              {joins?.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void onInstall(joins?.keys ?? [])}
              disabled={install.isPending}
            >
              Install {label}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function PermissionList({ label, values }: { label: string; values: string[] }) {
  if (!values.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="text-muted-foreground">{label}:</span>
      {values.map((v) => (
        <Badge key={v} variant="outline" className="font-mono text-xs">
          {v}
        </Badge>
      ))}
    </div>
  );
}

/** Where an extension's settings are edited: its place in Settings → Your business. */
function SettingsLink({ extension }: { extension: string }) {
  const places = useMyPlaces();
  const group = places.data?.settings.find((g) =>
    g.entries.some((e) => e.kind === "packSettings" && e.ref === extension),
  );
  if (!group) return null;
  return (
    <p>
      Its settings are in{" "}
      <Link
        to="/settings/business/$place"
        params={{ place: group.place }}
        hash={extension}
        className="font-medium underline"
      >
        Your business → {group.label}
      </Link>
      .
    </p>
  );
}

function ExtensionCard({ ext, isAdmin }: { ext: Summary; isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const disable = useOpMutation("extension.disable", { invalidates: ["schema.", "record."] });
  const enable = useOpMutation("extension.enable", { invalidates: ["schema.", "record."] });

  async function toggle() {
    try {
      if (ext.status === "active") await disable.mutateAsync({ id: ext.id });
      else await enable.mutateAsync({ id: ext.id });
      toast.success(ext.status === "active" ? `${ext.label} disabled` : `${ext.label} enabled`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card data-testid={`extension-${ext.id}`}>
      <CardHeader className="flex flex-row flex-wrap items-start gap-3">
        <div className="grid min-w-0 flex-1 gap-1">
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            {ext.label}
            <Badge variant={STATUS_VARIANT[ext.status]}>{ext.status}</Badge>
            <Badge variant="outline">{ext.source}</Badge>
          </CardTitle>
          <CardDescription>
            {ext.id} · v{ext.version} · <span className="font-mono">{ext.commit.slice(0, 8)}</span>
            {ext.failureCount > 0 && ` · ${ext.failureCount} recent failure(s)`}
          </CardDescription>
          {ext.description && <p className="text-sm">{ext.description}</p>}
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => setOpen((o) => !o)}>
            {open ? "Hide details" : "Details"}
          </Button>
          {isAdmin && (
            <Button variant="outline" size="sm" onClick={toggle}>
              {ext.status === "active" ? "Disable" : "Enable"}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {ext.status === "active" && <SettingsLink extension={ext.id} />}
        {ext.status === "active" && <FieldOptionsEditor extension={ext.id} canEdit={isAdmin} />}
        <PermissionList label="Reads" values={ext.permissions.read} />
        <PermissionList label="Writes" values={ext.permissions.write} />
        <PermissionList label="Operations" values={ext.permissions.operations} />
        <PermissionList label="Host modules" values={ext.permissions.modules} />
        {ext.objects.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">Objects:</span>
            {ext.objects.map((o) => (
              <Link key={o} to="/x/$object" params={{ object: o }} className="hover:underline">
                {o}
              </Link>
            ))}
          </div>
        )}
        <PermissionList label="Tools" values={ext.tools} />
        {open && <ExtensionDetail ext={ext} isAdmin={isAdmin} />}
      </CardContent>
    </Card>
  );
}

function ExtensionDetail({ ext, isAdmin }: { ext: Summary; isAdmin: boolean }) {
  const detail = useOp("extension.get", { id: ext.id, runs: 20 });
  const rollback = useOpMutation("extension.rollback", { invalidates: ["schema.", "record."] });
  if (detail.isPending) return <Skeleton className="h-24 w-full" />;
  if (detail.error || !detail.data) return <FieldError>{errorMessage(detail.error)}</FieldError>;
  const data = detail.data;

  async function rollTo(commit: string) {
    try {
      const result = await rollback.mutateAsync({ id: ext.id, commit });
      toast.success(`${ext.label} rolled back to v${result.version}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <div className="mt-2 grid gap-4">
      <section className="grid gap-1">
        <h3 className="font-medium">Versions</h3>
        <ul className="grid gap-1">
          {data.versions.map((v) => (
            <li key={v.commit} className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs">{v.commit.slice(0, 8)}</span>
              <span>v{v.version}</span>
              <span className="text-muted-foreground">{formatDateTime(v.installedAt)}</span>
              {v.commit === data.commit && <Badge variant="secondary">current</Badge>}
              {v.commit === data.lastGoodCommit && <Badge variant="outline">last known good</Badge>}
              {isAdmin && v.commit !== data.commit && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => rollTo(v.commit)}
                  disabled={rollback.isPending}
                >
                  Roll back
                </Button>
              )}
            </li>
          ))}
        </ul>
      </section>
      {data.hidden.length > 0 && (
        <section className="grid gap-1">
          <h3 className="font-medium">Removed fields (data kept)</h3>
          <ul className="grid gap-1 text-muted-foreground">
            {data.hidden.map((h) => (
              <li key={`${h.object}.${h.field ?? ""}`}>
                {h.field ? `${h.object}.${h.field}` : h.object} — droppable after{" "}
                {formatDateTime(h.droppableAt)}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="grid gap-1">
        <h3 className="font-medium">Run history</h3>
        {data.runs.length === 0 ? (
          <EmptyState
            title="No runs yet"
            noFirstStep="made-elsewhere"
            description="Each time this feature does its work on its own, the run is recorded here."
            className="border-0 p-4 md:p-4"
          />
        ) : (
          <ul className="grid gap-1">
            {data.runs.map((run) => (
              <li key={run.id} className="grid gap-0.5 rounded border p-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={run.outcome === "ok" ? "secondary" : "destructive"}>
                    {run.outcome}
                  </Badge>
                  <span className="font-medium">{run.name ?? run.kind}</span>
                  <span className="text-muted-foreground">
                    {formatDateTime(run.startedAt)} · {run.durationMs} ms · {run.operations.length}{" "}
                    operation(s)
                  </span>
                </div>
                {run.error !== null && (
                  <FieldError>
                    {String((run.error as { message?: string }).message ?? "")}
                  </FieldError>
                )}
                {(run.logs as { level: string; message: string }[]).map((log, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: logs are append-only and unkeyed.
                  <p key={i} className="font-mono text-xs text-muted-foreground">
                    [{log.level}] {log.message}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
