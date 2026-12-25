import { formatDay } from "@composable-os/client";
import { AtWidth } from "@composable-os/ui/components/at-width";
import { Button } from "@composable-os/ui/components/button";
import {
  DataTable,
  DataTableCell,
  DataTableHead,
  DataTableNumberCell,
  DataTableRow,
} from "@composable-os/ui/components/data-table";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
import { ListAndItem, PaneActions, PaneHeading } from "@composable-os/ui/components/list-and-item";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { StatusStep } from "@composable-os/ui/components/status-step";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { WorkOrderSteps } from "../../../../packs/jobs/blocks/jobs-parts/work-order-steps";
import { WorkOrderStepsPhone } from "../../../../packs/jobs/blocks/jobs-parts/work-order-steps-phone";
import { t } from "./messages/en";

export interface OfficeTransfersViewDataTableRow {
  id: string;
  value: string;
  value2: ComponentProps<typeof DataTableCell>["value"];
  value3: string;
  value4: number;
  content: NonNullable<ComponentProps<typeof DataTableCell>["content"]>;
}

export interface OfficeTransfersViewWorkRow {
  id: string;
  fact1: string;
  line: string;
  title: string;
  state: NonNullable<ComponentProps<typeof WorkRow>["state"]>;
  divider: boolean;
}

