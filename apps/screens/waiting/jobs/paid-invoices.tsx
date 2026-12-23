import { formatDay, formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { ListAndItem } from "@composable-os/ui/components/list-and-item";
import { PageCount } from "@composable-os/ui/components/page-header";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { MoneyLine, Paper, PaperText } from "@composable-os/ui/components/paper";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { DetailItem } from "@composable-os/ui/components/record";
import { TimelineEntry } from "@composable-os/ui/components/timeline";
import type { ComponentProps } from "react";
import { InvoiceLines } from "../../../../packs/jobs/blocks/jobs-parts/invoice-lines";
import { InvoiceParty } from "../../../../packs/jobs/blocks/jobs-parts/invoice-party";
import { Letterhead } from "../../../../packs/jobs/blocks/jobs-parts/letterhead";

export interface PaidInvoicesViewMoneyLine {
  id: string;
  amount: number;
  what: string;
  detail?: string;
  kind: NonNullable<ComponentProps<typeof MoneyLine>["kind"]>;
  hasDetail: boolean;
}

export interface PaidInvoicesViewTimelineEntry {
  id: string;
  meta: string;
  what: string;
}

export interface PaidInvoicesViewWorkRow {
  id: string;
  fact3: string;
  line: string;
  title: string;
  state: NonNullable<ComponentProps<typeof WorkRow>["state"]>;
  divider: boolean;
}

export interface PaidInvoicesViewWorkRow2 {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface PaidInvoicesViewProps {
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
  moneyLines: PaidInvoicesViewMoneyLine[];
  day: string;
  number3: string;
  timelineEntries: PaidInvoicesViewTimelineEntry[];
  workRows: PaidInvoicesViewWorkRow[];
  count: number;
  workRows2: PaidInvoicesViewWorkRow2[];
  count2: number;
  workRows3: PaidInvoicesViewWorkRow2[];
}

export function PaidInvoicesView({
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
  day,
  number3,
  timelineEntries,
  workRows,
  count,
  workRows2,
  count2,
  workRows3,
}: PaidInvoicesViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          title={t("trade.paidInvoices.unpaid.title")}
          count={<PageCount value={pageCount} />}
        />
        <PageHeader
          className="self-stretch md:hidden"
          title={t("trade.paidInvoices.toSend.title")}
          count={<PageCount value={pageCount} />}
        />
      </>
      <div className="flex flex-col gap-5 px-4 pt-4 pb-6 items-start self-stretch md:hidden">
        <QueueGroup
          className="self-stretch"
          tone="plain"
          hasNote={false}
          label={t("trade.paidInvoices.group.ready")}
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
          label={t("trade.paidInvoices.group.waiting")}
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
      <div className="flex gap-6 px-6 pt-5 pb-8 items-start self-stretch max-md:hidden">
        <ListAndItem
          className="min-w-0 flex-1"
          listWidth="wide"
          item={
            <>
              <DetailItem
                className="self-stretch"
                label={t("trade.paidInvoices.detail.invoiceTo", { number, name, agency })}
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
                            label={t("trade.paidInvoices.paper.billTo")}
                            value={billTo}
                          />
                          <DetailItem
                            className="min-w-0 flex-1"
                            label={t("trade.paidInvoices.paper.agencysWorkOrder")}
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
                            label={t("trade.paidInvoices.paper.property")}
                            value={property}
                          />
                          <DetailItem
                            className="min-w-0 flex-1"
                            label={t("trade.paidInvoices.paper.workDone")}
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
                      text={t("trade.paidInvoices.paper.paidInFull", {
                        day: formatDay(day, { month: "long" }),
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
                label={t("trade.paidInvoices.group.overdue")}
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
                label={t("trade.paidInvoices.group.notDue")}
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
      </div>
    </div>
  );
}
