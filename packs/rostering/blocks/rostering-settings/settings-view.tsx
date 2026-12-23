import { formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-rostering/messages";
import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "../ui-button/button.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { RecordSection } from "../ui-record/record.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";

export interface TeamSettingsViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface TeamSettingsViewProps {
  value: string;
  settingSentencePress?: Partial<ComponentProps<typeof SettingSentence>>;
  value2: string;
  settingSentencePress2?: Partial<ComponentProps<typeof SettingSentence>>;
  value3: string;
  settingSentencePress3?: Partial<ComponentProps<typeof SettingSentence>>;
  checked: boolean;
  settingSentencePress4?: Partial<ComponentProps<typeof SettingSentence>>;
  value4: string;
  settingSentencePress5?: Partial<ComponentProps<typeof SettingSentence>>;
  value5: string;
  settingSentencePress6?: Partial<ComponentProps<typeof SettingSentence>>;
  value6: string;
  settingSentencePress7?: Partial<ComponentProps<typeof SettingSentence>>;
  value7: string;
  settingSentencePress8?: Partial<ComponentProps<typeof SettingSentence>>;
  value8: string;
  settingSentencePress9?: Partial<ComponentProps<typeof SettingSentence>>;
  value9: string;
  settingSentencePress10?: Partial<ComponentProps<typeof SettingSentence>>;
  workRows: TeamSettingsViewWorkRow[];
  count: number;
  addDutyPress?: Partial<ComponentProps<typeof Button>>;
}

export function TeamSettingsView({
  value,
  settingSentencePress,
  value2,
  settingSentencePress2,
  value3,
  settingSentencePress3,
  checked,
  settingSentencePress4,
  value4,
  settingSentencePress5,
  value5,
  settingSentencePress6,
  value6,
  settingSentencePress7,
  value7,
  settingSentencePress8,
  value8,
  settingSentencePress9,
  value9,
  settingSentencePress10,
  workRows,
  count,
  addDutyPress,
}: TeamSettingsViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader className="self-stretch" title={t("trade.teamSettings.title")} count={false} />
      <div className="flex flex-col gap-6 md:px-6 md:pt-5 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-4 max-md:pb-6">
        <RecordSection
          className="self-stretch"
          label={t("trade.teamSettings.section.roster")}
          content={
            <>
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.teamSettings.setting.aShiftCanBeOffered.after")}
                before={t("trade.teamSettings.setting.aShiftCanBeOffered.before")}
                hasAfter
                hasSays={false}
                value={value}
                {...settingSentencePress}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.teamSettings.setting.warnAboutShiftsWithNobody.after")}
                before={t("trade.teamSettings.setting.warnAboutShiftsWithNobody.before")}
                hasAfter
                hasSays={false}
                value={value2}
                {...settingSentencePress2}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.teamSettings.setting.dutyShiftsAreMade.after")}
                before={t("trade.teamSettings.setting.dutyShiftsAreMade.before")}
                hasAfter
                hasSays={false}
                value={value3}
                {...settingSentencePress3}
              />
            </>
          }
        />
        <RecordSection
          className="self-stretch"
          label={t("trade.teamSettings.section.timesheets")}
          content={
            <>
              <SettingSentence
                className="self-stretch"
                control="switch"
                before={t("trade.teamSettings.setting.staffRecordTheTimeThey.before")}
                hasAfter={false}
                hasSays={false}
                checked={checked}
                {...settingSentencePress4}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.teamSettings.setting.timeWithin.after")}
                before={t("trade.teamSettings.setting.timeWithin.before")}
                hasAfter
                hasSays={false}
                value={value4}
                {...settingSentencePress5}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.teamSettings.setting.staffCanEnterTimeThey.after")}
                before={t("trade.teamSettings.setting.staffCanEnterTimeThey.before")}
                hasAfter
                hasSays={false}
                value={value5}
                {...settingSentencePress6}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.teamSettings.setting.aFinishIsMarkedMissing.after")}
                before={t("trade.teamSettings.setting.aFinishIsMarkedMissing.before")}
                hasAfter
                hasSays={false}
                value={value6}
                {...settingSentencePress7}
              />
            </>
          }
        />
        <RecordSection
          className="self-stretch"
          label={t("trade.teamSettings.section.pay")}
          content={
            <>
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.teamSettings.setting.aPayPeriodIs.after")}
                before={t("trade.teamSettings.setting.aPayPeriodIs.before")}
                hasAfter
                hasSays
                says={t("trade.teamSettings.setting.aPayPeriodIs.says")}
                value={value7}
                {...settingSentencePress8}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.teamSettings.setting.payPeriodsStartOn.after")}
                before={t("trade.teamSettings.setting.payPeriodsStartOn.before")}
                hasAfter
                hasSays={false}
                value={formatDay(value8, { weekday: "short", year: false })}
                {...settingSentencePress9}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                before={t("trade.teamSettings.setting.payForHourlyStaffCounts.before")}
                hasAfter={false}
                hasSays
                says={t("trade.teamSettings.setting.payForHourlyStaffCounts.says")}
                value={formatDay(value9, { weekday: "short", year: false })}
                {...settingSentencePress10}
              />
            </>
          }
        />
        <QueueGroup
          className="self-stretch"
          tone="plain"
          hasNote={false}
          label={t("trade.teamSettings.group.duties")}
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
          <Button className="h-9 max-md:hidden" variant="outline" size="default" {...addDutyPress}>
            <PlusIcon />
            {t("trade.teamSettings.addDuty")}
          </Button>
          <Button
            className="h-11 self-stretch min-w-11 w-auto md:hidden"
            variant="outline"
            size="touch"
            {...addDutyPress}
          >
            <PlusIcon />
            {t("trade.teamSettings.addDuty")}
          </Button>
        </>
      </div>
    </div>
  );
}
