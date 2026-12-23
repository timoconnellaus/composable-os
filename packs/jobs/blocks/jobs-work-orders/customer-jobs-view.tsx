// The list of a customer's jobs, as agreed (design/apps/trade.figcraft#217821 and #218361); owned by hand
// since 2026-12-24 (ADR 1770): a job with no name to show leaves the name and its dot out.
import { t } from "@composable-os/pack-jobs/messages";
import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "../ui-button/button.tsx";
import { PageCount } from "../ui-page-header/page-header.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { Queue, QueueGroup, WorkRow } from "../ui-queue/queue.tsx";

export interface CustomerJobsViewWorkRow {
  id: string;
  fact1: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
}

export interface CustomerJobsViewWorkRow2 {
  id: string;
  fact1: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
  divider: boolean;
}

export interface CustomerJobsViewQueueGroup {
  id: string;
  label: string;
  count: number;
  workRows: CustomerJobsViewWorkRow2[];
}

export interface CustomerJobsViewProps {
  newPress?: Partial<ComponentProps<typeof Button>>;
  pageCount: ComponentProps<typeof PageCount>["value"];
  queueGroups: CustomerJobsViewQueueGroup[];
  buttonPress?: Partial<ComponentProps<typeof Button>>;
}

export function CustomerJobsView({
  newPress,
  pageCount,
  queueGroups,
  buttonPress,
}: CustomerJobsViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          title={t("trade.customerJobs.title")}
          count={<PageCount value={pageCount} />}
          actions={
            <Button className="h-9" variant="default" size="default" {...newPress}>
              <PlusIcon />
              {t("trade.customerJobs.new")}
            </Button>
          }
        />
        <PageHeader
          className="self-stretch md:hidden"
          title={t("trade.customerJobs.title")}
          count={<PageCount value={pageCount} />}
          actions={
            <Button
              className="w-11 shrink-0 h-11"
              variant="default"
              size="icon-touch"
              {...buttonPress}
            >
              <PlusIcon />
            </Button>
          }
        />
      </>
      <Queue
        className="self-stretch"
        groups={queueGroups.map((queueGroup) => (
          <QueueGroup
            key={queueGroup.id}
            className="self-stretch"
            tone="plain"
            hasNote={false}
            label={queueGroup.label}
            rows={queueGroup.workRows.map((workRow) => (
              <WorkRow
                key={workRow.id}
                className="self-stretch"
                state="default"
                divider={workRow.divider}
                fact1={workRow.fact1}
                fact3={workRow.fact3}
                hasAction={false}
                hasAttention={false}
                hasFact1
                hasFact2={false}
                hasFact3
                hasLine
                hasName={!!workRow.name}
                line={workRow.line}
                name={workRow.name}
                strongFact2={false}
                title={workRow.title}
              />
            ))}
            count={queueGroup.count}
          />
        ))}
      />
    </div>
  );
}
