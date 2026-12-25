import { t } from "@composable-os/pack-jobs/messages";
import { Button } from "@composable-os/ui/components/button";
import { PageCount } from "@composable-os/ui/components/page-header";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { Queue, QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";

export interface TenantTextedViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
  divider: boolean;
}

export interface TenantTextedViewWorkRow2 {
  id: string;
  attention?: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
  divider: boolean;
  hasAttention: boolean;
}

export interface TenantTextedViewWorkRow3 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
}

export interface TenantTextedViewWorkRow4 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
  attention?: string;
  divider: boolean;
  hasAttention: boolean;
}

export interface TenantTextedViewQueueGroup {
  id: string;
  label: string;
  count: number;
  workRows: TenantTextedViewWorkRow4[];
}

export interface TenantTextedViewProps {
  newPress?: Partial<ComponentProps<typeof Button>>;
  pageCount: ComponentProps<typeof PageCount>["value"];
  queueGroups: TenantTextedViewQueueGroup[];
}

export function TenantTextedView({ newPress, pageCount, queueGroups }: TenantTextedViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={t("trade.workOrders.title")}
        count={<PageCount value={pageCount} />}
        actions={
          <Button className="h-9" variant="default" size="default" {...newPress}>
            <PlusIcon />
            {t("trade.workOrders.new")}
          </Button>
        }
      />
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
                attention={workRow.attention}
                divider={workRow.divider}
                fact1={workRow.fact1}
                fact2={workRow.fact2}
                fact3={workRow.fact3}
                hasAction={false}
                hasAttention={workRow.hasAttention}
                hasFact1
                hasFact2
                hasFact3
                hasLine
                hasName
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
      {/* On the action that raises it: toast.success(t("trade.workOrders.toast.textSent", { name: name13 }), { description: "", action: undoAction }) */}
    </div>
  );
}
