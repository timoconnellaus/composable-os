// The work orders list (stage 96 step 2): the open jobs by stage, from the host's answer
// (record.list on jobs and their stages, through the Jobs pack's hooks). What the trades product
// adds to a work order (the agency's number, its spending limit) is not in this repository: those
// facts are drawn when the host gives them (Questions, 2). Taking a new work order waits on the
// sheet's choices (agency, property) being wired; until then the screen reads.
import type { JobsHooks, WorkOrderGroup } from "@composable-os/pack-jobs/client";
import { workOrderGroups } from "@composable-os/pack-jobs/client";
import { FieldError } from "../ui-field/field.tsx";
import { WorkOrdersView, type WorkOrdersViewQueueGroup } from "./view.tsx";

/** The list's groups as the view draws them: one row a job, its title and nothing invented. */
export function workOrderQueueGroups(groups: WorkOrderGroup[]): WorkOrdersViewQueueGroup[] {
  return groups.map((group) => ({
    id: group.id,
    label: group.label,
    count: group.jobs.length,
    workRows: group.jobs.map((job, i) => ({
      id: job.id,
      title: job.title,
      name: "",
      line: "",
      fact1: "",
      fact2: "",
      fact3: "",
      divider: i > 0,
      hasAttention: false,
    })),
  }));
}

/** The work orders list, from the host. */
export function WorkOrders({ jobs }: { jobs: Pick<JobsHooks, "useOpenJobs" | "useJobStages"> }) {
  const open = jobs.useOpenJobs();
  const stages = jobs.useJobStages();
  if (open.isPending || stages.isPending) return null;
  // TODO-words
  if (open.error || stages.error || !open.data || !stages.data)
    return <FieldError>We could not load the work orders.</FieldError>;
  const groups = workOrderQueueGroups(workOrderGroups(open.data.items, stages.data.items));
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
