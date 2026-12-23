import { t } from "@composable-os/pack-rostering/messages";
import type { ComponentProps } from "react";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { TileRow, TodayTile } from "../ui-today/today.tsx";

export interface TeamHomeViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
}

export interface TeamHomeViewWorkRow2 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface TeamHomeViewProps {
  detail: string;
  workingToday: ComponentProps<typeof TodayTile>["value"];
  attentionLabel: string;
  detail2: string;
  timeToApprove: ComponentProps<typeof TodayTile>["value"];
  attentionLabel2: string;
  detail3: string;
  hoursLastWeek: string;
  attentionLabel3: string;
  detail4: string;
  timeOffToAnswer: ComponentProps<typeof TodayTile>["value"];
  attentionLabel4: string;
  workRows: TeamHomeViewWorkRow[];
  count: number;
  workRows2: TeamHomeViewWorkRow2[];
  count2: number;
  workRows3: TeamHomeViewWorkRow[];
  count3: number;
}

export function TeamHomeView({
  detail,
  workingToday,
  attentionLabel,
  detail2,
  timeToApprove,
  attentionLabel2,
  detail3,
  hoursLastWeek,
  attentionLabel3,
  detail4,
  timeOffToAnswer,
  attentionLabel4,
  workRows,
  count,
  workRows2,
  count2,
  workRows3,
  count3,
}: TeamHomeViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader className="self-stretch" title={t("trade.teamHome.title")} count={false} />
      <div className="flex flex-col gap-6 md:px-6 md:pt-5 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-4 max-md:pb-6">
        <>
          <TileRow
            className="self-stretch max-md:hidden"
            tiles={
              <>
                <TodayTile
                  className="min-w-0 flex-1 min-w-35"
                  label={t("trade.teamHome.tile.workingToday")}
                  value={workingToday}
                  detail={detail}
                  hasDetail
                  hasCompare={false}
                  attention={false}
                  twoLineLabel={false}
                  attentionLabel={attentionLabel}
                />
                <TodayTile
                  className="min-w-0 flex-1 min-w-35"
                  label={t("trade.teamHome.tile.timesheetsToApprove")}
                  value={timeToApprove}
                  detail={detail2}
                  hasDetail
                  hasCompare={false}
                  attention={false}
                  twoLineLabel={false}
                  attentionLabel={attentionLabel2}
                />
                <TodayTile
                  className="min-w-0 flex-1 min-w-35"
                  label={t("trade.teamHome.tile.hoursLastWeek")}
                  value={hoursLastWeek}
                  detail={detail3}
                  hasDetail
                  hasCompare={false}
                  attention={false}
                  twoLineLabel={false}
                  attentionLabel={attentionLabel3}
                />
                <TodayTile
                  className="min-w-0 flex-1 min-w-35"
                  label={t("trade.teamHome.tile.timeOffToAnswer")}
                  value={timeOffToAnswer}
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
                    label={t("trade.teamHome.tile.workingToday")}
                    value={workingToday}
                    detail={detail}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel
                    attentionLabel={attentionLabel}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 min-w-35"
                    label={t("trade.teamHome.tile.timesheetsToApprove")}
                    value={timeToApprove}
                    detail={detail2}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel
                    attentionLabel={attentionLabel2}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 h-29.5 min-w-35"
                    label={t("trade.teamHome.tile.hoursLastWeek")}
                    value={hoursLastWeek}
                    detail={detail3}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel
                    attentionLabel={attentionLabel3}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 min-w-35"
                    label={t("trade.teamHome.tile.timeOffToAnswer")}
                    value={timeOffToAnswer}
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
          label={t("trade.teamHome.group.timeOffToAnswer")}
          rows={workRows.map((workRow) => (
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
              hasName={false}
              line={workRow.line}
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
          label={t("trade.teamHome.group.timesheetsToApprove")}
          rows={workRows2.map((workRow) => (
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
              hasName={false}
              line={workRow.line}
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
          label={t("trade.teamHome.group.awayThisWeek")}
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
              hasName={false}
              line={workRow.line}
              strongFact2={false}
              title={workRow.title}
            />
          ))}
          count={count3}
        />
      </div>
    </div>
  );
}
