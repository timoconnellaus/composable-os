import { formatDay, formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { MessageDraft } from "@composable-os/ui/components/messages";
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
import { CircleAlertIcon, EllipsisIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { WorkOrderSteps } from "../../../../packs/jobs/blocks/jobs-parts/work-order-steps";
import { WorkOrderStepsPhone } from "../../../../packs/jobs/blocks/jobs-parts/work-order-steps-phone";

export interface WorkOrderOverLimitViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
}

export interface WorkOrderOverLimitViewWorkRow2 {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface WorkOrderOverLimitViewRecordTab {
  id: string;
  label: string;
  countValue?: ComponentProps<typeof RecordTab>["count"];
  active: boolean;
  hasCount: boolean;
}

export interface WorkOrderOverLimitViewProps {
  amount: number;
  currency: string;
  agency: string;
  limit: number;
  name: string;
  day: string;
  detail: string;
  detail2: string;
  detail3: string;
  detail4: string;
  cost: number;
  diff: number;
  limit2: number;
  message: string;
  body: string;
  meta: string;
  what: string;
  name2: string;
  emailAgainPress?: Partial<ComponentProps<typeof Button>>;
  attached: string;
  subject: string;
  text: string;
  name3: string;
  agency2: string;
  label: string;
  fromPropertyManager: string;
  label2: string;
  whatTechnicianFound: string;
  workRows: WorkOrderOverLimitViewWorkRow[];
  count: number;
  workRows2: WorkOrderOverLimitViewWorkRow2[];
  count2: number;
  detail5: string;
  name4: string;
  note: string;
  callPress?: Partial<ComponentProps<typeof Button>>;
  detail6: string;
  name5: string;
  callPress2?: Partial<ComponentProps<typeof Button>>;
  detail7: string;
  name6: string;
  note2: string;
  detail8: string;
  name7: string;
  note3: string;
  detail9: string;
  name8: string;
  note4: string;
  morePress?: Partial<ComponentProps<typeof Button>>;
  subtitle: string;
  title4: string;
  recordTabs: WorkOrderOverLimitViewRecordTab[];
  subtitle2: string;
  recordHeaderBackHref?: ComponentProps<typeof RecordHeader>["backHref"];
}

export function WorkOrderOverLimitView({
  amount,
  currency,
  agency,
  limit,
  name,
  day,
  detail,
  detail2,
  detail3,
  detail4,
  cost,
  diff,
  limit2,
  message,
  body,
  meta,
  what,
  name2,
  emailAgainPress,
  attached,
  subject,
  text,
  name3,
  agency2,
  label,
  fromPropertyManager,
  label2,
  whatTechnicianFound,
  workRows,
  count,
  workRows2,
  count2,
  detail5,
  name4,
  note,
  callPress,
  detail6,
  name5,
  callPress2,
  detail7,
  name6,
  note2,
  detail8,
  name7,
  note3,
  detail9,
  name8,
  note4,
  morePress,
  subtitle,
  title4,
  recordTabs,
  subtitle2,
  recordHeaderBackHref,
}: WorkOrderOverLimitViewProps) {
  return (
    <div className="flex flex-col items-start">
      <RecordHeader
        className="self-stretch md:hidden"
        avatar="square"
        hasAvatar={false}
        title={title4}
        subtitle={subtitle2}
        backLabel={t("trade.workOrder.back")}
        back
        backHref={recordHeaderBackHref}
        hasSubtitle
        hasBadge={false}
        actions={
          <Button className="w-11 shrink-0 h-11" variant="outline" size="icon-touch" {...morePress}>
            <EllipsisIcon />
          </Button>
        }
        hasBanner={false}
      />
      <RecordTabsBar
        className="self-stretch px-4 md:hidden"
        tabs={
          <Tabs className="contents" value={recordTabs.find((tab) => tab.active)?.id}>
            <TabsList variant="line" className="contents">
              {recordTabs.map((recordTab) => (
                <RecordTab
                  tabsTriggerValue={recordTab.id}
                  key={recordTab.id}
                  className="h-11"
                  active={recordTab.active}
                  size="touch"
                  count={recordTab.countValue}
                  hasCount={recordTab.hasCount}
                  label={recordTab.label}
                />
              ))}
            </TabsList>
          </Tabs>
        }
      />
      <div className="flex flex-col gap-6 px-4 pt-4 pb-6 items-start self-stretch md:hidden">
        <Alert className="self-stretch" variant="default">
          <CircleAlertIcon />
          <AlertTitle>{t("trade.workOrder.alert.overLimit")}</AlertTitle>
          <AlertDescription>
            {t("trade.workOrder.alert.overLimit.description", {
              amount: formatMinor(amount, currency),
              agency,
              limit: formatMinor(limit, currency, { digits: 0 }),
              name,
              day: formatDay(day, { weekday: "short", year: false }),
            })}
          </AlertDescription>
        </Alert>
        <WorkOrderStepsPhone
          className="self-stretch *:self-stretch w-auto"
          content={
            <>
              <StatusStep
                className="min-w-0 flex-1"
                state="done"
                hasDetail={false}
                label={t("trade.workOrder.step.received")}
              />
              <StatusStep
                className="min-w-0 flex-1"
                state="done"
                hasDetail={false}
                label={t("trade.workOrder.step.firstVisitDone")}
              />
              <StatusStep
                className="min-w-0 flex-1"
                state="now"
                hasDetail={false}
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
                limit={formatMinor(limit2, currency, { digits: 0 })}
                limitLabel={t("trade.workOrder.limit.spendingLimit")}
                message={message}
              />
              <TimelineEntry
                className="self-stretch"
                kind="default"
                body={body}
                hasBody
                meta={meta}
                what={what}
              />
              <MessageDraft
                className="self-stretch"
                actions={
                  <Button
                    className="h-11 self-stretch min-w-11 w-auto"
                    variant="default"
                    size="touch"
                    {...emailAgainPress}
                  >
                    {t("trade.workOrder.approval.emailAgain", { name: name2 })}
                  </Button>
                }
                attached={attached}
                hasActions
                hasAttached
                hasSubject
                subject={subject}
                text={text}
                to={t("trade.workOrder.approval.toAgain", { name: name3, agency: agency2 })}
              />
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
        <RecordSection
          className="self-stretch"
          label={t("trade.workOrder.section.people")}
          content={
            <div className="flex flex-col gap-3 self-stretch">
              <PartyCard
                className="self-stretch"
                frame="card"
                detail={detail5}
                hasActions={false}
                hasDetail
                hasNote
                name={name4}
                note={note}
                partyRole={t("trade.workOrder.role.agency")}
              />
              <PartyCard
                className="self-stretch"
                frame="card"
                actions={
                  <Button className="h-11 min-w-11" variant="outline" size="touch" {...callPress}>
                    {t("trade.workOrder.call")}
                  </Button>
                }
                detail={detail6}
                hasActions
                hasDetail
                hasNote={false}
                name={name5}
                partyRole={t("trade.workOrder.role.propertyManager")}
              />
              <PartyCard
                className="self-stretch"
                frame="card"
                actions={
                  <Button className="h-11 min-w-11" variant="outline" size="touch" {...callPress2}>
                    {t("trade.workOrder.call")}
                  </Button>
                }
                detail={detail7}
                hasActions
                hasDetail
                hasNote
                name={name6}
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
                name={name7}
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
                name={name8}
                note={note4}
                partyRole={t("trade.workOrder.role.property")}
              />
            </div>
          }
        />
      </div>
      <RecordLayout
        className="desk:h-auto self-stretch max-md:hidden"
        main={
          <div className="flex flex-col gap-6 self-stretch">
            <Alert className="self-stretch" variant="default">
              <CircleAlertIcon />
              <AlertTitle>{t("trade.workOrder.alert.overLimit")}</AlertTitle>
              <AlertDescription>
                {t("trade.workOrder.alert.overLimit.description", {
                  amount: formatMinor(amount, currency),
                  agency,
                  limit: formatMinor(limit, currency, { digits: 0 }),
                  name,
                  day: formatDay(day, { weekday: "short", year: false }),
                })}
              </AlertDescription>
            </Alert>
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
                    limit={formatMinor(limit2, currency, { digits: 0 })}
                    limitLabel={t("trade.workOrder.limit.spendingLimit")}
                    message={message}
                  />
                  <TimelineEntry
                    className="self-stretch"
                    kind="default"
                    body={body}
                    hasBody
                    meta={meta}
                    what={what}
                  />
                  <MessageDraft
                    className="self-stretch"
                    actions={
                      <Button className="h-9" variant="default" size="default" {...emailAgainPress}>
                        {t("trade.workOrder.approval.emailAgain", { name: name2 })}
                      </Button>
                    }
                    attached={attached}
                    hasActions
                    hasAttached
                    hasSubject
                    subject={subject}
                    text={text}
                    to={t("trade.workOrder.approval.toAgain", { name: name3, agency: agency2 })}
                  />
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
              name={name4}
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
              name={name5}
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
              name={name6}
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
              name={name7}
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
              name={name8}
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
    </div>
  );
}
