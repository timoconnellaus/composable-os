import { formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { Button } from "@composable-os/ui/components/button";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { RecordSection } from "@composable-os/ui/components/record";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";

export interface JobsSettingsViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface JobsSettingsViewProps {
  value: number;
  currency: string;
  value2: string;
  value3: string;
  value4: string;
  checked: boolean;
  checked2: boolean;
  checked3: boolean;
  count: number;
  value5: string;
  value6: string;
  value7: string;
  count2: number;
  value8: number;
  value9: number;
  value10: number;
  workRows: JobsSettingsViewWorkRow[];
  count3: number;
  previousPress?: Partial<ComponentProps<typeof Button>>;
}

export function JobsSettingsView({
  value,
  currency,
  value2,
  value3,
  value4,
  checked,
  checked2,
  checked3,
  count,
  value5,
  value6,
  value7,
  count2,
  value8,
  value9,
  value10,
  workRows,
  count3,
  previousPress,
}: JobsSettingsViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader className="self-stretch" title={t("trade.jobsSettings.title")} count={false} />
      <div className="flex flex-col gap-6 md:px-6 md:pt-5 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-4 max-md:pb-6">
        <RecordSection
          className="self-stretch"
          label={t("trade.jobsSettings.section.workOrders")}
          content={
            <>
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.jobsSettings.setting.aWorkOrderWithNo.after")}
                before={t("trade.jobsSettings.setting.aWorkOrderWithNo.before")}
                hasAfter
                hasSays={false}
                value={formatMinor(value, currency, { digits: 0 })}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.jobsSettings.setting.aTenantIsMarkedAs.after")}
                before={t("trade.jobsSettings.setting.aTenantIsMarkedAs.before")}
                hasAfter
                hasSays={false}
                value={value2}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.jobsSettings.setting.anApprovalIsMarkedLate.after")}
                before={t("trade.jobsSettings.setting.anApprovalIsMarkedLate.before")}
                hasAfter
                hasSays={false}
                value={value3}
              />
            </>
          }
        />
        <RecordSection
          className="self-stretch"
          label={t("trade.jobsSettings.section.visits")}
          content={
            <>
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.jobsSettings.setting.aVisitsWindowIs.after")}
                before={t("trade.jobsSettings.setting.aVisitsWindowIs.before")}
                hasAfter
                hasSays={false}
                value={value4}
              />
              <SettingSentence
                className="self-stretch"
                control="switch"
                before={t("trade.jobsSettings.setting.textTheTenantOrCustomer.before")}
                hasAfter={false}
                hasSays
                says={t("trade.jobsSettings.setting.textTheTenantOrCustomer.says")}
                checked={checked}
              />
              <SettingSentence
                className="self-stretch"
                control="switch"
                before={t("trade.jobsSettings.setting.textThemAgainWhenThe.before")}
                hasAfter={false}
                hasSays={false}
                checked={checked2}
              />
            </>
          }
        />
        <RecordSection
          className="self-stretch"
          label={t("trade.jobsSettings.section.jobReportsAndInvoices")}
          content={
            <>
              <SettingSentence
                className="self-stretch"
                control="switch"
                before={t("trade.jobsSettings.setting.anAgencysInvoiceWaitsUntil.before")}
                hasAfter={false}
                hasSays={false}
                checked={checked3}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.jobsSettings.setting.anInvoiceIsDue.after")}
                before={t("trade.jobsSettings.setting.anInvoiceIsDue.before")}
                hasAfter
                hasSays
                says={t("trade.jobsSettings.setting.appliesFromNow", { count })}
                value={value5}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.jobsSettings.setting.emailAReminder.after")}
                before={t("trade.jobsSettings.setting.emailAReminder.before")}
                hasAfter
                hasSays={false}
                value={value6}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.jobsSettings.setting.thenRemindAgainEvery.after")}
                before={t("trade.jobsSettings.setting.thenRemindAgainEvery.before")}
                hasAfter
                hasSays={false}
                value={value7}
              />
            </>
          }
        />
        <RecordSection
          className="self-stretch"
          label={t("trade.jobsSettings.section.prices")}
          content={
            <>
              <SettingSentence
                className="self-stretch"
                control="pick"
                before={t("trade.jobsSettings.setting.theCallOutWithThe.before")}
                hasAfter={false}
                hasSays
                says={t("trade.jobsSettings.setting.appliesFromTomorrow", { count: count2 })}
                value={formatMinor(value8, currency)}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.jobsSettings.setting.aPlumbersLabourCosts.after")}
                before={t("trade.jobsSettings.setting.aPlumbersLabourCosts.before")}
                hasAfter
                hasSays={false}
                value={formatMinor(value9, currency)}
              />
              <SettingSentence
                className="self-stretch"
                control="pick"
                after={t("trade.jobsSettings.setting.aPlumberWithAnApprentice.after")}
                before={t("trade.jobsSettings.setting.aPlumberWithAnApprentice.before")}
                hasAfter
                hasSays={false}
                value={formatMinor(value10, currency)}
              />
            </>
          }
        />
        <QueueGroup
          className="self-stretch"
          tone="plain"
          hasNote={false}
          label={t("trade.jobsSettings.group.typesOfWork")}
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
          count={count3}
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
