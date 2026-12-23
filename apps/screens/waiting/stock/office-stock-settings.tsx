import { Button } from "@composable-os/ui/components/button";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { RecordSection } from "@composable-os/ui/components/record";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { t } from "./messages/en";

export interface StockSettingsViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface StockSettingsViewProps {
  checked: boolean;
  value: string;
  value2: string;
  value3: string;
  checked2: boolean;
  checked3: boolean;
  checked4: boolean;
  value4: string;
  workRows: StockSettingsViewWorkRow[];
  count: number;
  previousPress?: Partial<ComponentProps<typeof Button>>;
}

export function StockSettingsView({
  checked,
  value,
  value2,
  value3,
  checked2,
  checked3,
  checked4,
  value4,
  workRows,
  count,
  previousPress,
}: StockSettingsViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader className="self-stretch" title={t("trade.stockSettings.title")} count={false} />
      <div className="flex flex-col gap-6 md:px-6 md:pt-5 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-4 max-md:pb-6">
        <RecordSection
          className="self-stretch"
          label={t("trade.stockSettings.section.minimumsAndLoadLists")}
          content={
            <>
              <SettingSentence
                className="self-stretch"
                control="switch"
                before={t("trade.stockSettings.setting.aPartBelowItsMinimum.before")}
                hasAfter={false}
                hasSays={false}
                checked={checked}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.stockSettings.setting.partsBelowMinimumInThe.after")}
                before={t("trade.stockSettings.setting.partsBelowMinimumInThe.before")}
                hasAfter
                hasSays={false}
                value={value}
              />
            </>
          }
        />
        <RecordSection
          className="self-stretch"
          label={t("trade.stockSettings.section.stocktakes")}
          content={
            <>
              <SettingSentence
                className="self-stretch"
                control="pick"
                before={t("trade.stockSettings.setting.eachVanIsCountedEvery.before")}
                hasAfter={false}
                hasSays={false}
                value={value2}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                before={t("trade.stockSettings.setting.theWarehouseIsCountedEvery.before")}
                hasAfter={false}
                hasSays={false}
                value={value3}
              />
              <SettingSentence
                className="self-stretch"
                control="switch"
                before={t("trade.stockSettings.setting.thePersonCountingDoesNot.before")}
                hasAfter={false}
                hasSays={false}
                checked={checked2}
              />
              <SettingSentence
                className="self-stretch"
                control="switch"
                before={t("trade.stockSettings.setting.theOfficeChecksEachDifference.before")}
                hasAfter={false}
                hasSays={false}
                checked={checked3}
              />
            </>
          }
        />
        <RecordSection
          className="self-stretch"
          label={t("trade.stockSettings.section.partsOnJobs")}
          content={
            <>
              <SettingSentence
                className="self-stretch"
                control="switch"
                before={t("trade.stockSettings.setting.aPartUsedOnA.before")}
                hasAfter={false}
                hasSays={false}
                checked={checked4}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                before={t("trade.stockSettings.setting.aPartWithNoPrice.before")}
                hasAfter={false}
                hasSays={false}
                value={value4}
              />
            </>
          }
        />
        <QueueGroup
          className="self-stretch"
          tone="plain"
          hasNote={false}
          label={t("trade.timeOff.group.jobsMissingPart")}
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
              hasName={false}
              line={workRow.line}
              strongFact2={false}
              title={workRow.title}
            />
          ))}
          count={count}
        />
        <>
          <Button className="h-9 max-md:hidden" variant="outline" size="default" {...previousPress}>
            <PlusIcon />
            {t("trade.roster.week.previous")}
          </Button>
          <Button
            className="h-11 self-stretch min-w-11 w-auto md:hidden"
            variant="outline"
            size="touch"
            {...previousPress}
          >
            <PlusIcon />
            {t("trade.roster.week.previous")}
          </Button>
        </>
      </div>
    </div>
  );
}
