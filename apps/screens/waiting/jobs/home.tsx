import { formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { TileRow, TodayTile } from "@composable-os/ui/components/today";
import type { ComponentProps } from "react";

export interface JobsHomeViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
  divider: boolean;
}

export interface JobsHomeViewWorkRow2 {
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

export interface JobsHomeViewWorkRow3 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
}

export interface JobsHomeViewWorkRow4 {
  id: string;
  attention: string;
  fact1: string;
  fact2: string;
  fact3: number;
  line: string;
  title: string;
  divider: boolean;
}

export interface JobsHomeViewProps {
  detail: string;
  value: ComponentProps<typeof TodayTile>["value"];
  attentionLabel: string;
  detail2: string;
  value2: ComponentProps<typeof TodayTile>["value"];
  attentionLabel2: string;
  detail3: string;
  value3: ComponentProps<typeof TodayTile>["value"];
  attentionLabel3: string;
  detail4: string;
  value4: ComponentProps<typeof TodayTile>["value"];
  attentionLabel4: string;
  workRows: JobsHomeViewWorkRow[];
  count: number;
  workRows2: JobsHomeViewWorkRow2[];
  count2: number;
  workRows3: JobsHomeViewWorkRow3[];
  count3: number;
  workRows4: JobsHomeViewWorkRow[];
  count4: number;
  currency: string;
  workRows5: JobsHomeViewWorkRow4[];
  count5: number;
}

export function JobsHomeView({
  detail,
  value,
  attentionLabel,
  detail2,
  value2,
  attentionLabel2,
  detail3,
  value3,
  attentionLabel3,
  detail4,
  value4,
  attentionLabel4,
  workRows,
  count,
  workRows2,
  count2,
  workRows3,
  count3,
  workRows4,
  count4,
  currency,
  workRows5,
  count5,
}: JobsHomeViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader className="self-stretch" title={t("trade.jobsHome.title")} count={false} />
      <div className="flex flex-col gap-6 md:px-6 md:pt-5 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-4 max-md:pb-6">
        <>
          <TileRow
            className="self-stretch max-md:hidden"
            tiles={
              <>
                <TodayTile
                  className="min-w-0 flex-1 min-w-35"
                  label={t("trade.jobsHome.tile.openWorkOrders")}
                  value={value}
                  detail={detail}
                  hasDetail
                  hasCompare={false}
                  attention={false}
                  twoLineLabel={false}
                  attentionLabel={attentionLabel}
                />
                <TodayTile
                  className="min-w-0 flex-1 min-w-35"
                  label={t("trade.jobsHome.tile.visitsToArrange")}
                  value={value2}
                  detail={detail2}
                  hasDetail
                  hasCompare={false}
                  attention={false}
                  twoLineLabel={false}
                  attentionLabel={attentionLabel2}
                />
                <TodayTile
                  className="min-w-0 flex-1 min-w-35"
                  label={t("trade.jobsHome.tile.invoicesToSend")}
                  value={value3}
                  detail={detail3}
                  hasDetail
                  hasCompare={false}
                  attention={false}
                  twoLineLabel={false}
                  attentionLabel={attentionLabel3}
                />
                <TodayTile
                  className="min-w-0 flex-1 min-w-35"
                  label={t("trade.jobsHome.tile.overdueInvoices")}
                  value={value4}
                  detail={detail4}
                  hasDetail
                  hasCompare={false}
                  attention={false}
                  twoLineLabel={false}
                  attentionLabel={attentionLabel4}
                />
              </>
            }
          />
          <div className="flex flex-col gap-3 items-start self-stretch md:hidden">
            <TileRow
              className="self-stretch"
              tiles={
                <>
                  <TodayTile
                    className="min-w-0 flex-1 h-29.5 min-w-35"
                    label={t("trade.jobsHome.tile.openWorkOrders")}
                    value={value}
                    detail={detail}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel
                    attentionLabel={attentionLabel}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 min-w-35"
                    label={t("trade.jobsHome.tile.visitsToArrange")}
                    value={value2}
                    detail={detail2}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel
                    attentionLabel={attentionLabel2}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 h-29.5 min-w-35"
                    label={t("trade.jobsHome.tile.invoicesToSend")}
                    value={value3}
                    detail={detail3}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel
                    attentionLabel={attentionLabel3}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 min-w-35"
                    label={t("trade.jobsHome.tile.overdueInvoices")}
                    value={value4}
                    detail={detail4}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel
                    attentionLabel={attentionLabel4}
                  />
                </>
              }
            />
          </div>
        </>
        <QueueGroup
          className="self-stretch"
          tone="plain"
          hasNote={false}
          label={t("trade.jobsHome.group.newWorkOrders")}
          rows={workRows.map((workRow) => (
            <WorkRow
              key={workRow.id}
              className="self-stretch"
              state="default"
              divider={workRow.divider}
              fact1={workRow.fact1}
              fact2={workRow.fact2}
              fact3={workRow.fact3}
              hasAction={false}
              hasAttention={false}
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
          count={count}
        />
        <QueueGroup
          className="self-stretch"
          tone="plain"
          hasNote={false}
          label={t("trade.jobsHome.group.approvalAsked")}
          rows={workRows2.map((workRow) => (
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
          count={count2}
        />
        <QueueGroup
          className="self-stretch"
          tone="plain"
          hasNote={false}
          label={t("trade.jobsHome.group.tenantNotAnswering")}
          rows={workRows3.map((workRow) => (
            <WorkRow
              key={workRow.id}
              className="self-stretch"
              state="default"
              divider={false}
              fact1={workRow.fact1}
              fact2={workRow.fact2}
              fact3={workRow.fact3}
              hasAction={false}
              hasAttention={false}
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
          count={count3}
        />
        <QueueGroup
          className="self-stretch"
          tone="plain"
          hasNote={false}
          label={t("trade.jobsHome.group.toSend")}
          rows={workRows4.map((workRow) => (
            <WorkRow
              key={workRow.id}
              className="self-stretch"
              state="default"
              divider={workRow.divider}
              fact1={workRow.fact1}
              fact2={workRow.fact2}
              fact3={workRow.fact3}
              hasAction={false}
              hasAttention={false}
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
          count={count4}
        />
        <QueueGroup
          className="self-stretch"
          tone="plain"
          hasNote={false}
          label={t("trade.jobsHome.group.overdueInvoices")}
          rows={workRows5.map((workRow) => (
            <WorkRow
              key={workRow.id}
              className="self-stretch"
              state="default"
              attention={workRow.attention}
              divider={workRow.divider}
              fact1={workRow.fact1}
              fact2={workRow.fact2}
              fact3={formatMinor(workRow.fact3, currency)}
              hasAction={false}
              hasAttention
              hasFact1
              hasFact2
              hasFact3
              hasLine
              hasName={false}
              line={workRow.line}
              strongFact2={false}
              title={workRow.title}
            />
          ))}
          count={count5}
        />
      </div>
    </div>
  );
}
