import { formatDay, formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { AtWidth } from "@composable-os/ui/components/at-width";
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { ListAndItem } from "@composable-os/ui/components/list-and-item";
import { MessageDraft } from "@composable-os/ui/components/messages";
import { PageCount } from "@composable-os/ui/components/page-header";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import { MoneyLine, Paper, PaperText } from "@composable-os/ui/components/paper";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { DetailItem } from "@composable-os/ui/components/record";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { TimelineEntry } from "@composable-os/ui/components/timeline";
import type { ComponentProps, ReactNode } from "react";
import { InvoiceLines } from "../../../../packs/jobs/blocks/jobs-parts/invoice-lines";
import { InvoiceParty } from "../../../../packs/jobs/blocks/jobs-parts/invoice-party";
import { InvoicePartyPhone } from "../../../../packs/jobs/blocks/jobs-parts/invoice-party-phone";
import { Letterhead } from "../../../../packs/jobs/blocks/jobs-parts/letterhead";

export interface UnpaidInvoicesViewMoneyLine {
  id: string;
  amount: number;
  what: string;
  detail?: string;
  kind: NonNullable<ComponentProps<typeof MoneyLine>["kind"]>;
  hasDetail: boolean;
}

export interface UnpaidInvoicesViewTimelineEntry {
  id: string;
  meta: string;
  what: string;
}

export interface UnpaidInvoicesViewWorkRow {
  id: string;
  attention: string;
  fact3: string;
  line: string;
  title: string;
  state: NonNullable<ComponentProps<typeof WorkRow>["state"]>;
  divider: boolean;
}

export interface UnpaidInvoicesViewWorkRow2 {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface UnpaidInvoicesViewWorkRow3 {
  id: string;
  attention: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface UnpaidInvoicesViewWorkRow4 {
  id: string;
  fact3: string;
  line: string;
  title: string;
}

export interface UnpaidInvoicesViewProps {
  recordPayment?: boolean;
  recorded?: boolean;
  pageCount: ComponentProps<typeof PageCount>["value"];
  number: string;
  name: string;
  agency: string;
  invoiceTo: string;
  from: string;
  fromLines: string;
  number2: string;
  billTo: string;
  agencysWorkOrder: string;
  property: string;
  workDone: string;
  currency: string;
  moneyLines: UnpaidInvoicesViewMoneyLine[];
  due: string;
  days: number;
  business: string;
  bsb: string;
  account: string;
  number3: string;
  recordPaymentPress?: Partial<ComponentProps<typeof Button>>;
  agency2: string;
  sendPress?: Partial<ComponentProps<typeof Button>>;
  attached: string;
  subject: string;
  text: string;
  nth: string;
  agency3: string;
  name2: string;
  timelineEntries: UnpaidInvoicesViewTimelineEntry[];
  title: string;
  workRows: UnpaidInvoicesViewWorkRow[];
  count: number;
  workRows2: UnpaidInvoicesViewWorkRow2[];
  count2: number;
  description: string;
  value: number;
  amountInput?: Partial<ComponentProps<typeof Input>>;
  value2: string;
  dateSelect?: Partial<ComponentProps<typeof Select>>;
  howItWasPaid: string;
  howSelect?: Partial<ComponentProps<typeof Select>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  label: string;
  actionPress?: Partial<ComponentProps<typeof Button>>;
  number4: string;
  workRows3: UnpaidInvoicesViewWorkRow3[];
  workRows4: UnpaidInvoicesViewWorkRow4[];
  count3: number;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
  dateOptions?: ReactNode;
  howOptions?: ReactNode;
  dialogOnOpenChange?: ComponentProps<typeof Dialog>["onOpenChange"];
}

export function UnpaidInvoicesView({
  recordPayment = false,
  recorded = false,
  pageCount,
  number,
  name,
  agency,
  invoiceTo,
  from,
  fromLines,
  number2,
  billTo,
  agencysWorkOrder,
  property,
  workDone,
  currency,
  moneyLines,
  due,
  days,
  business,
  bsb,
  account,
  number3,
  recordPaymentPress,
  agency2,
  sendPress,
  attached,
  subject,
  text,
  nth,
  agency3,
  name2,
  timelineEntries,
  title,
  workRows,
  count,
  workRows2,
  count2,
  description,
  value,
  amountInput,
  value2,
  dateSelect,
  howItWasPaid,
  howSelect,
  cancelPress,
  label,
  actionPress,
  number4,
  workRows3,
  workRows4,
  count3,
  pageHeaderHref,
  dateOptions,
  howOptions,
  dialogOnOpenChange,
}: UnpaidInvoicesViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          title={t("trade.invoices.unpaid.title")}
          count={<PageCount value={pageCount} />}
        />
        <PageHeader
          className="self-stretch md:hidden"
          title={title}
          description={description}
          count={false}
          back={
            <PageBack href={pageHeaderHref}>
              <PageBackMark />
              {t("trade.invoice.back.unpaidInvoices")}
            </PageBack>
          }
        />
      </>
      <div className="flex flex-col gap-4 px-4 pt-4 pb-6 items-start self-stretch md:hidden">
        <div className="flex flex-col gap-4 p-4 items-start self-stretch bg-card border border-border rounded-md">
          <DetailItem
            className="self-stretch"
            label={t("trade.invoice.detail.invoiceTo", { number, name, agency })}
            value={invoiceTo}
          />
          {timelineEntries.map((timelineEntry) => (
            <TimelineEntry
              key={timelineEntry.id}
              className="self-stretch"
              kind="default"
              hasBody={false}
              meta={timelineEntry.meta}
              what={timelineEntry.what}
            />
          ))}
          <Paper
            className="self-stretch"
            content={
              <>
                <Letterhead
                  className="self-stretch"
                  from={from}
                  fromLines={fromLines}
                  number={number2}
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
                      hasDetail={moneyLine.hasDetail}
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
                    number: number3,
                  })}
                />
              </>
            }
          />
          <MessageDraft
            className="self-stretch"
            actions={
              <>
                <Button
                  className="h-11 self-stretch min-w-11 w-auto"
                  variant="default"
                  size="touch"
                  {...sendPress}
                >
                  {t("trade.invoice.remind.send", { agency: agency2 })}
                </Button>
                <Button
                  className="h-11 self-stretch min-w-11 w-auto"
                  variant="outline"
                  size="touch"
                  {...recordPaymentPress}
                >
                  {t("trade.invoice.recordPayment")}
                </Button>
              </>
            }
            attached={attached}
            hasActions
            hasAttached
            hasSubject
            subject={subject}
            text={text}
            to={t("trade.invoice.remind.to", { nth, agency: agency3, name: name2 })}
          />
        </div>
      </div>
      <div className="flex gap-6 px-6 pt-5 pb-8 items-start self-stretch max-md:hidden">
        <>
          {!recorded && (
            <ListAndItem
              className="min-w-0 flex-1 max-md:hidden"
              listWidth="wide"
              item={
                <>
                  <DetailItem
                    className="self-stretch"
                    label={t("trade.invoice.detail.invoiceTo", { number, name, agency })}
                    value={invoiceTo}
                  />
                  {timelineEntries.map((timelineEntry) => (
                    <TimelineEntry
                      key={timelineEntry.id}
                      className="self-stretch"
                      kind="default"
                      hasBody={false}
                      meta={timelineEntry.meta}
                      what={timelineEntry.what}
                    />
                  ))}
                  <Paper
                    className="self-stretch"
                    content={
                      <>
                        <Letterhead
                          className="self-stretch"
                          from={from}
                          fromLines={fromLines}
                          number={number2}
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
                              hasDetail={moneyLine.hasDetail}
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
                            number: number3,
                          })}
                        />
                      </>
                    }
                  />
                  <MessageDraft
                    className="self-stretch"
                    actions={
                      <>
                        <Button
                          className="h-9"
                          variant="outline"
                          size="default"
                          {...recordPaymentPress}
                        >
                          {t("trade.invoice.recordPayment")}
                        </Button>
                        <Button className="h-9" variant="default" size="default" {...sendPress}>
                          {t("trade.invoice.remind.send", { agency: agency2 })}
                        </Button>
                      </>
                    }
                    attached={attached}
                    hasActions
                    hasAttached
                    hasSubject
                    subject={subject}
                    text={text}
                    to={t("trade.invoice.remind.to", { nth, agency: agency3, name: name2 })}
                  />
                </>
              }
              list={
                <>
                  <QueueGroup
                    className="self-stretch"
                    tone="plain"
                    hasNote={false}
                    label={t("trade.invoices.group.overdue")}
                    rows={workRows.map((workRow) => (
                      <WorkRow
                        key={workRow.id}
                        className="self-stretch"
                        breakpoint="phone"
                        state={workRow.state}
                        attention={workRow.attention}
                        divider={workRow.divider}
                        fact3={workRow.fact3}
                        hasAction={false}
                        hasAttention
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
                    count={count}
                  />
                  <QueueGroup
                    className="self-stretch"
                    tone="plain"
                    hasNote={false}
                    label={t("trade.invoices.group.notDue")}
                    rows={workRows2.map((workRow) => (
                      <WorkRow
                        key={workRow.id}
                        className="self-stretch"
                        breakpoint="phone"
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
                </>
              }
            />
          )}
          {recorded && (
            <ListAndItem
              className="min-w-0 flex-1 max-md:hidden"
              listWidth="wide"
              item={
                <>
                  <DetailItem
                    className="self-stretch"
                    label={t("trade.invoice.detail.invoiceTo", { number, name, agency })}
                    value={invoiceTo}
                  />
                  {timelineEntries.map((timelineEntry) => (
                    <TimelineEntry
                      key={timelineEntry.id}
                      className="self-stretch"
                      kind="default"
                      hasBody={false}
                      meta={timelineEntry.meta}
                      what={timelineEntry.what}
                    />
                  ))}
                  <Paper
                    className="self-stretch"
                    content={
                      <>
                        <Letterhead
                          className="self-stretch"
                          from={from}
                          fromLines={fromLines}
                          number={number2}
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
                              hasDetail={moneyLine.hasDetail}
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
                            number: number3,
                          })}
                        />
                      </>
                    }
                  />
                </>
              }
              list={
                <>
                  <QueueGroup
                    className="self-stretch"
                    tone="plain"
                    hasNote={false}
                    label={t("trade.invoices.group.overdue")}
                    rows={workRows3.map((workRow) => (
                      <WorkRow
                        key={workRow.id}
                        className="self-stretch"
                        breakpoint="phone"
                        state="default"
                        attention={workRow.attention}
                        divider={workRow.divider}
                        fact3={workRow.fact3}
                        hasAction={false}
                        hasAttention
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
                    count={count}
                  />
                  <QueueGroup
                    className="self-stretch"
                    tone="plain"
                    hasNote={false}
                    label={t("trade.invoices.group.notDue")}
                    rows={workRows2.map((workRow) => (
                      <WorkRow
                        key={workRow.id}
                        className="self-stretch"
                        breakpoint="phone"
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
                  <QueueGroup
                    className="self-stretch"
                    tone="plain"
                    hasNote={false}
                    label={t("trade.invoices.group.paidToday")}
                    rows={workRows4.map((workRow) => (
                      <WorkRow
                        key={workRow.id}
                        className="self-stretch"
                        breakpoint="phone"
                        state="open"
                        divider={false}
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
                    count={count3}
                  />
                </>
              }
            />
          )}
        </>
      </div>
      {recorded && (
        <div className="contents max-md:hidden">
          {/* On the action that raises it: toast.success(t("trade.invoice.toast.paymentRecorded", { amount: formatMinor(amount7, currency), number: number4 }), { description: "", action: undoAction }) */}
        </div>
      )}
      {recordPayment && (
        <AtWidth phone={false}>
          <Dialog open onOpenChange={dialogOnOpenChange}>
            <DialogContent size="default" showCloseButton>
              <DialogHeader>
                <DialogTitle>{t("trade.invoice.payment.title", { number: number4 })}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
              </DialogHeader>
              {
                <div className="flex flex-col gap-3 self-stretch">
                  <div className="flex gap-3 items-start self-stretch">
                    <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.invoice.payment.amount")}</FieldLabel>
                          <Input
                            className="h-9 self-stretch"
                            defaultValue={formatMinor(value, currency)}
                            {...amountInput}
                          />
                        </>
                      }
                    </Field>
                    <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.invoice.payment.date")}</FieldLabel>
                          <Select
                            defaultValue={formatDay(value2, { weekday: "short" })}
                            {...dateSelect}
                          >
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {dateSelect?.value === undefined
                                  ? formatDay(value2, { weekday: "short" })
                                  : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{dateOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                  </div>
                  <Field className="self-stretch gap-1.5" orientation="vertical">
                    {
                      <>
                        <FieldLabel>{t("trade.invoice.payment.how")}</FieldLabel>
                        <Select defaultValue={howItWasPaid} {...howSelect}>
                          <SelectTrigger className="h-9 self-stretch" size="default">
                            <SelectValue>
                              {howSelect?.value === undefined ? howItWasPaid : undefined}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>{howOptions}</SelectContent>
                        </Select>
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
                    <Button className="h-9" variant="default" size="default" {...actionPress}>
                      {label}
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