export interface OfficeTransfersViewWorkRow2 {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface OfficeTransfersViewWorkRow3 {
  id: string;
  fact1: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface OfficeTransfersViewWorkRow4 {
  id: string;
  attention?: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
  divider: boolean;
  hasAttention: boolean;
}

export interface OfficeTransfersViewDataTableRow2 {
  id: string;
  value: string;
  value2: ComponentProps<typeof DataTableCell>["value"];
  value3: ComponentProps<typeof DataTableCell>["value"];
  value4: string;
  content: NonNullable<ComponentProps<typeof DataTableCell>["content"]>;
}

export interface OfficeTransfersViewWorkRow5 {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
  state: NonNullable<ComponentProps<typeof WorkRow>["state"]>;
  divider: boolean;
}

export interface OfficeTransfersViewWorkRow6 {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface OfficeTransfersViewDataTableRow3 {
  id: string;
  value: string;
  value2: ComponentProps<typeof DataTableCell>["value"];
  value3: ComponentProps<typeof DataTableCell>["value"];
  value4: ComponentProps<typeof DataTableCell>["value"];
}

export interface OfficeTransfersViewWorkRow7 {
  id: string;
  fact3: string;
  line: string;
  title: string;
}

export interface OfficeTransfersViewProps {
  noLoadList?: boolean;
  loadList?: boolean;
  loadListSent?: boolean;
  newTransfer?: boolean;
  refused?: boolean;
  nothingToRestock?: boolean;
  empty?: boolean;
  notReceived?: boolean;
  newPress?: Partial<ComponentProps<typeof Button>>;
  addPartPress?: Partial<ComponentProps<typeof Button>>;
  crew: string;
  day: string;
  van: string;
  day2: string;
  van2: string;
  dataTableRows: OfficeTransfersViewDataTableRow[];
  clearLabel: string;
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  workRows: OfficeTransfersViewWorkRow[];
  count: number;
  workRows2: OfficeTransfersViewWorkRow2[];
  count2: number;
  day3: string;
  workRows3: OfficeTransfersViewWorkRow2[];
  count3: number;
  workRows4: OfficeTransfersViewWorkRow2[];
  workRows5: OfficeTransfersViewWorkRow3[];
  description: string;
  workRows6: OfficeTransfersViewWorkRow4[];
  label: string;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  parts: number;
  items: number;
  from: string;
  to: string;
  detail: string;
  detail2: string;
  detail3: string;
  from2: string;
  to2: string;
  dataTableRows2: OfficeTransfersViewDataTableRow2[];
  markSentPress?: Partial<ComponentProps<typeof Button>>;
  workRows7: OfficeTransfersViewWorkRow5[];
  place: string;
  workRows8: OfficeTransfersViewWorkRow6[];
  count4: number;
  askPress?: Partial<ComponentProps<typeof Button>>;
  fromSelect?: Partial<ComponentProps<typeof Select>>;
  fromNote: string;
  toSelect?: Partial<ComponentProps<typeof Select>>;
  toNote: string;
  part: string;
  partSelect?: Partial<ComponentProps<typeof Select>>;
  value24: ComponentProps<typeof Input>["value"];
  howManyInput?: Partial<ComponentProps<typeof Input>>;
  addPartPress2?: Partial<ComponentProps<typeof Button>>;
  otherPlace: string;
  otherCount: number;
  person: string;
  dataTableRows3: OfficeTransfersViewDataTableRow3[];
  workRows9: OfficeTransfersViewWorkRow7[];
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
  dataTableSelectionBar?: ComponentProps<typeof DataTable>["selectionBar"];
  fromOptions?: ReactNode;
  toOptions?: ReactNode;
  partOptions?: ReactNode;
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
}

export function OfficeTransfersView({
  noLoadList = false,
  loadList = false,
  loadListSent = false,
  newTransfer = false,
  refused = false,
  nothingToRestock = false,
  empty = false,
  notReceived = false,
  newPress,
  addPartPress,
  crew,
  day,
  van,
  day2,
  van2,
  dataTableRows,
  clearLabel,
  buttonPress,
  workRows,
  count,
  workRows2,
  count2,
  day3,
  workRows3,
  count3,
  workRows4,
  workRows5,
  description,
  workRows6,
  label,
  cancelPress,
  parts,
  items,
  from,
  to,
  detail,
  detail2,
  detail3,
  from2,
  to2,
  dataTableRows2,
  markSentPress,
  workRows7,
  place,
  workRows8,
  count4,
  askPress,
  fromSelect,
  fromNote,
  toSelect,
  toNote,
  part,
  partSelect,
  value24,
  howManyInput,
  addPartPress2,
  otherPlace,
  otherCount,
  person,
  dataTableRows3,
  workRows9,
  pageHeaderHref,
  dataTableSelectionBar,
  fromOptions,
  toOptions,
  partOptions,
  itemSheetOnOpenChange,
}: OfficeTransfersViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          title={t("trade.transfers.title")}
          count={false}
          actions={
            <Button className="h-9" variant="default" size="default" {...newPress}>
              <PlusIcon />
              {t("trade.transfers.new")}
            </Button>
          }
        />
        {((!noLoadList &&
          !loadList &&
          !loadListSent &&
          !newTransfer &&
          !refused &&
          !nothingToRestock &&
          !empty &&
          !notReceived) ||
          (!noLoadList &&
            !loadList &&
            !loadListSent &&
            newTransfer &&
            !refused &&
            !nothingToRestock &&
            !empty &&
            !notReceived) ||
          (!noLoadList &&
            !loadList &&
            !loadListSent &&
            !newTransfer &&
            refused &&
            !nothingToRestock &&
            !empty &&
            !notReceived) ||
          (!noLoadList &&
            !loadList &&
            !loadListSent &&
            !newTransfer &&
            !refused &&
            nothingToRestock &&
            !empty &&
            !notReceived) ||
          (!noLoadList &&
            !loadList &&
            !loadListSent &&
            !newTransfer &&
            !refused &&
            !nothingToRestock &&
            empty &&
            !notReceived)) && (
          <PageHeader
            className="self-stretch md:hidden"
            title={t("trade.transfers.title")}
            count={false}
            actions={
              <Button
                className="w-11 shrink-0 h-11"
                variant="default"
                size="icon-touch"
                {...buttonPress}
              >
                <PlusIcon />
              </Button>
            }
          />
        )}
        {loadList && (
          <PageHeader
            className="self-stretch md:hidden"
            title={t("trade.transfers.load.title", { van })}
            description={description}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {t("trade.transfers.back")}
              </PageBack>
            }
          />
        )}
        {((!noLoadList &&
          !loadList &&
          loadListSent &&
          !newTransfer &&
          !refused &&
          !nothingToRestock &&
          !empty &&
          !notReceived) ||
          (!noLoadList &&
            !loadList &&
            !loadListSent &&
            !newTransfer &&
            !refused &&
            !nothingToRestock &&
            !empty &&
            notReceived)) && (
          <PageHeader
            className="self-stretch md:hidden"
            title={t("trade.transfers.transfer.title", { from, to })}
            description={description}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {t("trade.transfers.back")}
              </PageBack>
            }
          />
        )}
      </>
      <div
        className={cn(
          "flex flex-col md:px-6 self-stretch max-md:px-4",
          !nothingToRestock && "md:gap-4",
          empty && "max-md:gap-4 md:py-12 items-center max-md:py-8",
          !empty && "md:pt-5 md:pb-8 items-start max-md:gap-5 max-md:pt-4 max-md:pb-6",
          nothingToRestock && "md:gap-5",
        )}
      >
        {((!noLoadList &&
          !loadList &&
          !loadListSent &&
          !newTransfer &&
          !refused &&
          nothingToRestock &&
          !empty &&
          !notReceived) ||
          (!noLoadList &&
            !loadList &&
            !loadListSent &&
            !newTransfer &&
            !refused &&
            !nothingToRestock &&
            empty &&
            !notReceived)) && (
          <>
            {nothingToRestock && (
              <EmptyState
                className="self-stretch"
                title={t("trade.transfers.noneWaiting.title")}
                description={t("trade.transfers.empty.allReceived")}
              />
            )}
            {!nothingToRestock && (
              <EmptyState
                className="w-128 max-md:hidden"
                title={t("trade.transfers.empty.title")}
              />
            )}
            {!nothingToRestock && (
              <EmptyState
                className="self-stretch md:hidden"
                title={t("trade.transfers.empty.title")}
              />
            )}
          </>
        )}
        {((!noLoadList &&
          !loadList &&
          loadListSent &&
          !newTransfer &&
          !refused &&
          !nothingToRestock &&
          !empty &&
          !notReceived) ||
          (!noLoadList &&
            !loadList &&
            !loadListSent &&
            !newTransfer &&
            !refused &&
            !nothingToRestock &&
            !empty &&
            notReceived)) && (
          <WorkOrderStepsPhone
            className="self-stretch *:self-stretch w-auto md:hidden"
            content={
              <>
                <StatusStep
                  className="min-w-0 flex-1"
                  state="done"
                  hasDetail={false}
                  label={t("trade.transfers.step.askedFor")}
                />
                <StatusStep
                  className="min-w-0 flex-1"
                  state="now"
                  hasDetail={false}
                  label={t("trade.transfers.step.sent")}
                />
                <StatusStep
                  className="min-w-0 flex-1"
                  state="next"
                  hasDetail={false}
                  label={t("trade.transfers.step.received")}
                />
              </>
            }
          />
        )}
        <>
          {((!noLoadList &&
            !loadList &&
            !loadListSent &&
            !newTransfer &&
            !refused &&
            !nothingToRestock &&
            !empty &&
            !notReceived) ||
            (!noLoadList &&
              !loadList &&
              !loadListSent &&
              newTransfer &&
              !refused &&
              !nothingToRestock &&
              !empty &&
              !notReceived) ||
            (!noLoadList &&
              !loadList &&
              !loadListSent &&
              !newTransfer &&
              refused &&
              !nothingToRestock &&
              !empty &&
              !notReceived)) && (
            <QueueGroup
              className="self-stretch md:hidden"
              tone="plain"
              hasNote={false}
              label={t("trade.transfers.group.vansToRestock")}
              rows={workRows4.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  divider={workRow.divider}
                  fact1={workRow.fact1}
                  fact2={workRow.fact2}
                  hasAction={false}
                  hasAttention={false}
                  hasFact1
                  hasFact2
                  hasFact3={false}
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
          {loadList && (
            <QueueGroup
              className="self-stretch md:hidden"
              tone="plain"
              hasNote={false}
              label={t("trade.transfers.load.parts")}
              rows={workRows6.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  attention={workRow.attention}
                  divider={workRow.divider}
                  fact1={workRow.fact1}
                  fact2={workRow.fact2}
                  hasAction={false}
                  hasAttention={workRow.hasAttention}
                  hasFact1
                  hasFact2
                  hasFact3={false}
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
          {loadListSent && (
            <QueueGroup
              className="self-stretch md:hidden"
              tone="plain"
              hasNote={false}
              label={t("trade.transfers.transfer.parts")}
              rows={workRows8.map((workRow) => (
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
              count={count4}
            />
          )}
          {nothingToRestock && (
            <QueueGroup
              className="self-stretch"
              tone="plain"
              hasNote={false}
              label={t("trade.transfers.group.received", {
                day: formatDay(day, { weekday: "short", year: false }),
              })}
              rows={workRows2.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  divider={workRow.divider}
                  fact1={workRow.fact1}
                  fact2={workRow.fact2}
                  hasAction={false}
                  hasAttention={false}
                  hasFact1
                  hasFact2
                  hasFact3={false}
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
          {notReceived && (
            <QueueGroup
              className="self-stretch md:hidden"
              tone="plain"
              hasNote={false}
              label={t("trade.transfers.transfer.parts")}
              rows={workRows9.map((workRow) => (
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
              count={count}
            />
          )}
        </>
        {((!noLoadList &&
          loadList &&
          !loadListSent &&
          !newTransfer &&
          !refused &&
          !nothingToRestock &&
          !empty &&
          !notReceived) ||
          (!noLoadList &&
            !loadList &&
            loadListSent &&
            !newTransfer &&
            !refused &&
            !nothingToRestock &&
            !empty &&
            !notReceived) ||
          (!noLoadList &&
            !loadList &&
            !loadListSent &&
            !newTransfer &&
            !refused &&
            !nothingToRestock &&
            !empty &&
            notReceived)) && (
          <>
            {loadList && (
              <PaneActions
                className="self-stretch md:hidden md:hidden"
                layout="stacked"
                content={
                  <>
                    <Button
                      className="h-11 self-stretch min-w-11 w-auto"
                      variant="default"
                      size="touch"
                      {...buttonPress}
                    >
                      {label}
                    </Button>
                    <Button
                      className="h-11 self-stretch min-w-11 w-auto"
                      variant="outline"
                      size="touch"
                      {...addPartPress}
                    >
                      {t("trade.transfers.load.addPart")}
                    </Button>
                  </>
                }
              />
            )}
            {!loadList && (
              <PaneActions
                className="self-stretch md:hidden md:hidden"
                layout="stacked"
                content={
                  <>
                    <Button
                      className="h-11 self-stretch min-w-11 w-auto"
                      variant="default"
                      size="touch"
                      {...markSentPress}
                    >
                      {t("trade.transfers.transfer.markSent")}
                    </Button>
                    <Button
                      className="h-11 self-stretch min-w-11 w-auto"
                      variant="outline"
                      size="touch"
                      {...cancelPress}
                    >
                      {t("trade.transfers.transfer.cancel")}
                    </Button>
                  </>
                }
              />
            )}
          </>
        )}
        {((!noLoadList &&
          !loadList &&
          !loadListSent &&
          !newTransfer &&
          !refused &&
          !nothingToRestock &&
          !empty &&
          !notReceived) ||
          (!noLoadList &&
            !loadList &&
            !loadListSent &&
            newTransfer &&
            !refused &&
            !nothingToRestock &&
            !empty &&
            !notReceived) ||
          (!noLoadList &&
            !loadList &&
            !loadListSent &&
            !newTransfer &&
            refused &&
            !nothingToRestock &&
            !empty &&
            !notReceived)) && (
          <QueueGroup
            className="self-stretch md:hidden"
            tone="plain"
            hasNote={false}
            label={t("trade.transfers.group.notReceived")}
            rows={workRows2.map((workRow) => (
              <WorkRow
                key={workRow.id}
                className="self-stretch"
                state="default"
                divider={workRow.divider}
                fact1={workRow.fact1}
                fact2={workRow.fact2}
                hasAction={false}
                hasAttention={false}
                hasFact1
                hasFact2
                hasFact3={false}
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
        {!noLoadList &&
          !loadList &&
          !loadListSent &&
          !newTransfer &&
          !refused &&
          !nothingToRestock &&
          !empty &&
          !notReceived && (
            <QueueGroup
              className="self-stretch md:hidden"
              tone="plain"
              hasNote={false}
              label={t("trade.transfers.group.received", {
                day: formatDay(day, { weekday: "short", year: false }),
              })}
              rows={workRows3.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  divider={workRow.divider}
                  fact1={workRow.fact1}
                  fact2={workRow.fact2}
                  hasAction={false}
                  hasAttention={false}
                  hasFact1
                  hasFact2
                  hasFact3={false}
                  hasLine
                  hasName={false}
                  line={workRow.line}
                  strongFact2={false}
                  title={workRow.title}
                />
              ))}
              count={count3}
            />
          )}
        {((!noLoadList &&
          !loadList &&
          !loadListSent &&
          !newTransfer &&
          !refused &&
          !nothingToRestock &&
          !empty &&
          !notReceived) ||
          (noLoadList &&
            !loadList &&
            !loadListSent &&
            !newTransfer &&
            !refused &&
            !nothingToRestock &&
            !empty &&
            !notReceived) ||
          (!noLoadList &&
            !loadList &&
            loadListSent &&
            !newTransfer &&
            !refused &&
            !nothingToRestock &&
            !empty &&
            !notReceived) ||
          (!noLoadList &&
            !loadList &&
            !loadListSent &&
            newTransfer &&
            !refused &&
            !nothingToRestock &&
            !empty &&
            !notReceived) ||
          (!noLoadList &&
            !loadList &&
            !loadListSent &&
            !newTransfer &&
            refused &&
            !nothingToRestock &&
            !empty &&
            !notReceived) ||
          (!noLoadList &&
            !loadList &&
            !loadListSent &&
            !newTransfer &&
            !refused &&
            !nothingToRestock &&
            !empty &&
            notReceived)) && (
          <>
            {((!noLoadList &&
              !loadList &&
              !loadListSent &&
              !newTransfer &&
              !refused &&
              !nothingToRestock &&
              !empty &&
              !notReceived) ||
              (!noLoadList &&
                !loadList &&
                !loadListSent &&
                newTransfer &&
                !refused &&
                !nothingToRestock &&
                !empty &&
                !notReceived) ||
              (!noLoadList &&
                !loadList &&
                !loadListSent &&
                !newTransfer &&
                refused &&
                !nothingToRestock &&
                !empty &&
                !notReceived)) && (
              <ListAndItem
                className="self-stretch max-md:hidden max-md:hidden"
                listWidth="narrow"
                item={
                  <>
                    <PaneHeading
                      className="self-stretch w-auto"
                      actions={
                        <Button className="h-8" variant="outline" size="sm" {...addPartPress}>
                          {t("trade.transfers.load.addPart")}
                        </Button>
                      }
                      hasSubtitle
                      subtitle={t("trade.transfers.pane.lastRestocked", {
                        crew,
                        day: formatDay(day, { weekday: "short", year: false }),
                      })}
                      title={t("trade.transfers.load.title", { van })}
                    />
                    <DataTable
                      className="self-stretch"
                      selectable={false}
                      heads={
                        <>
                          <DataTableHead
                            className="w-58 shrink-0"
                            sort="off"
                            label={t("trade.transfers.load.head.part")}
                          />
                          <DataTableHead
                            className="w-38 shrink-0"
                            sort="off"
                            label={t("trade.transfers.load.head.used", {
                              day: formatDay(day2, { weekday: "short", year: false }),
                            })}
                          />
                          <DataTableHead
                            className="w-35 shrink-0"
                            sort="off"
                            label={t("trade.transfers.load.head.inVan", { van: van2 })}
                          />
                          <DataTableHead
                            className="w-22 shrink-0"
                            sort="off"
                            label={t("trade.transfers.load.head.toLoad")}
                          />
                        </>
                      }
                      rows={dataTableRows.map((dataTableRow) => (
                        <DataTableRow
                          key={dataTableRow.id}
                          className="self-stretch min-h-10"
                          state="default"
                          selectable={false}
                          cells={
                            <>
                              <DataTableCell
                                className="w-58 shrink-0 min-h-10"
                                content="strong"
                                lines="one"
                                value={dataTableRow.value}
                              />
                              <DataTableCell
                                className="w-38 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={dataTableRow.value2}
                              />
                              <DataTableCell
                                className="w-35 shrink-0 min-h-10"
                                content={dataTableRow.content}
                                lines="one"
                                value={dataTableRow.value3}
                              />
                              <DataTableNumberCell
                                className="w-22 shrink-0"
                                value={dataTableRow.value4}
                              />
                            </>
                          }
                        />
                      ))}
                      selectionBar={dataTableSelectionBar}
                    />
                    <PaneActions
                      className="desk:h-auto self-stretch"
                      layout="row"
                      content={
                        <Button className="h-9" variant="default" size="default" {...buttonPress}>
                          {clearLabel}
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
                      label={t("trade.transfers.group.vansToRestock")}
                      rows={workRows.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state={workRow.state}
                          divider={workRow.divider}
                          fact1={workRow.fact1}
                          hasAction={false}
                          hasAttention={false}
                          hasFact1
                          hasFact2={false}
                          hasFact3={false}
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
                      label={t("trade.transfers.group.notReceived")}
                      rows={workRows2.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="default"
                          divider={workRow.divider}
                          fact1={workRow.fact1}
                          fact2={workRow.fact2}
                          hasAction={false}
                          hasAttention={false}
                          hasFact1
                          hasFact2
                          hasFact3={false}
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
                      label={t("trade.transfers.group.received", {
                        day: formatDay(day3, { weekday: "short", year: false }),
                      })}
                      rows={workRows3.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="default"
                          divider={workRow.divider}
                          fact1={workRow.fact1}
                          fact2={workRow.fact2}
                          hasAction={false}
                          hasAttention={false}
                          hasFact1
                          hasFact2
                          hasFact3={false}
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
            {noLoadList && (
              <ListAndItem
                className="self-stretch max-md:hidden max-md:hidden"
                listWidth="full"
                list={
                  <>
                    <QueueGroup
                      className="self-stretch"
                      tone="plain"
                      hasNote={false}
                      label={t("trade.transfers.group.vansToRestock")}
                      rows={workRows5.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="default"
                          divider={workRow.divider}
                          fact1={workRow.fact1}
                          hasAction={false}
                          hasAttention={false}
                          hasFact1
                          hasFact2={false}
                          hasFact3={false}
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
                      label={t("trade.transfers.group.notReceived")}
                      rows={workRows2.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="default"
                          divider={workRow.divider}
                          fact1={workRow.fact1}
                          fact2={workRow.fact2}
                          hasAction={false}
                          hasAttention={false}
                          hasFact1
                          hasFact2
                          hasFact3={false}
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
                      label={t("trade.transfers.group.received", {
                        day: formatDay(day, { weekday: "short", year: false }),
                      })}
                      rows={workRows3.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="default"
                          divider={workRow.divider}
                          fact1={workRow.fact1}
                          fact2={workRow.fact2}
                          hasAction={false}
                          hasAttention={false}
                          hasFact1
                          hasFact2
                          hasFact3={false}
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
            {loadListSent && (
              <ListAndItem
                className="self-stretch max-md:hidden max-md:hidden"
                listWidth="narrow"
                item={
                  <>
                    <PaneHeading
                      className="self-stretch w-auto"
                      actions={
                        <Button className="h-8" variant="outline" size="sm" {...cancelPress}>
                          {t("trade.transfers.transfer.cancel")}
                        </Button>
                      }
                      hasSubtitle
                      subtitle={t("trade.transfers.pane.loadList", { van, parts, items })}
                      title={t("trade.transfers.transfer.title", { from, to })}
                    />
                    <WorkOrderSteps
                      className="desk:h-auto self-stretch *:self-stretch w-auto"
                      content={
                        <>
                          <StatusStep
                            className="min-w-0 flex-1"
                            state="done"
                            detail={detail}
                            hasDetail
                            label={t("trade.transfers.step.askedFor")}
                          />
                          <StatusStep
                            className="min-w-0 flex-1"
                            state="now"
                            detail={detail2}
                            hasDetail
                            label={t("trade.transfers.step.sent")}
                          />
                          <StatusStep
                            className="min-w-0 flex-1"
                            state="next"
                            detail={detail3}
                            hasDetail
                            label={t("trade.transfers.step.received")}
                          />
                        </>
                      }
                    />
                    <DataTable
                      className="self-stretch"
                      selectable={false}
                      heads={
                        <>
                          <DataTableHead
                            className="w-63 shrink-0"
                            sort="off"
                            label={t("trade.transfers.transfer.head.part")}
                          />
                          <DataTableHead
                            className="w-25 shrink-0"
                            sort="off"
                            label={t("trade.transfers.transfer.head.toSend")}
                          />
                          <DataTableHead className="w-37.5 shrink-0" sort="off" label={from2} />
                          <DataTableHead className="w-27.5 shrink-0" sort="off" label={to2} />
                        </>
                      }
                      rows={dataTableRows2.map((dataTableRow) => (
                        <DataTableRow
                          key={dataTableRow.id}
                          className="self-stretch min-h-10"
                          state="default"
                          selectable={false}
                          cells={
                            <>
                              <DataTableCell
                                className="w-63 shrink-0 min-h-10"
                                content="strong"
                                lines="one"
                                value={dataTableRow.value}
                              />
                              <DataTableCell
                                className="w-25 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={dataTableRow.value2}
                              />
                              <DataTableCell
                                className="w-37.5 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={dataTableRow.value3}
                              />
                              <DataTableCell
                                className="w-27.5 shrink-0 min-h-10"
                                content={dataTableRow.content}
                                lines="one"
                                value={dataTableRow.value4}
                              />
                            </>
                          }
                        />
                      ))}
                      selectionBar={dataTableSelectionBar}
                    />
                    <PaneActions
                      className="desk:h-auto self-stretch"
                      layout="row"
                      content={
                        <Button className="h-9" variant="default" size="default" {...markSentPress}>
                          {t("trade.transfers.transfer.markSent")}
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
                      label={t("trade.transfers.group.vansToRestock")}
                      rows={workRows5.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="default"
                          divider={workRow.divider}
                          fact1={workRow.fact1}
                          hasAction={false}
                          hasAttention={false}
                          hasFact1
                          hasFact2={false}
                          hasFact3={false}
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
                      label={t("trade.transfers.group.notReceived")}
                      rows={workRows7.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state={workRow.state}
                          divider={workRow.divider}
                          fact1={workRow.fact1}
                          fact2={workRow.fact2}
                          hasAction={false}
                          hasAttention={false}
                          hasFact1
                          hasFact2
                          hasFact3={false}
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
                      label={t("trade.transfers.group.received", {
                        day: formatDay(day, { weekday: "short", year: false }),
                      })}
                      rows={workRows2.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="default"
                          divider={workRow.divider}
                          fact1={workRow.fact1}
                          fact2={workRow.fact2}
                          hasAction={false}
                          hasAttention={false}
                          hasFact1
                          hasFact2
                          hasFact3={false}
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
            {notReceived && (
              <ListAndItem
                className="self-stretch max-md:hidden max-md:hidden"
                listWidth="narrow"
                item={
                  <>
                    <PaneHeading
                      className="self-stretch w-auto"
                      actions={
                        <Button className="h-8" variant="outline" size="sm" {...cancelPress}>
                          {t("trade.transfers.transfer.cancel")}
                        </Button>
                      }
                      hasSubtitle
                      subtitle={t("trade.transfers.pane.askedFromPhone", { count, part, person })}
                      title={t("trade.transfers.transfer.title", { from, to })}
                    />
                    <WorkOrderSteps
                      className="desk:h-auto self-stretch *:self-stretch w-auto"
                      content={
                        <>
                          <StatusStep
                            className="min-w-0 flex-1"
                            state="done"
                            detail={detail}
                            hasDetail
                            label={t("trade.transfers.step.askedFor")}
                          />
                          <StatusStep
                            className="min-w-0 flex-1"
                            state="now"
                            detail={detail2}
                            hasDetail
                            label={t("trade.transfers.step.sent")}
                          />
                          <StatusStep
                            className="min-w-0 flex-1"
                            state="next"
                            detail={detail3}
                            hasDetail
                            label={t("trade.transfers.step.received")}
                          />
                        </>
                      }
                    />
                    <DataTable
                      className="self-stretch"
                      selectable={false}
                      heads={
                        <>
                          <DataTableHead
                            className="w-63 shrink-0"
                            sort="off"
                            label={t("trade.transfers.transfer.head.part")}
                          />
                          <DataTableHead
                            className="w-25 shrink-0"
                            sort="off"
                            label={t("trade.transfers.transfer.head.toSend")}
                          />
                          <DataTableHead className="w-37.5 shrink-0" sort="off" label={from2} />
                          <DataTableHead className="w-27.5 shrink-0" sort="off" label={to2} />
                        </>
                      }
                      rows={dataTableRows3.map((dataTableRow) => (
                        <DataTableRow
                          key={dataTableRow.id}
                          className="self-stretch min-h-10"
                          state="default"
                          selectable={false}
                          cells={
                            <>
                              <DataTableCell
                                className="w-63 shrink-0 min-h-10"
                                content="strong"
                                lines="one"
                                value={dataTableRow.value}
                              />
                              <DataTableCell
                                className="w-25 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={dataTableRow.value2}
                              />
                              <DataTableCell
                                className="w-37.5 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={dataTableRow.value3}
                              />
                              <DataTableCell
                                className="w-27.5 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={dataTableRow.value4}
                              />
                            </>
                          }
                        />
                      ))}
                      selectionBar={dataTableSelectionBar}
                    />
                    <PaneActions
                      className="desk:h-auto self-stretch"
                      layout="row"
                      content={
                        <Button className="h-9" variant="default" size="default" {...markSentPress}>
                          {t("trade.transfers.transfer.markSent")}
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
                      label={t("trade.transfers.group.vansToRestock")}
                      rows={workRows5.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="default"
                          divider={workRow.divider}
                          fact1={workRow.fact1}
                          hasAction={false}
                          hasAttention={false}
                          hasFact1
                          hasFact2={false}
                          hasFact3={false}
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
                      label={t("trade.transfers.group.notReceived")}
                      rows={workRows7.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state={workRow.state}
                          divider={workRow.divider}
                          fact1={workRow.fact1}
                          fact2={workRow.fact2}
                          hasAction={false}
                          hasAttention={false}
                          hasFact1
                          hasFact2
                          hasFact3={false}
                          hasLine
                          hasName={false}
                          line={workRow.line}
                          strongFact2={false}
                          title={workRow.title}
                        />
                      ))}
                      count={count3}
                    />
                    <QueueGroup
                      className="self-stretch"
                      tone="plain"
                      hasNote={false}
                      label={t("trade.transfers.group.received", {
                        day: formatDay(day, { weekday: "short", year: false }),
                      })}
                      rows={workRows2.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="default"
                          divider={workRow.divider}
                          fact1={workRow.fact1}
                          fact2={workRow.fact2}
                          hasAction={false}
                          hasAttention={false}
                          hasFact1
                          hasFact2
                          hasFact3={false}
                          hasLine
                          hasName={false}
                          line={workRow.line}
                          strongFact2={false}
                          title={workRow.title}
                        />
                      ))}
                      count={count4}
                    />
                  </>
                }
              />
            )}
          </>
        )}
      </div>
      {((!noLoadList &&
        !loadList &&
        !loadListSent &&
        newTransfer &&
        !refused &&
        !nothingToRestock &&
        !empty &&
        !notReceived) ||
        (!noLoadList &&
          !loadList &&
          !loadListSent &&
          !newTransfer &&
          refused &&
          !nothingToRestock &&
          !empty &&
          !notReceived)) && (
        <>
          {newTransfer && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.transfers.form.title")}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      {...askPress}
                    >
                      {t("trade.transfers.form.ask")}
                    </Button>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="outline"
                      size="default"
                      {...cancelPress}
                    >
                      {t("trade.common.cancel")}
                    </Button>
                  </>
                }
              >
                {
                  <div className="flex flex-col gap-3 self-stretch">
                    <div className="flex gap-3 items-start self-stretch">
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.from")}</FieldLabel>
                            <Select defaultValue={from} {...fromSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {fromSelect?.value === undefined ? from : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{fromOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">{fromNote}</FieldDescription>
                          </>
                        }
                      </Field>
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.to")}</FieldLabel>
                            <Select defaultValue={to} {...toSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {toSelect?.value === undefined ? to : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{toOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">{toNote}</FieldDescription>
                          </>
                        }
                      </Field>
                    </div>
                    <div className="flex flex-col gap-3 items-start self-stretch">
                      <Field className="self-stretch gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.part")}</FieldLabel>
                            <Select defaultValue={part} {...partSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {partSelect?.value === undefined ? part : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{partOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">
                              {t("trade.transfers.placeHas", { place, count: count4 })}
                            </FieldDescription>
                          </>
                        }
                      </Field>
                      <Field className="w-27.5 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.howMany")}</FieldLabel>
                            <Input
                              className="h-9 self-stretch"
                              defaultValue={value24}
                              {...howManyInput}
                            />
                          </>
                        }
                      </Field>
                    </div>
                    <Button className="h-8" variant="outline" size="sm" {...addPartPress2}>
                      {t("trade.transfers.form.addPart")}
                    </Button>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {newTransfer && (
            <AtWidth phone>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.transfers.form.title")}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      {...askPress}
                    >
                      {t("trade.transfers.form.ask")}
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
                    <div className="flex gap-3 items-start self-stretch">
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.from")}</FieldLabel>
                            <Select defaultValue={from} {...fromSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {fromSelect?.value === undefined ? from : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{fromOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">{fromNote}</FieldDescription>
                          </>
                        }
                      </Field>
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.to")}</FieldLabel>
                            <Select defaultValue={to} {...toSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {toSelect?.value === undefined ? to : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{toOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">{toNote}</FieldDescription>
                          </>
                        }
                      </Field>
                    </div>
                    <div className="flex flex-col gap-3 items-start self-stretch">
                      <Field className="self-stretch gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.part")}</FieldLabel>
                            <Select defaultValue={part} {...partSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {partSelect?.value === undefined ? part : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{partOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">
                              {t("trade.transfers.placeHas", { place, count: count4 })}
                            </FieldDescription>
                          </>
                        }
                      </Field>
                      <Field className="w-27.5 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.howMany")}</FieldLabel>
                            <Input
                              className="h-11 self-stretch"
                              defaultValue={value24}
                              {...howManyInput}
                            />
                          </>
                        }
                      </Field>
                    </div>
                    <Button
                      className="h-11 min-w-11"
                      variant="outline"
                      size="touch"
                      {...addPartPress}
                    >
                      {t("trade.transfers.form.addPart")}
                    </Button>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {!newTransfer && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.transfers.form.title")}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      disabled
                      {...askPress}
                    >
                      {t("trade.transfers.form.ask")}
                    </Button>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="outline"
                      size="default"
                      {...cancelPress}
                    >
                      {t("trade.common.cancel")}
                    </Button>
                  </>
                }
              >
                {
                  <div className="flex flex-col gap-3 self-stretch">
                    <div className="flex gap-3 items-start self-stretch">
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.from")}</FieldLabel>
                            <Select defaultValue={from} {...fromSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {fromSelect?.value === undefined ? from : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{fromOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">{fromNote}</FieldDescription>
                          </>
                        }
                      </Field>
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.to")}</FieldLabel>
                            <Select defaultValue={to} {...toSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {toSelect?.value === undefined ? to : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{toOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">{toNote}</FieldDescription>
                          </>
                        }
                      </Field>
                    </div>
                    <div className="flex flex-col gap-3 items-start self-stretch">
                      <Field className="self-stretch gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.part")}</FieldLabel>
                            <Select defaultValue={part} {...partSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {partSelect?.value === undefined ? part : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{partOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                      <Field
                        className="self-stretch gap-1.5"
                        orientation="vertical"
                        data-invalid="true"
                      >
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.howMany")}</FieldLabel>
                            <Input
                              className="h-9 self-stretch"
                              defaultValue={value24}
                              aria-invalid
                              {...howManyInput}
                            />
                            <FieldError className="self-stretch">
                              {t("trade.transfers.error.notEnough", {
                                place,
                                count: count4,
                                otherPlace,
                                otherCount,
                              })}
                            </FieldError>
                          </>
                        }
                      </Field>
                    </div>
                    <Button className="h-8" variant="outline" size="sm" {...addPartPress2}>
                      {t("trade.transfers.form.addPart")}
                    </Button>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {!newTransfer && (
            <AtWidth phone>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.transfers.form.title")}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      disabled
                      {...askPress}
                    >
                      {t("trade.transfers.form.ask")}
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
                    <div className="flex gap-3 items-start self-stretch">
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.from")}</FieldLabel>
                            <Select defaultValue={from} {...fromSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {fromSelect?.value === undefined ? from : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{fromOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">{fromNote}</FieldDescription>
                          </>
                        }
                      </Field>
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.to")}</FieldLabel>
                            <Select defaultValue={to} {...toSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {toSelect?.value === undefined ? to : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{toOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">{toNote}</FieldDescription>
                          </>
                        }
                      </Field>
                    </div>
                    <div className="flex flex-col gap-3 items-start self-stretch">
                      <Field className="self-stretch gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.part")}</FieldLabel>
                            <Select defaultValue={part} {...partSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {partSelect?.value === undefined ? part : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{partOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                      <Field
                        className="self-stretch gap-1.5"
                        orientation="vertical"
                        data-invalid="true"
                      >
                        {
                          <>
                            <FieldLabel>{t("trade.transfers.form.howMany")}</FieldLabel>
                            <Input
                              className="h-11 self-stretch"
                              defaultValue={value24}
                              aria-invalid
                              {...howManyInput}
                            />
                            <FieldError className="self-stretch">
                              {t("trade.transfers.error.notEnough", {
                                place,
                                count: count4,
                                otherPlace,
                                otherCount,
                              })}
                            </FieldError>
                          </>
                        }
                      </Field>
                    </div>
                    <Button
                      className="h-11 min-w-11"
                      variant="outline"
                      size="touch"
                      {...addPartPress}
                    >
                      {t("trade.transfers.form.addPart")}
                    </Button>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
        </>
      )}
      {loadListSent && (
        <>
          <div className="contents max-md:hidden">
            {/* On the action that raises it: toast.success(t("trade.transfers.toast.loadListSent", { van: van2, name }), { description: t("trade.transfers.toast.askedFor", { parts: parts2, items: items2, place }), action: undoAction }) */}
          </div>
          <div className="contents md:hidden">
            {/* On the action that raises it: toast.success(t("trade.transfers.toast.loadListSent", { van, name }), { description: t("trade.transfers.toast.askedFor", { parts, items, place }), action: undoAction }) */}
          </div>
        </>
      )}
    </div>
  );
}
