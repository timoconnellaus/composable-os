// A job's visits on its overview (stage 104 step 18): when each is and who goes. The Visits tab
// lists them in full.
import type { JobsHooks } from "@composable-os/pack-jobs/client";
import { visitLines } from "@composable-os/pack-jobs/client";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

/** The visits section of a job's page. */
export function JobVisits({
  jobs,
  jobId,
}: {
  jobs: Pick<JobsHooks, "useJobSummary" | "useStaff">;
  jobId: string;
}) {
  const job = jobs.useJobSummary(jobId);
  const staff = jobs.useStaff();
  if (job.error) return <FieldError>We could not load the visits.</FieldError>;
  if (!job.data || staff.isPending) return <PageSkeleton inPage shape="list" label="the visits" />;
  const names = new Map((staff.data?.items ?? []).map((u) => [u.id, u.name ?? ""]));
  const { lines, more } = visitLines(job.data, names);
  if (!lines.length) return <p className="text-sm text-muted-foreground">No visits booked</p>;
  return (
    <ul className="grid gap-1.5 text-sm">
      {lines.map((line) => (
        <li key={line.id}>{line.words}</li>
      ))}
      {more && <li className="text-muted-foreground">{more}</li>}
    </ul>
  );
}
