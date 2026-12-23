import { PageHeader } from "@composable-os/ui/components/page-layout";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { TileRow, TodayTile } from "@composable-os/ui/components/today";
import type { ComponentProps } from "react";
import { t } from "./messages/en";

export interface StockHomeViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
}

export interface StockHomeViewWorkRow2 {
  id: string;
  attention: string;
  fact1: string;
  fact2: string;
  title: string;
  divider: boolean;
}

export interface StockHomeViewWorkRow3 {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface StockHomeViewProps {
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
  workRows: StockHomeViewWorkRow[];
  count: number;
  workRows2: StockHomeViewWorkRow2[];
  count2: number;
  workRows3: StockHomeViewWorkRow3[];
  count3: number;
  workRows4: StockHomeViewWorkRow3[];
  count4: number;
}

export function StockHomeView({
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
}: StockHomeViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader className="self-stretch" title={t("trade.stockHome.title")} count={false} />
      <div className="flex flex-col gap-6 md:px-6 md:pt-5 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-4 max-md:pb-6">
        <>
          <TileRow
            className="self-stretch max-md:hidden"
            tiles={
              <>
                <TodayTile
                  className="min-w-0 flex-1 min-w-35"
                  label={t("trade.stockHome.tile.belowMinimum")}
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
                  label={t("trade.stockHome.tile.vansToRestock")}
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
                  label={t("trade.stockHome.tile.transfersNotReceived")}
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
                  label={t("trade.stockHome.tile.stockTakeDifferences")}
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
                    className="min-w-0 flex-1 h-33.5 min-w-35"
                    label={t("trade.stockHome.tile.belowMinimum")}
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
                    label={t("trade.stockHome.tile.vansToRestock")}
                    value={value2}
                    detail={detail2}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel
                    attentionLabel={attentionLabel2}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 h-33.5 min-w-35"
                    label={t("trade.stockHome.tile.transfersNotReceived")}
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
                    label={t("trade.stockHome.tile.stockTakeDifferences")}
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
          label={t("trade.stockHome.group.jobsMissingPart")}
          rows={workRows.map((workRow) => (
            <WorkRow
              key={workRow.id}
              className="self-stretch"
              state="default"
              divider={false}
              fact1={workRow.fact1}
              fact2={workRow.fact2}
              hasAction={false}
              hasAttention={false}
              hasFact1
              hasFact2
              hasFact3={false}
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
          label={t("trade.stockHome.group.belowMinimum")}
          rows={workRows2.map((workRow) => (
            <WorkRow
              key={workRow.id}
              className="self-stretch"
              state="default"
              attention={workRow.attention}
              divider={workRow.divider}
              fact1={workRow.fact1}
              fact2={workRow.fact2}
              hasAction={false}
              hasAttention
              hasFact1
              hasFact2
              hasFact3={false}
              hasLine={false}
              hasName={false}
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
          label={t("trade.stockHome.group.transfersNotReceived")}
          rows={workRows3.map((workRow) => (
            <WorkRow
              key={workRow.id}
              className="self-stretch"
              state="default"
              divider={workRow.divider}
              fact1={workRow.fact1}
              fact2={workRow.fact2}
              hasAction={false}
              hasAttention={false}
              hasFact1
              hasFact2
              hasFact3={false}
              hasLine
              hasName={false}
              line={workRow.line}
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
          label={t("trade.stockHome.group.stockTakes")}
          rows={workRows4.map((workRow) => (
            <WorkRow
              key={workRow.id}
              className="self-stretch"
              state="default"
              divider={workRow.divider}
              fact1={workRow.fact1}
              fact2={workRow.fact2}
              hasAction={false}
              hasAttention={false}
              hasFact1
              hasFact2
              hasFact3={false}
              hasLine
              hasName={false}
              line={workRow.line}
              strongFact2={false}
              title={workRow.title}
            />
          ))}
          count={count4}
        />
      </div>
    </div>
  );
}
