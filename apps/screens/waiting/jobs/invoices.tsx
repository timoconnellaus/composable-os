import { formatDay, formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { ListAndItem, PaneActions } from "@composable-os/ui/components/list-and-item";
import { PageCount } from "@composable-os/ui/components/page-header";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import { MoneyLine, Paper, PaperText } from "@composable-os/ui/components/paper";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { DetailItem } from "@composable-os/ui/components/record";
import { TimelineEntry } from "@composable-os/ui/components/timeline";
import { CircleAlertIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { InvoiceLines } from "../../../../packs/jobs/blocks/jobs-parts/invoice-lines";
import { InvoiceParty } from "../../../../packs/jobs/blocks/jobs-parts/invoice-party";
import { InvoicePartyPhone } from "../../../../packs/jobs/blocks/jobs-parts/invoice-party-phone";
import { Letterhead } from "../../../../packs/jobs/blocks/jobs-parts/letterhead";

export interface InvoicesViewMoneyLine {
  id: string;
  amount: number;
  what: string;
  detail?: string;
  kind: NonNullable<ComponentProps<typeof MoneyLine>["kind"]>;
  hasDetail: boolean;
}

export interface InvoicesViewWorkRow {
  id: string;
  fact3: string;
  line: string;
  title: string;
  state: NonNullable<ComponentProps<typeof WorkRow>["state"]>;
  divider: boolean;
}

export interface InvoicesViewWorkRow2 {
  id: string;
  fact3: string;
  line: string;
  title: string;
}

export interface InvoicesViewWorkRow3 {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface InvoicesViewWorkRow4 {
  id: string;
  fact3: string;
  line: string;
  label: string;
}

export interface InvoicesViewProps {
  noneOpen?: boolean;
  sent?: boolean;
  waitingReport?: boolean;
  one?: boolean;
  pageCount: ComponentProps<typeof PageCount>["value"];
  emailTo: string;
  workOrder: string;
  spendingLimit: string;
  from: string;
  fromLines: string;
  number: string;
  billTo: string;
  agencysWorkOrder: string;
  property: string;
  workDone: string;
  currency: string;
  what: string;
  moneyLines: InvoicesViewMoneyLine[];
  due: string;
  days: number;
  business: string;
  bsb: string;
  account: string;
  number2: string;
  changePress?: Partial<ComponentProps<typeof Button>>;
  agency: string;
  sendPress?: Partial<ComponentProps<typeof Button>>;
  title: string;
  workRows: InvoicesViewWorkRow[];
  count: number;
  workRows2: InvoicesViewWorkRow2[];
  count2: number;
  workRows3: InvoicesViewWorkRow3[];
  meta: string;
  workRows4: InvoicesViewWorkRow2[];
  count3: number;
  label: string;
  value: string;
  person: string;
  day: string;
  label2: string;
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  workRows5: InvoicesViewWorkRow4[];
  description: string;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
}

export function InvoicesView({
  noneOpen = false,
  sent = false,
  waitingReport = false,
  one = false,
  pageCount,
  emailTo,
  workOrder,
  spendingLimit,
  from,
  fromLines,
  number,
  billTo,
  agencysWorkOrder,
  property,
  workDone,
  currency,
  what,
  moneyLines,
  due,
  days,
  business,
  bsb,
  account,
  number2,
  changePress,
  agency,
  sendPress,
  title,
  workRows,
  count,
  workRows2,
  count2,
  workRows3,
  meta,
  workRows4,
  count3,
  label,
  value,
  person,
  day,
  label2,
  buttonPress,
  workRows5,
  description,
  pageHeaderHref,
}: InvoicesViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        {!one && (
          <PageHeader
            className="self-stretch"
            title={t("trade.invoices.toSend.title")}
            count={<PageCount value={pageCount} />}
          />
        )}
        {one && (
          <PageHeader
            className="self-stretch md:hidden"
            title={title}
            description={description}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {t("trade.invoice.back.invoicesToSend")}
              </PageBack>
            }
          />
        )}
      </>
      {one && (
        <div className="flex flex-col gap-4 px-4 pt-4 pb-6 items-start self-stretch md:hidden">
          <div className="flex flex-col gap-4 p-4 items-start self-stretch bg-card border border-border rounded-md">
            <DetailItem
              className="self-stretch"
              label={t("trade.invoice.detail.emailTo")}
              value={emailTo}
            />
            <DetailItem
              className="self-stretch"
              label={t("trade.invoice.detail.spendingLimit", { workOrder })}
              value={spendingLimit}
            />
            <Paper
              className="self-stretch"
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
                      number: number2,
                    })}
                  />
                </>
              }
            />
            <PaneActions
              className="self-stretch"
              layout="stacked"
              content={
                <>
                  <Button
                    className="h-11 self-stretch min-w-11 w-auto"
                    variant="default"
                    size="touch"
                    {...sendPress}
                  >
                    {t("trade.invoice.send", { agency })}
                  </Button>
                  <Button
                    className="h-11 self-stretch min-w-11 w-auto"
                    variant="outline"
                    size="touch"
                    {...changePress}
                  >
                    {t("trade.invoice.change")}
                  </Button>
                </>
              }
            />
          </div>
        </div>
      )}
      {!one && (
        <div className="flex flex-col gap-5 px-4 pt-4 pb-6 items-start self-stretch md:hidden">
          <QueueGroup
            className="self-stretch"
            tone="plain"
            hasNote={false}
            label={t("trade.invoices.group.ready")}
            rows={workRows3.map((workRow) => (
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
            count={count}
          />
          <QueueGroup
            className="self-stretch"
            tone="plain"
            hasNote={false}
            label={t("trade.invoices.group.waiting")}
            rows={workRows2.map((workRow) => (
              <WorkRow
                key={workRow.id}
                className="self-stretch"
                state="default"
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
            count={count2}
          />
        </div>
      )}
      <div className="flex gap-6 px-6 pt-5 pb-8 items-start self-stretch max-md:hidden">
        <>
          {!noneOpen && !sent && !waitingReport && !one && (
            <ListAndItem
              className="min-w-0 flex-1 max-md:hidden"
              listWidth="wide"
              item={
                <>
                  <DetailItem
                    className="self-stretch"
                    label={t("trade.invoice.detail.emailTo")}
                    value={emailTo}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={t("trade.invoice.detail.spendingLimit", { workOrder })}
                    value={spendingLimit}
                  />
                  <Paper
                    className="self-stretch"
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
                            number: number2,
                          })}
                        />
                      </>
                    }
                  />
                  <PaneActions
                    className="desk:h-auto self-stretch"
                    layout="row"
                    content={
                      <>
                        <Button className="h-9" variant="outline" size="default" {...changePress}>
                          {t("trade.invoice.change")}
                        </Button>
                        <Button className="h-9" variant="default" size="default" {...sendPress}>
                          {t("trade.invoice.send", { agency })}
                        </Button>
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
                    label={t("trade.invoices.group.ready")}
                    rows={workRows.map((workRow) => (
                      <WorkRow
                        key={workRow.id}
                        className="self-stretch"
                        breakpoint="phone"
                        state={workRow.state}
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
                    count={count}
                  />
                  <QueueGroup
                    className="self-stretch"
                    tone="plain"
                    hasNote={false}
                    label={t("trade.invoices.group.waiting")}
                    rows={workRows2.map((workRow) => (
                      <WorkRow
                        key={workRow.id}
                        className="self-stretch"
                        breakpoint="phone"
                        state="default"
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
                    count={count2}
                  />
                </>
              }
            />
          )}
          {noneOpen && (
            <ListAndItem
              className="min-w-0 flex-1 max-md:hidden"
              listWidth="full"
              list={
                <>
                  <QueueGroup
                    className="self-stretch"
                    tone="plain"
                    hasNote={false}
                    label={t("trade.invoices.group.ready")}
                    rows={workRows3.map((workRow) => (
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
                    count={count}
                  />
                  <QueueGroup
                    className="self-stretch"
                    tone="plain"
                    hasNote={false}
                    label={t("trade.invoices.group.waiting")}
                    rows={workRows2.map((workRow) => (
                      <WorkRow
                        key={workRow.id}
                        className="self-stretch"
                        breakpoint="phone"
                        state="default"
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
                    count={count2}
                  />
                </>
              }
            />
          )}
          {sent && (
            <ListAndItem
              className="min-w-0 flex-1 max-md:hidden"
              listWidth="wide"
              item={
                <>
                  <TimelineEntry
                    className="self-stretch"
                    kind="default"
                    hasBody={false}
                    meta={meta}
                    what={what}
                  />
                  <Paper
                    className="self-stretch"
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
                            number: number2,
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
                    label={t("trade.invoices.group.ready")}
                    rows={workRows3.map((workRow) => (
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
                    count={count}
                  />
                  <QueueGroup
                    className="self-stretch"
                    tone="plain"
                    hasNote={false}
                    label={t("trade.invoices.group.waiting")}
                    rows={workRows2.map((workRow) => (
                      <WorkRow
                        key={workRow.id}
                        className="self-stretch"
                        breakpoint="phone"
                        state="default"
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
                    count={count2}
                  />
                  <QueueGroup
                    className="self-stretch"
                    tone="plain"
                    hasNote={false}
                    label={t("trade.invoices.group.sentToday")}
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
          {waitingReport && (
            <ListAndItem
              className="min-w-0 flex-1 max-md:hidden"
              listWidth="wide"
              item={
                <>
                  <DetailItem className="self-stretch" label={label} value={value} />
                  <Alert className="self-stretch" variant="default">
                    <CircleAlertIcon />
                    <AlertTitle>{t("trade.invoice.alert.reportNotSent", { workOrder })}</AlertTitle>
                    <AlertDescription>
                      {t("trade.invoice.alert.reportNotSent.description", {
                        agency,
                        person,
                        day: formatDay(day, { weekday: "short", year: false }),
                      })}
                    </AlertDescription>
                  </Alert>
                  <PaneActions
                    className="desk:h-auto self-stretch"
                    layout="row"
                    content={
                      <Button className="h-9" variant="default" size="default" {...buttonPress}>
                        {label2}
                      </Button>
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
                    label={t("trade.invoices.group.ready")}
                    rows={workRows3.map((workRow) => (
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
                    count={count}
                  />
                  <QueueGroup
                    className="self-stretch"
                    tone="plain"
                    hasNote={false}
                    label={t("trade.invoices.group.waiting")}
                    rows={workRows5.map((workRow) => (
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
                        title={workRow.label}
                      />
                    ))}
                    count={count2}
                  />
                </>
              }
            />
          )}
        </>
      </div>
      {sent && (
        <div className="contents max-md:hidden">
          {/* On the action that raises it: toast.success(t("trade.invoice.toast.invoiceSent", { number: number3, agency }), { description: "", action: undoAction }) */}
        </div>
      )}
    </div>
  );
}
