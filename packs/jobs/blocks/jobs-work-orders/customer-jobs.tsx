// The customer jobs list (stage 104 steps 2 and 3): the open jobs no other business ordered, by
// stage, from the host's answer (record.list on jobs, their stages and the work orders, through
// the Jobs pack's hooks). A job with a work order (jobs.order, ADR 1382) is on the Work orders
// list, not here. Each row says how the job is priced until money is on it; an urgent job is first
// in its group. The view is generated from the design (customer-jobs-view.tsx): its row has no
// place for "Urgent" in red yet, and New customer job waits for the new job form.
import type { JobsHooks, WorkOrderGroup } from "@composable-os/pack-jobs/client";
import { ordersByJob, pricingWords, workOrderGroups } from "@composable-os/pack-jobs/client";
import { FieldError } from "../ui-field/field.tsx";
import { CustomerJobsView, type CustomerJobsViewQueueGroup } from "./customer-jobs-view.tsx";

/** The list's groups as the view draws them: one row a job, its title and how it is priced. */
export function customerJobQueueGroups(groups: WorkOrderGroup[]): CustomerJobsViewQueueGroup[] {
  return groups.map((group) => ({
    id: group.id,
    label: group.label,
    count: group.jobs.length,
    workRows: group.jobs.map((job, i) => ({
      id: job.id,
      title: job.title,
      name: "",
      line: "",
      fact1: pricingWords(job.pricing),
      // What it comes to, and what has been paid, wait for quotes and invoices on the row.
      fact3: "",
      divider: i > 0,
    })),
  }));
}

/** The customer jobs list, from the host. */
export function CustomerJobs({
  jobs,
  onNew,
}: {
  jobs: Pick<JobsHooks, "useOpenJobs" | "useJobStages" | "useOrders">;
  /** Take a new customer job (the new job form). */
  onNew?: () => void;
}) {
  const open = jobs.useOpenJobs();
  const stages = jobs.useJobStages();
  const orders = jobs.useOrders();
  if (open.isPending || stages.isPending || orders.isPending) return null;
  if (open.error || stages.error || orders.error || !open.data || !stages.data || !orders.data)
    return <FieldError>We could not load the jobs.</FieldError>;
  const ordered = ordersByJob(orders.data.items);
  const own = open.data.items.filter((job) => !ordered.has(job.id));
  const groups = customerJobQueueGroups(workOrderGroups(own, stages.data.items));
  const press = onNew ? { onClick: onNew } : { hidden: true };
  return (
    <CustomerJobsView
      pageCount={groups.reduce((n, g) => n + g.count, 0)}
      queueGroups={groups}
      newPress={press}
      buttonPress={{ ...press, "aria-label": "New customer job" }}
    />
  );
}
