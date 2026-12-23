import { formatDay, formatDayTime, formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { AtWidth } from "@composable-os/ui/components/at-width";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldDescription, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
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
import { Textarea } from "@composable-os/ui/components/textarea";
import { TimelineEntry } from "@composable-os/ui/components/timeline";
import { EllipsisIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { History } from "../../../../packs/jobs/blocks/jobs-parts/history";
import { WorkOrderSteps } from "../../../../packs/jobs/blocks/jobs-parts/work-order-steps";
import { WorkOrderStepsPhone } from "../../../../packs/jobs/blocks/jobs-parts/work-order-steps-phone";

export interface WorkOrderViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
}

export interface WorkOrderViewWorkRow2 {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface WorkOrderViewRecordTab {
  id: string;
  label: string;
  countValue?: ComponentProps<typeof RecordTab>["count"];
  active: boolean;
  hasCount: boolean;
}

export interface WorkOrderViewTimelineEntry {
  id: string;
  body?: string;
  meta: string;
  what: string;
  hasBody: boolean;
}

export interface WorkOrderViewProps {
  askOver?: boolean;
  approved?: boolean;
  history?: boolean;
  detail: string;
  detail2: string;
  detail3: string;
  detail4: string;
  cost: number;
  currency: string;
  diff: number;
  limit: number;
  message: string;
  body: string;
  meta: string;
  what: string;
  name: string;
  emailAgainPress?: Partial<ComponentProps<typeof Button>>;
  attached: string;
  subject: string;
  text: string;
  name2: string;
  agency: string;
  label: string;
  fromPropertyManager: string;
  label2: string;
  whatTechnicianFound: string;
  title: string;
  workRows: WorkOrderViewWorkRow[];
  count: number;
  workRows2: WorkOrderViewWorkRow2[];
  count2: number;
  detail5: string;
  name3: string;
  note: string;
  callPress?: Partial<ComponentProps<typeof Button>>;
  detail6: string;
  name4: string;
  callPress2?: Partial<ComponentProps<typeof Button>>;
  detail7: string;
  name5: string;
  note2: string;
  detail8: string;
  name6: string;
  note3: string;
  detail9: string;
  name7: string;
  note4: string;
  morePress?: Partial<ComponentProps<typeof Button>>;
  subtitle: string;
  title4: string;
  recordTabs: WorkOrderViewRecordTab[];
  subtitle2: string;
  askToGoOverPress?: Partial<ComponentProps<typeof Button>>;
  value: number;
  amountInput?: Partial<ComponentProps<typeof Input>>;
  limit2: number;
  person: string;
  amount: number;
  whatToTellTheProperty: string;
  messageTextarea?: Partial<ComponentProps<typeof Textarea>>;
  description: string;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  sendPress?: Partial<ComponentProps<typeof Button>>;
  when: string;
  timeZone: string | null;
  detail10: string;
  bookVisitPress?: Partial<ComponentProps<typeof Button>>;
  timelineEntries: WorkOrderViewTimelineEntry[];
  recordHeaderBackHref?: ComponentProps<typeof RecordHeader>["backHref"];
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
  dialogOnOpenChange?: ComponentProps<typeof Dialog>["onOpenChange"];
}

export function WorkOrderView({
  askOver = false,
  approved = false,
  history = false,
  detail,
  detail2,
  detail3,
  detail4,
  cost,
  currency,
  diff,
  limit,
  message,
  body,
  meta,
  what,
  name,
  emailAgainPress,
  attached,
  subject,
  text,
  name2,
  agency,
  label,
  fromPropertyManager,
  label2,
  whatTechnicianFound,
  title,
  workRows,
  count,
  workRows2,
  count2,
  detail5,
  name3,
  note,
  callPress,
  detail6,
  name4,
  callPress2,
  detail7,
  name5,
  note2,
  detail8,
  name6,
  note3,
  detail9,
  name7,
  note4,
  morePress,
  subtitle,
  title4,
  recordTabs,
  subtitle2,
  askToGoOverPress,
  value,
  amountInput,
  limit2,
  person,
  amount,
  whatToTellTheProperty,
  messageTextarea,
  description,
  cancelPress,
  sendPress,
  when,
  timeZone,
  detail10,
  bookVisitPress,
  timelineEntries,
  recordHeaderBackHref,
  itemSheetOnOpenChange,
  dialogOnOpenChange,
}: WorkOrderViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        {!askOver && !approved && !history && (
          <RecordHeader
            className="self-stretch md:hidden md:hidden"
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
              <Button
                className="w-11 shrink-0 h-11"
                variant="outline"
                size="icon-touch"
                {...morePress}
              >
                <EllipsisIcon />
              </Button>
            }
            hasBanner={false}
          />
        )}
        {askOver && (
          <RecordHeader
            className="self-stretch md:hidden md:hidden"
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
              <>
                <Button
                  className="h-11 min-w-11"
                  variant="outline"
                  size="touch"
                  {...askToGoOverPress}
                >
                  {t("trade.workOrder.action.askToGoOver")}
                </Button>
                <Button
                  className="w-11 shrink-0 h-11"
                  variant="outline"
                  size="icon-touch"
                  {...morePress}
                >
                  <EllipsisIcon />
                </Button>
              </>
            }
            hasBanner={false}
          />
        )}
        {history && (
          <RecordHeader
            className="self-stretch md:hidden md:hidden"
            avatar="square"
            hasAvatar={false}
            title={title}
            subtitle={subtitle2}
            backLabel={t("trade.workOrder.back")}
            back
            backHref={recordHeaderBackHref}
            hasSubtitle
            hasBadge={false}
            actions={
              <Button
                className="w-11 shrink-0 h-11"
                variant="outline"
                size="icon-touch"
                {...morePress}
              >
                <EllipsisIcon />
              </Button>
            }
            hasBanner={false}
          />
        )}
      </>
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
        {!history && (
          <WorkOrderStepsPhone
            className="self-stretch *:self-stretch w-auto md:hidden"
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
        )}
        <>
          {!askOver && !approved && !history && (
            <RecordSection
              className="self-stretch md:hidden"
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
                        {t("trade.workOrder.approval.emailAgain", { name })}
                      </Button>
                    }
                    attached={attached}
                    hasActions
                    hasAttached
                    hasSubject
                    subject={subject}
                    text={text}
                    to={t("trade.workOrder.approval.toAgain", { name: name2, agency })}
                  />
                </div>
              }
            />
          )}
          {askOver && (
            <RecordSection
              className="self-stretch md:hidden"
              label={t("trade.workOrder.section.spendingLimit")}
              content={
                <div className="flex flex-col gap-3 self-stretch">
                  <SpendingLimit
                    className="self-stretch"
                    state="over"
                    cost={formatMinor(cost, currency, { digits: 0 })}
                    costLabel={t("trade.workOrder.limit.quotedToFix")}
                    diff={formatMinor(diff, currency, { digits: 0 })}
                    diffLabel={t("trade.workOrder.limit.overBy")}
                    hasDiff
                    hasMessage
                    limit={formatMinor(limit, currency, { digits: 0 })}
                    limitLabel={t("trade.workOrder.limit.spendingLimit")}
                    message={message}
                  />
                </div>
              }
            />
          )}
          {history && (
            <RecordSection
              className="self-stretch md:hidden"
              label={t("trade.workOrder.section.history")}
              content={
                <div className="flex flex-col gap-3 self-stretch">
                  <History
                    className="self-stretch *:self-stretch w-auto"
                    content={timelineEntries.map((timelineEntry) => (
                      <TimelineEntry
                        key={timelineEntry.id}
                        className="self-stretch"
                        kind="default"
                        body={timelineEntry.body}
                        hasBody={timelineEntry.hasBody}
                        meta={timelineEntry.meta}
                        what={timelineEntry.what}
                      />
                    ))}
                  />
                </div>
              }
            />
          )}
        </>
        {!history && (
          <RecordSection
            className="self-stretch md:hidden"
            label={t("trade.workOrder.section.whatIsWrong")}
            content={
              <div className="flex flex-col gap-3 self-stretch">
                <DetailItem className="self-stretch" label={label} value={fromPropertyManager} />
                <DetailItem className="self-stretch" label={label2} value={whatTechnicianFound} />
              </div>
            }
          />
        )}
        {!history && (
          <QueueGroup
            className="self-stretch md:hidden"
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
        )}
        {!history && (
          <QueueGroup
            className="self-stretch md:hidden"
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
        )}
        {!history && (
          <>
            {!askOver && (
              <RecordSection
                className="self-stretch md:hidden md:hidden"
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
                      name={name3}
                      note={note}
                      partyRole={t("trade.workOrder.role.agency")}
                    />
                    <PartyCard
                      className="self-stretch"
                      frame="card"
                      actions={
                        <Button
                          className="h-11 min-w-11"
                          variant="outline"
                          size="touch"
                          {...callPress}
                        >
                          {t("trade.workOrder.call")}
                        </Button>
                      }
                      detail={detail6}
                      hasActions
                      hasDetail
                      hasNote={false}
                      name={name4}
                      partyRole={t("trade.workOrder.role.propertyManager")}
                    />
                    <PartyCard
                      className="self-stretch"
                      frame="card"
                      actions={
                        <Button
                          className="h-11 min-w-11"
                          variant="outline"
                          size="touch"
                          {...callPress2}
                        >
                          {t("trade.workOrder.call")}
                        </Button>
                      }
                      detail={detail7}
                      hasActions
                      hasDetail
                      hasNote
                      name={name5}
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
                      name={name6}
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
                      name={name7}
                      note={note4}
                      partyRole={t("trade.workOrder.role.property")}
                    />
                  </div>
                }
              />
            )}
            {askOver && (
              <RecordSection
                className="self-stretch md:hidden md:hidden"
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
                      name={name}
                      note={note}
                      partyRole={t("trade.workOrder.role.agency")}
                    />
                    <PartyCard
                      className="self-stretch"
                      frame="card"
                      actions={
                        <Button
                          className="h-11 min-w-11"
                          variant="outline"
                          size="touch"
                          {...callPress}
                        >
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
                        <Button
                          className="h-11 min-w-11"
                          variant="outline"
                          size="touch"
                          {...callPress2}
                        >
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
              />
            )}
          </>
        )}
      </div>
      {askOver && (
        <AtWidth phone>
          <ItemSheet
            open
            onOpenChange={itemSheetOnOpenChange}
            title={t("trade.workOrder.ask.title", { name: name6 })}
            description={description}
            footer={
              <>
                <Button
                  className="h-11 self-stretch w-auto"
                  variant="default"
                  size="touch"
                  {...sendPress}
                >
                  {t("trade.workOrder.ask.send")}
                </Button>
                <Button
                  className="h-11 self-stretch w-auto"
                  variant="outline"
                  size="touch"
                  {...cancelPress}
                >
                  {t("trade.common.cancel")}
                </Button>
              </>
            }
          >
            {
              <div className="flex flex-col gap-3 self-stretch">
                <Field className="self-stretch gap-1.5" orientation="vertical">
                  {
                    <>
                      <FieldLabel>{t("trade.workOrder.ask.amount")}</FieldLabel>
                      <Input
                        className="h-11 self-stretch"
                        defaultValue={formatMinor(value, currency)}
                        {...amountInput}
                      />
                      <FieldDescription className="self-stretch">
                        {t("trade.workOrder.overLimit", {
                          limit: formatMinor(limit2, currency, { digits: 0 }),
                          person,
                          amount: formatMinor(amount, currency),
                        })}
                      </FieldDescription>
                    </>
                  }
                </Field>
                <Field className="self-stretch gap-1.5" orientation="vertical">
                  {
                    <>
                      <FieldLabel>{t("trade.workOrder.ask.message")}</FieldLabel>
                      <Textarea
                        className="self-stretch"
                        defaultValue={whatToTellTheProperty}
                        {...messageTextarea}
                      />
                    </>
                  }
                </Field>
              </div>
            }
          </ItemSheet>
        </AtWidth>
      )}
      <>
        {!askOver && !approved && !history && (
          <RecordLayout
            className="desk:h-auto self-stretch max-md:hidden max-md:hidden"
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
                            className="h-9"
                            variant="default"
                            size="default"
                            {...emailAgainPress}
                          >
                            {t("trade.workOrder.approval.emailAgain", { name })}
                          </Button>
                        }
                        attached={attached}
                        hasActions
                        hasAttached
                        hasSubject
                        subject={subject}
                        text={text}
                        to={t("trade.workOrder.approval.toAgain", { name: name2, agency })}
                      />
                    </div>
                  }
                />
                <RecordSection
                  className="self-stretch"
                  label={t("trade.workOrder.section.whatIsWrong")}
                  content={
                    <div className="flex flex-col gap-3 self-stretch">
                      <DetailItem
                        className="self-stretch"
                        label={label}
                        value={fromPropertyManager}
                      />
                      <DetailItem
                        className="self-stretch"
                        label={label2}
                        value={whatTechnicianFound}
                      />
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
                  name={name3}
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
                  name={name4}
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
                  name={name5}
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
                  name={name6}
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
                  name={name7}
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
        )}
        {askOver && (
          <RecordLayout
            className="desk:h-auto self-stretch max-md:hidden max-md:hidden"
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
                        state="over"
                        cost={formatMinor(cost, currency, { digits: 0 })}
                        costLabel={t("trade.workOrder.limit.quotedToFix")}
                        diff={formatMinor(diff, currency, { digits: 0 })}
                        diffLabel={t("trade.workOrder.limit.overBy")}
                        hasDiff
                        hasMessage
                        limit={formatMinor(limit, currency, { digits: 0 })}
                        limitLabel={t("trade.workOrder.limit.spendingLimit")}
                        message={message}
                      />
                    </div>
                  }
                />
                <RecordSection
                  className="self-stretch"
                  label={t("trade.workOrder.section.whatIsWrong")}
                  content={
                    <div className="flex flex-col gap-3 self-stretch">
                      <DetailItem
                        className="self-stretch"
                        label={label}
                        value={fromPropertyManager}
                      />
                      <DetailItem
                        className="self-stretch"
                        label={label2}
                        value={whatTechnicianFound}
                      />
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
                  <>
                    <Button className="h-8" variant="outline" size="sm" {...askToGoOverPress}>
                      {t("trade.workOrder.action.askToGoOver")}
                    </Button>
                    <Button
                      className="w-8 shrink-0 h-8"
                      variant="outline"
                      size="icon"
                      {...morePress}
                    >
                      <EllipsisIcon />
                    </Button>
                  </>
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
        )}
        {approved && (
          <RecordLayout
            className="desk:h-auto self-stretch max-md:hidden max-md:hidden"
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
                        state="done"
                        detail={detail4}
                        hasDetail
                        label={t("trade.workOrder.step.costApproved")}
                      />
                      <StatusStep
                        className="min-w-0 flex-1"
                        state="now"
                        detail={detail5}
                        hasDetail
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
                        state="approved"
                        cost={formatMinor(cost, currency, { digits: 0 })}
                        costLabel={t("trade.workOrder.limit.quotedToFix")}
                        diff={formatMinor(diff, currency, { digits: 0 })}
                        diffLabel={t("trade.workOrder.limit.leftToSpend")}
                        hasDiff
                        hasMessage
                        limit={formatMinor(limit, currency, { digits: 0 })}
                        limitLabel={t("trade.workOrder.limit.approvedByTheAgency")}
                        message={t("trade.workOrder.limit.approved", {
                          person,
                          amount: formatMinor(amount, currency),
                          when: formatDayTime(when, {
                            weekday: "short",
                            year: false,
                            zone: timeZone,
                          }),
                        })}
                      />
                    </div>
                  }
                />
                <RecordSection
                  className="self-stretch"
                  label={t("trade.workOrder.section.whatIsWrong")}
                  content={
                    <div className="flex flex-col gap-3 self-stretch">
                      <DetailItem
                        className="self-stretch"
                        label={label}
                        value={fromPropertyManager}
                      />
                      <DetailItem
                        className="self-stretch"
                        label={label2}
                        value={whatTechnicianFound}
                      />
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
                  detail={detail6}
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
                  detail={detail7}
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
                  detail={detail8}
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
                  detail={detail9}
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
                  detail={detail10}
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
                  <Badge variant="secondary">
                    {t("trade.workOrder.state.approvedVisitToBook")}
                  </Badge>
                }
                actions={
                  <>
                    <Button className="h-8" variant="default" size="sm" {...bookVisitPress}>
                      {t("trade.workOrder.action.bookVisit")}
                    </Button>
                    <Button
                      className="w-8 shrink-0 h-8"
                      variant="outline"
                      size="icon"
                      {...morePress}
                    >
                      <EllipsisIcon />
                    </Button>
                  </>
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
        )}
        {history && (
          <RecordLayout
            className="desk:h-auto self-stretch max-md:hidden max-md:hidden"
            main={
              <div className="flex flex-col gap-6 self-stretch">
                <RecordSection
                  className="self-stretch"
                  label={t("trade.workOrder.section.history")}
                  content={
                    <div className="flex flex-col gap-3 self-stretch">
                      <History
                        className="self-stretch *:self-stretch w-auto"
                        content={timelineEntries.map((timelineEntry) => (
                          <TimelineEntry
                            key={timelineEntry.id}
                            className="self-stretch"
                            kind="default"
                            body={timelineEntry.body}
                            hasBody={timelineEntry.hasBody}
                            meta={timelineEntry.meta}
                            what={timelineEntry.what}
                          />
                        ))}
                      />
                    </div>
                  }
                />
              </div>
            }
            side={
              <div className="flex flex-col gap-3 self-stretch">
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  detail={detail3}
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
                  detail={detail4}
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
                  detail={detail5}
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
                  detail={detail6}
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
                  detail={detail7}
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
                title={title}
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
        )}
      </>
      {askOver && (
        <AtWidth phone={false}>
          <Dialog open onOpenChange={dialogOnOpenChange}>
            <DialogContent size="default" showCloseButton>
              <DialogHeader>
                <DialogTitle>{t("trade.workOrder.ask.title", { name: name6 })}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
              </DialogHeader>
              {
                <div className="flex flex-col gap-3 self-stretch">
                  <Field className="self-stretch gap-1.5" orientation="vertical">
                    {
                      <>
                        <FieldLabel>{t("trade.workOrder.ask.amount")}</FieldLabel>
                        <Input
                          className="h-9 self-stretch"
                          defaultValue={formatMinor(value, currency)}
                          {...amountInput}
                        />
                        <FieldDescription className="self-stretch">
                          {t("trade.workOrder.overLimit", {
                            limit: formatMinor(limit2, currency, { digits: 0 }),
                            person,
                            amount: formatMinor(amount, currency),
                          })}
                        </FieldDescription>
                      </>
                    }
                  </Field>
                  <Field className="self-stretch gap-1.5" orientation="vertical">
                    {
                      <>
                        <FieldLabel>{t("trade.workOrder.ask.message")}</FieldLabel>
                        <Textarea
                          className="self-stretch"
                          defaultValue={whatToTellTheProperty}
                          {...messageTextarea}
                        />
                      </>
                    }
                  </Field>
                </div>
              }
              <DialogFooter>
                {
                  <>
                    <Button className="h-9" variant="outline" size="default" {...cancelPress}>
                      {t("trade.common.cancel")}
                    </Button>
                    <Button className="h-9" variant="default" size="default" {...sendPress}>
                      {t("trade.workOrder.ask.send")}
                    </Button>
                  </>
                }
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </AtWidth>
      )}
    </div>
  );
}
