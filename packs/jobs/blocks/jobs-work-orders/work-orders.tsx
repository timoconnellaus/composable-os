// The work orders list (stage 96 step 2): the open jobs by stage, from the host's answer
// (record.list on jobs and their stages, through the Jobs pack's hooks). A row says the ordering
// business's spending limit and its own number when the job has a work order (jobs.order, stage
// 104 step 3), how the job is priced, and "Urgent" in red on an urgent one, which is first in its
// group (step 2). Taking a new work order waits on the sheet's choices (agency, property) being
// wired; until then the screen reads.
import { formatMinor } from "@composable-os/client";
import type { JobsHooks, OrderDetails, WorkOrderGroup } from "@composable-os/pack-jobs/client";
import { ordersByJob, pricingWords, workOrderGroups } from "@composable-os/pack-jobs/client";
import { FieldError } from "../ui-field/field.tsx";
import { WorkOrdersView, type WorkOrdersViewQueueGroup } from "./view.tsx";

/** The list's groups as the view draws them: one row a job, its title and nothing invented. */
export function workOrderQueueGroups(
  groups: WorkOrderGroup[],
  orders: ReadonlyMap<string, OrderDetails> = new Map(),
  currency = "AUD",
): WorkOrdersViewQueueGroup[] {
  const limit = (order: OrderDetails | undefined) =>
    order?.spendingLimit == null
      ? ""
      : `Limit ${formatMinor(Math.round(order.spendingLimit * 100), currency)}`;
  return groups.map((group) => ({
    id: group.id,
    label: group.label,
    count: group.jobs.length,
    workRows: group.jobs.map((job, i) => ({
      id: job.id,
      title: job.title,
      name: "",
      line: "",
      fact1: limit(orders.get(job.id)),
      fact2: orders.get(job.id)?.number ?? "",
      // How it is priced, until money is on it (stage 104 step 2).
      fact3: pricingWords(job.pricing),
      divider: i > 0,
      // Urgent is first in its group (workOrderGroups) and says so in red.
      hasAttention: job.urgent,
      ...(job.urgent ? { attention: "Urgent" } : {}),
    })),
  }));
}

/** The work orders list, from the host. */
export function WorkOrders({
  jobs,
  only = "all",
}: {
  /**
   * "ordered": only the jobs another business ordered (those with a work order), for a business
   * that also has the Customer jobs list. "all" by default: every open job.
   */
  only?: "all" | "ordered";
  jobs: Pick<JobsHooks, "useOpenJobs" | "useJobStages"> &
    Partial<Pick<JobsHooks, "useOrders" | "useCurrency">>;
}) {
  const open = jobs.useOpenJobs();
  const stages = jobs.useJobStages();
  const orders = jobs.useOrders?.();
  const currency = jobs.useCurrency?.();
  if (open.isPending || stages.isPending) return null;
  // TODO-words
  if (open.error || stages.error || !open.data || !stages.data)
    return <FieldError>We could not load the work orders.</FieldError>;
  const byJob = ordersByJob(orders?.data?.items ?? []);
  const listed =
    only === "ordered" ? open.data.items.filter((job) => byJob.has(job.id)) : open.data.items;
  const groups = workOrderQueueGroups(
    workOrderGroups(listed, stages.data.items),
    byJob,
    currency?.data?.baseCurrency,
  );
  const rows = groups.map((g) => ({
    ...g,
    workRows: g.workRows.map((r) => ({ ...r, state: "default" as const })),
  }));
  return (
    <WorkOrdersView
      empty={groups.length === 0}
      pageCount={groups.reduce((n, g) => n + g.count, 0)}
      // TODO-words
      title13=""
      description=""
      queueGroups={groups}
      queueGroups2={rows}
      queueGroups3={rows}
      queueGroups4={groups}
      newPress={{ hidden: true }}
      // The open work order's sheets (texting the tenant, offering times, the approval email and a
      // new work order) are not drawn yet: their data waits on texts and mail on a job.
      name12=""
      name13=""
      person=""
      agency=""
      when=""
      value=""
      detail=""
      name14=""
      timeToOffer=""
      person2=""
      suburb=""
      secondTimeToOffer=""
      person3=""
      suburb2=""
      text=""
      name15=""
      phone=""
      cost={0}
      currency="AUD"
      diff={0}
      limit={0}
      when2=""
      timeZone={null}
      body=""
      meta=""
      what=""
      attached=""
      subject=""
      propertyManager=""
      value2={0}
      agency2=""
      placeholder=""
    />
  );
}
