import { formatDay, formatDayTime, formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { PartyCard } from "@composable-os/ui/components/party-card";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import {
  DetailItem,
  RecordHeader,
  RecordLayout,
  RecordSection,
  RecordTab,
  RecordTabsBar,
} from "@composable-os/ui/components/record";
import { SpendingLimit } from "@composable-os/ui/components/spending-limit";
import { StatusStep } from "@composable-os/ui/components/status-step";
import { Tabs, TabsList } from "@composable-os/ui/components/tabs";
import { TimelineEntry } from "@composable-os/ui/components/timeline";
import { EllipsisIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { WorkOrderSteps } from "../../../../packs/jobs/blocks/jobs-parts/work-order-steps";

export interface ApprovalEmailAgainViewTimelineEntry {
  id: string;
  body: string;
  meta: string;
  what: string;
}

export interface ApprovalEmailAgainViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
}

export interface ApprovalEmailAgainViewWorkRow2 {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface ApprovalEmailAgainViewRecordTab {
  id: string;
  label: string;
  countValue?: ComponentProps<typeof RecordTab>["count"];
  active: boolean;
  hasCount: boolean;
}

export interface ApprovalEmailAgainViewProps {
  detail: string;
  detail2: string;
  detail3: string;
  detail4: string;
  cost: number;
  currency: string;
  diff: number;
  limit: number;
  person: string;
  when: string;
  timeZone: string | null;
  again: string;
  timelineEntries: ApprovalEmailAgainViewTimelineEntry[];
  label: string;
  fromPropertyManager: string;
  label2: string;
  whatTechnicianFound: string;
  workRows: ApprovalEmailAgainViewWorkRow[];
  count: number;
  workRows2: ApprovalEmailAgainViewWorkRow2[];
  count2: number;
  detail5: string;
  name: string;
  note: string;
  callPress?: Partial<ComponentProps<typeof Button>>;
  detail6: string;
  name2: string;
  callPress2?: Partial<ComponentProps<typeof Button>>;
  detail7: string;
  name3: string;
  note2: string;
  detail8: string;
  name4: string;
  note3: string;
  detail9: string;
  name5: string;
  note4: string;
  morePress?: Partial<ComponentProps<typeof Button>>;
  subtitle: string;
  title4: string;
  recordTabs: ApprovalEmailAgainViewRecordTab[];
  recordHeaderBackHref?: ComponentProps<typeof RecordHeader>["backHref"];
}

export function ApprovalEmailAgainView({
  detail,
  detail2,
  detail3,
  detail4,
  cost,
  currency,
  diff,
  limit,
  person,
  when,
  timeZone,
  again,
  timelineEntries,
  label,
  fromPropertyManager,
  label2,
  whatTechnicianFound,
  workRows,
  count,
  workRows2,
  count2,
  detail5,
  name,
  note,
  callPress,
  detail6,
  name2,
  callPress2,
  detail7,
  name3,
  note2,
  detail8,
  name4,
  note3,
  detail9,
  name5,
  note4,
  morePress,
  subtitle,
  title4,
  recordTabs,
  recordHeaderBackHref,
}: ApprovalEmailAgainViewProps) {
  return (
    <div className="flex flex-col items-start">
      <RecordLayout
        className="desk:h-auto self-stretch"
        main={
          <div className="flex flex-col gap-6 self-stretch">
            <WorkOrderSteps
              className="self-stretch *:self-stretch w-auto"
              content={
                <>
                  <StatusStep
                    className="min-w-0 flex-1"
                    state="done"
                    detail={formatDay(detail, { weekday: "short", year: false })}
                    hasDetail
                    label={t("trade.workOrder.step.received")}
                  />
                  <StatusStep
                    className="min-w-0 flex-1"
                    state="done"
                    detail={formatDay(detail2, { weekday: "short", year: false })}
                    hasDetail
                    label={t("trade.workOrder.step.accessAgreed")}
                  />
                  <StatusStep
                    className="min-w-0 flex-1"
                    state="done"
                    detail={detail3}
                    hasDetail
                    label={t("trade.workOrder.step.firstVisitDone")}
                  />
                  <StatusStep
                    className="min-w-0 flex-1"
                    state="now"
                    detail={detail4}
                    hasDetail
                    label={t("trade.workOrder.step.costApproved")}
                  />
                  <StatusStep
                    className="min-w-0 flex-1"
                    state="next"
                    hasDetail={false}
                    label={t("trade.workOrder.step.workDone")}
                  />
                  <StatusStep
                    className="min-w-0 flex-1"
                    state="next"
                    hasDetail={false}
                    label={t("trade.workOrder.step.reportSent")}
                  />
                  <StatusStep
                    className="min-w-0 flex-1"
                    state="next"
                    hasDetail={false}
                    label={t("trade.workOrder.step.invoiceSent")}
                  />
                </>
              }
            />
            <RecordSection
              className="self-stretch"
              label={t("trade.workOrder.section.spendingLimit")}
              content={
                <div className="flex flex-col gap-3 self-stretch">
                  <SpendingLimit
                    className="self-stretch"
                    state="asked"
                    cost={formatMinor(cost, currency, { digits: 0 })}
                    costLabel={t("trade.workOrder.limit.quotedToFix")}
                    diff={formatMinor(diff, currency, { digits: 0 })}
                    diffLabel={t("trade.workOrder.limit.overBy")}
                    hasDiff
                    hasMessage
                    limit={formatMinor(limit, currency, { digits: 0 })}
                    limitLabel={t("trade.workOrder.limit.spendingLimit")}
                    message={t("trade.workOrder.limit.askedAgain", {
                      person,
                      when: formatDayTime(when, { weekday: "short", year: false, zone: timeZone }),
                      again,
                    })}
                  />
                  {timelineEntries.map((timelineEntry) => (
                    <TimelineEntry
                      key={timelineEntry.id}
                      className="self-stretch"
                      kind="default"
                      body={timelineEntry.body}
                      hasBody
                      meta={timelineEntry.meta}
                      what={timelineEntry.what}
                    />
                  ))}
                </div>
              }
            />
            <RecordSection
              className="self-stretch"
              label={t("trade.workOrder.section.whatIsWrong")}
              content={
                <div className="flex flex-col gap-3 self-stretch">
                  <DetailItem className="self-stretch" label={label} value={fromPropertyManager} />
                  <DetailItem className="self-stretch" label={label2} value={whatTechnicianFound} />
                </div>
              }
            />
            <QueueGroup
              className="self-stretch"
              tone="plain"
              hasNote={false}
              label={t("trade.workOrder.section.visits")}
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
              label={t("trade.workOrder.section.reportAndInvoice")}
              rows={workRows2.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  divider={workRow.divider}
                  fact3={workRow.fact3}
                  hasAction={false}
                  hasAttention={false}
                  hasFact1={false}
                  hasFact2={false}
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
          </div>
        }
        side={
          <div className="flex flex-col gap-3 self-stretch">
            <PartyCard
              className="self-stretch"
              frame="card"
              detail={detail5}
              hasActions={false}
              hasDetail
              hasNote
              name={name}
              note={note}
              partyRole={t("trade.workOrder.role.agency")}
            />
            <PartyCard
              className="self-stretch"
              frame="card"
              actions={
                <Button className="h-8" variant="outline" size="sm" {...callPress}>
                  {t("trade.workOrder.call")}
                </Button>
              }
              detail={detail6}
              hasActions
              hasDetail
              hasNote={false}
              name={name2}
              partyRole={t("trade.workOrder.role.propertyManager")}
            />
            <PartyCard
              className="self-stretch"
              frame="card"
              actions={
                <Button className="h-8" variant="outline" size="sm" {...callPress2}>
                  {t("trade.workOrder.call")}
                </Button>
              }
              detail={detail7}
              hasActions
              hasDetail
              hasNote
              name={name3}
              note={note2}
              partyRole={t("trade.workOrder.role.tenant")}
            />
            <PartyCard
              className="self-stretch"
              frame="card"
              detail={detail8}
              hasActions={false}
              hasDetail
              hasNote
              name={name4}
              note={note3}
              partyRole={t("trade.workOrder.role.landlord")}
            />
            <PartyCard
              className="self-stretch"
              frame="card"
              detail={detail9}
              hasActions={false}
              hasDetail
              hasNote
              name={name5}
              note={note4}
              partyRole={t("trade.workOrder.role.property")}
            />
          </div>
        }
        recordHeader={
          <RecordHeader
            className="self-stretch"
            avatar="square"
            hasAvatar={false}
            title={title4}
            subtitle={subtitle}
            backLabel={t("trade.workOrder.back")}
            back
            backHref={recordHeaderBackHref}
            hasSubtitle
            hasBadge
            badge={
              <Badge variant="secondary">{t("trade.workOrder.state.waitingOnApproval")}</Badge>
            }
            actions={
              <Button className="w-9 shrink-0 h-9" variant="outline" size="icon" {...morePress}>
                <EllipsisIcon />
              </Button>
            }
            hasBanner={false}
          />
        }
        recordTabsBar={
          <RecordTabsBar
            className="self-stretch"
            tabs={
              <Tabs className="contents" value={recordTabs.find((tab) => tab.active)?.id}>
                <TabsList variant="line" className="contents">
                  {recordTabs.map((recordTab) => (
                    <RecordTab
                      tabsTriggerValue={recordTab.id}
                      key={recordTab.id}
                      className="h-9"
                      active={recordTab.active}
                      size="default"
                      count={recordTab.countValue}
                      hasCount={recordTab.hasCount}
                      label={recordTab.label}
                    />
                  ))}
                </TabsList>
              </Tabs>
            }
          />
        }
      />
      {/* On the action that raises it: toast.success(t("trade.workOrder.toast.emailSent", { name: name6 }), { description: "", action: undoAction }) */}
    </div>
  );
}
