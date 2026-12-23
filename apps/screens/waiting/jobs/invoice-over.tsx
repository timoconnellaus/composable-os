import { formatDay, formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { PaneActions } from "@composable-os/ui/components/list-and-item";
import { MessageDraft } from "@composable-os/ui/components/messages";
import { MoneyLine, Paper, PaperText } from "@composable-os/ui/components/paper";
import {
  DetailItem,
  RecordHeader,
  RecordTab,
  RecordTabsBar,
} from "@composable-os/ui/components/record";
import { Separator } from "@composable-os/ui/components/separator";
import { SpendingLimit } from "@composable-os/ui/components/spending-limit";
import { Tabs, TabsList } from "@composable-os/ui/components/tabs";
import { TimelineEntry } from "@composable-os/ui/components/timeline";
import { EllipsisIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { InvoiceLines } from "../../../../packs/jobs/blocks/jobs-parts/invoice-lines";
import { InvoiceParty } from "../../../../packs/jobs/blocks/jobs-parts/invoice-party";
import { InvoicePartyPhone } from "../../../../packs/jobs/blocks/jobs-parts/invoice-party-phone";
import { Letterhead } from "../../../../packs/jobs/blocks/jobs-parts/letterhead";

export interface InvoiceOverViewRecordTab {
  id: string;
  label: string;
  countValue?: ComponentProps<typeof RecordTab>["count"];
  active: boolean;
  hasCount: boolean;
}

export interface InvoiceOverViewTimelineEntry {
  id: string;
  meta: string;
  what: string;
}

export interface InvoiceOverViewMoneyLine {
  id: string;
  amount: number;
  detail?: string;
  what: string;
  kind: NonNullable<ComponentProps<typeof MoneyLine>["kind"]>;
}

export interface InvoiceOverViewPaperText {
  id: string;
  text: string;
  kind: NonNullable<ComponentProps<typeof PaperText>["kind"]>;
}

export interface InvoiceOverViewProps {
  approved?: boolean;
  morePress?: Partial<ComponentProps<typeof Button>>;
  subtitle: string;
  title: string;
  recordTabs: InvoiceOverViewRecordTab[];
  cost: number;
  currency: string;
  diff: number;
  limit: number;
  amount: number;
  person: string;
  meta: string;
  what: string;
  name: string;
  sendPress?: Partial<ComponentProps<typeof Button>>;
  attached: string;
  subject: string;
  text: string;
  name2: string;
  agency: string;
  timelineEntries: InvoiceOverViewTimelineEntry[];
  from: string;
  fromLines: string;
  number: string;
  billTo: string;
  agencysWorkOrder: string;
  property: string;
  workDone: string;
  moneyLines: InvoiceOverViewMoneyLine[];
  due: string;
  days: number;
  business: string;
  bsb: string;
  account: string;
  number2: string;
  subtitle2: string;
  day: string;
  limit2: number;
  emailTo: string;
  changePress?: Partial<ComponentProps<typeof Button>>;
  paperTexts: InvoiceOverViewPaperText[];
  recordHeaderBackHref?: ComponentProps<typeof RecordHeader>["backHref"];
}

export function InvoiceOverView({
  approved = false,
  morePress,
  subtitle,
  title,
  recordTabs,
  cost,
  currency,
  diff,
  limit,
  amount,
  person,
  meta,
  what,
  name,
  sendPress,
  attached,
  subject,
  text,
  name2,
  agency,
  timelineEntries,
  from,
  fromLines,
  number,
  billTo,
  agencysWorkOrder,
  property,
  workDone,
  moneyLines,
  due,
  days,
  business,
  bsb,
  account,
  number2,
  subtitle2,
  day,
  limit2,
  emailTo,
  changePress,
  paperTexts,
  recordHeaderBackHref,
}: InvoiceOverViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        {!approved && (
          <RecordHeader
            className="self-stretch max-md:hidden"
            avatar="square"
            hasAvatar={false}
            title={title}
            subtitle={subtitle}
            backLabel={t("trade.invoice.back.workOrders")}
            back
            backHref={recordHeaderBackHref}
            hasSubtitle
            hasBadge
            badge={
              <Badge variant="secondary">{t("trade.invoice.state.invoiceOverApproved")}</Badge>
            }
            actions={
              <Button className="w-9 shrink-0 h-9" variant="outline" size="icon" {...morePress}>
                <EllipsisIcon />
              </Button>
            }
            hasBanner={false}
          />
        )}
        <RecordHeader
          className="self-stretch md:hidden"
          avatar="square"
          hasAvatar={false}
          title={title}
          subtitle={subtitle2}
          backLabel={t("trade.invoice.back.workOrders")}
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
        {approved && (
          <RecordHeader
            className="self-stretch max-md:hidden"
            avatar="square"
            hasAvatar={false}
            title={title}
            subtitle={subtitle}
            backLabel={t("trade.invoice.back.workOrders")}
            back
            backHref={recordHeaderBackHref}
            hasSubtitle
            hasBadge
            badge={<Badge variant="secondary">{t("trade.invoice.state.invoiceToSend")}</Badge>}
            actions={
              <Button className="w-9 shrink-0 h-9" variant="outline" size="icon" {...morePress}>
                <EllipsisIcon />
              </Button>
            }
            hasBanner={false}
          />
        )}
      </>
      <>
        <RecordTabsBar
          className="self-stretch px-6 max-md:hidden"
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
      </>
      <Separator className="h-px self-stretch" orientation="horizontal" />
      <div className="flex flex-col gap-6 md:px-6 md:pt-5 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-4 max-md:pb-6">
        <div className="flex md:gap-8 items-start self-stretch max-md:flex-col max-md:gap-6">
          <div className="flex flex-col gap-4 items-start md:w-98 md:shrink-0 max-md:self-stretch">
            <>
              {!approved && (
                <SpendingLimit
                  className="self-stretch"
                  state="over"
                  cost={formatMinor(cost, currency, { digits: 0 })}
                  costLabel={t("trade.invoice.limit.invoiceTotal")}
                  diff={formatMinor(diff, currency, { digits: 0 })}
                  diffLabel={t("trade.invoice.limit.overBy")}
                  hasDiff
                  hasMessage
                  limit={formatMinor(limit, currency, { digits: 0 })}
                  limitLabel={t("trade.invoice.limit.approvedByTheAgency")}
                  message={t("trade.invoice.limit.overApproved", {
                    amount: formatMinor(amount, currency),
                    person,
                  })}
                />
              )}
              {approved && (
                <SpendingLimit
                  className="self-stretch max-md:hidden"
                  state="approved"
                  cost={formatMinor(cost, currency, { digits: 0 })}
                  costLabel={t("trade.invoice.limit.invoiceTotal")}
                  diff={formatMinor(diff, currency, { digits: 0 })}
                  diffLabel={t("trade.invoice.limit.leftToSpend")}
                  hasDiff
                  hasMessage
                  limit={formatMinor(limit, currency, { digits: 0 })}
                  limitLabel={t("trade.invoice.limit.approvedByTheAgency")}
                  message={t("trade.invoice.limit.approvedOverLimit", {
                    person,
                    amount: formatMinor(amount, currency),
                    day: formatDay(day, { weekday: "short", year: false }),
                    limit: formatMinor(limit2, currency, { digits: 0 }),
                  })}
                />
              )}
            </>
            {approved && (
              <TimelineEntry
                className="self-stretch max-md:hidden"
                kind="default"
                hasBody={false}
                meta={meta}
                what={what}
              />
            )}
            {approved && (
              <DetailItem
                className="self-stretch max-md:hidden"
                label={t("trade.invoice.detail.emailTo")}
                value={emailTo}
              />
            )}
            {approved && (
              <PaneActions
                className="self-stretch max-md:hidden"
                layout="stacked"
                content={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      {...sendPress}
                    >
                      {t("trade.invoice.send", { agency })}
                    </Button>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="outline"
                      size="default"
                      {...changePress}
                    >
                      {t("trade.invoice.change")}
                    </Button>
                  </>
                }
              />
            )}
            {!approved &&
              timelineEntries.map((timelineEntry) => (
                <TimelineEntry
                  key={timelineEntry.id}
                  className="self-stretch"
                  kind="default"
                  hasBody={false}
                  meta={timelineEntry.meta}
                  what={timelineEntry.what}
                />
              ))}
            {!approved && (
              <>
                <MessageDraft
                  className="self-stretch max-md:hidden"
                  actions={
                    <Button className="h-9" variant="default" size="default" {...sendPress}>
                      {t("trade.invoice.over.send", { name })}
                    </Button>
                  }
                  attached={attached}
                  hasActions
                  hasAttached
                  hasSubject
                  subject={subject}
                  text={text}
                  to={t("trade.invoice.over.to", { name: name2, agency })}
                />
                <MessageDraft
                  className="self-stretch md:hidden"
                  actions={
                    <Button
                      className="h-11 self-stretch min-w-11 w-auto"
                      variant="default"
                      size="touch"
                      {...sendPress}
                    >
                      {t("trade.invoice.over.send", { name })}
                    </Button>
                  }
                  attached={attached}
                  hasActions
                  hasAttached
                  hasSubject
                  subject={subject}
                  text={text}
                  to={t("trade.invoice.over.to", { name: name2, agency })}
                />
              </>
            )}
          </div>
          <div className="flex flex-col gap-4 items-start md:min-w-0 md:flex-1 max-md:self-stretch">
            <>
              {!approved && (
                <Paper
                  className="self-stretch max-md:hidden"
                  content={
                    <>
                      <Letterhead
                        className="self-stretch"
                        from={from}
                        fromLines={fromLines}
                        number={number}
                      />
                      <InvoiceParty
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={
                          <>
                            <DetailItem
                              className="min-w-0 flex-1"
                              label={t("trade.invoice.paper.billTo")}
                              value={billTo}
                            />
                            <DetailItem
                              className="min-w-0 flex-1"
                              label={t("trade.invoice.paper.agencysWorkOrder")}
                              value={agencysWorkOrder}
                            />
                          </>
                        }
                      />
                      <InvoiceParty
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={
                          <>
                            <DetailItem
                              className="min-w-0 flex-1"
                              label={t("trade.invoice.paper.property")}
                              value={property}
                            />
                            <DetailItem
                              className="min-w-0 flex-1"
                              label={t("trade.invoice.paper.workDone")}
                              value={workDone}
                            />
                          </>
                        }
                      />
                      <InvoiceLines
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={moneyLines.map((moneyLine) => (
                          <MoneyLine
                            key={moneyLine.id}
                            className="self-stretch"
                            kind={moneyLine.kind}
                            amount={formatMinor(moneyLine.amount, currency)}
                            detail={moneyLine.detail}
                            hasDetail
                            what={moneyLine.what}
                          />
                        ))}
                      />
                      <PaperText
                        className="self-stretch"
                        kind="muted"
                        text={t("trade.invoice.paper.payBy", {
                          due: formatDay(due, { month: "long" }),
                          days,
                          business,
                          bsb,
                          account,
                          number: number2,
                        })}
                      />
                    </>
                  }
                />
              )}
              <Paper
                className="self-stretch md:hidden"
                content={
                  <>
                    <Letterhead
                      className="self-stretch"
                      from={from}
                      fromLines={fromLines}
                      number={number}
                    />
                    <InvoicePartyPhone
                      className="desk:h-auto self-stretch *:self-stretch w-auto"
                      content={
                        <>
                          <DetailItem
                            className="self-stretch"
                            label={t("trade.invoice.paper.billTo")}
                            value={billTo}
                          />
                          <DetailItem
                            className="self-stretch"
                            label={t("trade.invoice.paper.agencysWorkOrder")}
                            value={agencysWorkOrder}
                          />
                        </>
                      }
                    />
                    <InvoicePartyPhone
                      className="desk:h-auto self-stretch *:self-stretch w-auto"
                      content={
                        <>
                          <DetailItem
                            className="self-stretch"
                            label={t("trade.invoice.paper.property")}
                            value={property}
                          />
                          <DetailItem
                            className="self-stretch"
                            label={t("trade.invoice.paper.workDone")}
                            value={workDone}
                          />
                        </>
                      }
                    />
                    <InvoiceLines
                      className="desk:h-auto self-stretch *:self-stretch w-auto"
                      content={moneyLines.map((moneyLine) => (
                        <MoneyLine
                          key={moneyLine.id}
                          className="self-stretch"
                          kind={moneyLine.kind}
                          amount={formatMinor(moneyLine.amount, currency)}
                          detail={moneyLine.detail}
                          hasDetail
                          what={moneyLine.what}
                        />
                      ))}
                    />
                    <PaperText
                      className="self-stretch"
                      kind="muted"
                      text={t("trade.invoice.paper.payBy", {
                        due: formatDay(due, { month: "long" }),
                        days,
                        business,
                        bsb,
                        account,
                        number: number2,
                      })}
                    />
                  </>
                }
              />
              {approved && (
                <Paper
                  className="self-stretch max-md:hidden"
                  content={
                    <>
                      <Letterhead
                        className="self-stretch"
                        from={from}
                        fromLines={fromLines}
                        number={number}
                      />
                      <InvoiceParty
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={
                          <>
                            <DetailItem
                              className="min-w-0 flex-1"
                              label={t("trade.invoice.paper.billTo")}
                              value={billTo}
                            />
                            <DetailItem
                              className="min-w-0 flex-1"
                              label={t("trade.invoice.paper.agencysWorkOrder")}
                              value={agencysWorkOrder}
                            />
                          </>
                        }
                      />
                      <InvoiceParty
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={
                          <>
                            <DetailItem
                              className="min-w-0 flex-1"
                              label={t("trade.invoice.paper.property")}
                              value={property}
                            />
                            <DetailItem
                              className="min-w-0 flex-1"
                              label={t("trade.invoice.paper.workDone")}
                              value={workDone}
                            />
                          </>
                        }
                      />
                      <InvoiceLines
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={moneyLines.map((moneyLine) => (
                          <MoneyLine
                            key={moneyLine.id}
                            className="self-stretch"
                            kind={moneyLine.kind}
                            amount={formatMinor(moneyLine.amount, currency)}
                            detail={moneyLine.detail}
                            hasDetail
                            what={moneyLine.what}
                          />
                        ))}
                      />
                      {paperTexts.map((paperText) => (
                        <PaperText
                          key={paperText.id}
                          className="self-stretch"
                          kind={paperText.kind}
                          text={paperText.text}
                        />
                      ))}
                    </>
                  }
                />
              )}
            </>
          </div>
        </div>
      </div>
    </div>
  );
}
