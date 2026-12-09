// An update's run as its deployment's database records it (core_update_runs): what `cos upgrade`,
// `cos rollback`, `cos status` and the self-updater read and write through the deployment's
// database (database.ts).

export interface RunRecord {
  id: string;
  kind: "update" | "rollback";
  from_version: string | null;
  to_version: string;
  status: "running" | "succeeded" | "rolled_back" | "failed";
  step: string | null;
  bookmark: string | null;
  bundle_digest: string | null;
  preflight: string | null;
  error: string | null;
  started_by: string | null;
  surface: "ui" | "cli";
  started_at: string;
  finished_at: string | null;
}

/**
 * The migrations an update run applied, as its record keeps them (stage 67 step 12):
 * `applied` in its preflight JSON, written when the update ends (`cos upgrade` and the in-app
 * updater), else the preflight's pending `migrations`. What a rollback asks about.
 */
export function appliedMigrationsOfRun(run: Pick<RunRecord, "preflight">): string[] {
  if (!run.preflight) return [];
  try {
    const parsed = JSON.parse(run.preflight) as { applied?: unknown; migrations?: unknown };
    const list = Array.isArray(parsed.applied) ? parsed.applied : parsed.migrations;
    return Array.isArray(list) ? list.filter((m): m is string => typeof m === "string") : [];
  } catch {
    return [];
  }
}

/** The latest update that succeeded: what a rollback undoes. */
export function rollbackTarget(runs: RunRecord[]): RunRecord | null {
  const latest = runs.find((r) => r.status !== "running");
  return latest && latest.kind === "update" && latest.status === "succeeded" ? latest : null;
}

export function newRunId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return `upd_${Date.now().toString(36)}${[...bytes]
    .map((b) => b.toString(36).padStart(2, "0"))
    .join("")
    .slice(0, 12)}`;
}
