import { AtWidth } from "@composable-os/ui/components/at-width";
import { Button } from "@composable-os/ui/components/button";
import {
  DataTable,
  DataTableCell,
  DataTableHead,
  DataTableRow,
} from "@composable-os/ui/components/data-table";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import { Input } from "@composable-os/ui/components/input";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
import { PaneActions } from "@composable-os/ui/components/list-and-item";
import { PageCount } from "@composable-os/ui/components/page-header";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { RecordSection } from "@composable-os/ui/components/record";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { TimelineEntry } from "@composable-os/ui/components/timeline";
import { Toggle } from "@composable-os/ui/components/toggle";
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";
import { History } from "../../../../packs/jobs/blocks/jobs-parts/history";
import { PartsFilter } from "../../../../packs/jobs/blocks/jobs-parts/parts-filter";
import { t } from "./messages/en";

export interface OfficeStockViewDataTableCell {
  id: string;
  value: ComponentProps<typeof DataTableCell>["value"];
  content: NonNullable<ComponentProps<typeof DataTableCell>["content"]>;
}

export interface OfficeStockViewDataTableCell2 {
  id: string;
  value: string;
  content: NonNullable<ComponentProps<typeof DataTableCell>["content"]>;
}

export interface OfficeStockViewDataTableCell3 {
  id: string;
  value: ComponentProps<typeof DataTableCell>["value"];
}

export interface OfficeStockViewDataTableCell4 {
  id: string;
  value?: ComponentProps<typeof DataTableCell>["value"];
  content: NonNullable<ComponentProps<typeof DataTableCell>["content"]>;
}

export interface OfficeStockViewDataTableRow {
  id: string;
  value: string;
  value2: string;
  value3: ComponentProps<typeof DataTableCell>["value"];
  dataTableCells: OfficeStockViewDataTableCell4[];
}

export interface OfficeStockViewWorkRow {
  id: string;
  attention: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface OfficeStockViewWorkRow2 {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface OfficeStockViewDataTableRow2 {
  id: string;
  value: string;
  value2: string;
  value3: ComponentProps<typeof DataTableCell>["value"];
  state: NonNullable<ComponentProps<typeof DataTableRow>["state"]>;
  dataTableCells: OfficeStockViewDataTableCell4[];
}

export interface OfficeStockViewWorkRow3 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
}

export interface OfficeStockViewTimelineEntry {
  id: string;
  meta: string;
  what: string;
}

export interface OfficeStockViewDataTableRow3 {
  id: string;
  value: string;
  value2: ComponentProps<typeof DataTableCell>["value"];
  value3: ComponentProps<typeof DataTableCell>["value"];
  content: NonNullable<ComponentProps<typeof DataTableCell>["content"]>;
}

export interface OfficeStockViewDataTableRow4 {
  id: string;
  value: string;
  value2: string;
  value3: ComponentProps<typeof DataTableCell>["value"];
  content: NonNullable<ComponentProps<typeof DataTableCell>["content"]>;
}

export interface OfficeStockViewDataTableRow5 {
  id: string;
  value: string;
  value2: string;
  value3: ComponentProps<typeof DataTableCell>["value"];
  dataTableCells: OfficeStockViewDataTableCell[];
}

export interface OfficeStockViewProps {
  partOpen?: boolean;
  transferred?: boolean;
  belowMinimum?: boolean;
  empty?: boolean;
  noMatch?: boolean;
  pageCount: ComponentProps<typeof PageCount>["value"];
  count: number;
  van: string;
  van2: string;
  van3: string;
  dataTableRows: OfficeStockViewDataTableRow[];
  inputInput?: Partial<ComponentProps<typeof Input>>;
  count2: number;
  belowMinimumPress?: Partial<ComponentProps<typeof Toggle>>;
  workRows: OfficeStockViewWorkRow[];
  count3: number;
  workRows2: OfficeStockViewWorkRow2[];
  count4: number;
  dataTableRows2: OfficeStockViewDataTableRow2[];
  part: string;
  description: string;
  label: string;
  actionPress?: Partial<ComponentProps<typeof Button>>;
  transferOtherPress?: Partial<ComponentProps<typeof Button>>;
  value115: ComponentProps<typeof DataTableCell>["value"];
  value116: ComponentProps<typeof DataTableCell>["value"];
  van4: string;
  value117: string;
  value118: ComponentProps<typeof DataTableCell>["value"];
  van5: string;
  value119: ComponentProps<typeof DataTableCell>["value"];
  value120: ComponentProps<typeof DataTableCell>["value"];
  van6: string;
  value121: ComponentProps<typeof DataTableCell>["value"];
  value122: ComponentProps<typeof DataTableCell>["value"];
  workRows3: OfficeStockViewWorkRow3[];
  timelineEntries: OfficeStockViewTimelineEntry[];
  days: number;
  value123: string;
  dataTableRows3: OfficeStockViewDataTableRow3[];
  timelineEntries2: OfficeStockViewTimelineEntry[];
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  dataTableRows4: OfficeStockViewDataTableRow4[];
  placeSelect?: Partial<ComponentProps<typeof Select>>;
  dataTableRows5: OfficeStockViewDataTableRow5[];
  query: string;
  queryInput?: Partial<ComponentProps<typeof Input>>;
  query2: string;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
  dataTableSelectionBar?: ComponentProps<typeof DataTable>["selectionBar"];
  placeOptions?: ReactNode;
  dataTableSelectionBar2?: ComponentProps<typeof DataTable>["selectionBar"];
  dataTableSelectionBar3?: ComponentProps<typeof DataTable>["selectionBar"];
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
}

export function OfficeStockView({
  partOpen = false,
  transferred = false,
  belowMinimum = false,
  empty = false,
  noMatch = false,
  pageCount,
  count,
  van,
  van2,
  van3,
  dataTableRows,
  inputInput,
  count2,
  belowMinimumPress,
  workRows,
  count3,
  workRows2,
  count4,
  dataTableRows2,
  part,
  description,
  label,
  actionPress,
  transferOtherPress,
  value115,
  value116,
  van4,
  value117,
  value118,
  van5,
  value119,
  value120,
  van6,
  value121,
  value122,
  workRows3,
  timelineEntries,
  days,
  value123,
  dataTableRows3,
  timelineEntries2,
  buttonPress,
  dataTableRows4,
  placeSelect,
  dataTableRows5,
  query,
  queryInput,
  query2,
  pageHeaderHref,
  dataTableSelectionBar,
  placeOptions,
  dataTableSelectionBar2,
  dataTableSelectionBar3,
  itemSheetOnOpenChange,
}: OfficeStockViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        {!empty && (
          <PageHeader
            className="self-stretch max-md:hidden"
            title={t("trade.stock.title")}
            count={<PageCount value={pageCount} />}
          />
        )}
        {((!partOpen && !transferred && !belowMinimum && !empty && !noMatch) ||
          (!partOpen && !transferred && belowMinimum && !empty && !noMatch) ||
          (!partOpen && !transferred && !belowMinimum && !empty && noMatch)) && (
          <PageHeader
            className="self-stretch md:hidden"
            title={t("trade.stock.title")}
            count={<PageCount value={pageCount} />}
          />
        )}
        {((partOpen && !transferred && !belowMinimum && !empty && !noMatch) ||
          (!partOpen && transferred && !belowMinimum && !empty && !noMatch)) && (
          <PageHeader
            className="self-stretch md:hidden"
            title={part}
            description={description}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {t("trade.stock.back")}
              </PageBack>
            }
          />
        )}
        {empty && (
          <PageHeader className="self-stretch" title={t("trade.stock.title")} count={false} />
        )}
      </>
      <div
        className={cn(
          "flex flex-col gap-4 md:px-6 self-stretch max-md:px-4",
          !empty && "md:pt-5 md:pb-8 items-start max-md:pt-4 max-md:pb-6",
          empty && "md:py-12 items-center max-md:py-8",
        )}
      >
        {((partOpen && !transferred && !belowMinimum && !empty && !noMatch) ||
          (!partOpen && transferred && !belowMinimum && !empty && !noMatch)) && (
          <>
            {partOpen && (
              <RecordSection
                className="self-stretch md:hidden md:hidden"
                label={t("trade.stock.part.onHandByPlace")}
                content={
                  <div className="flex flex-col gap-3 self-stretch">
                    <DataTable
                      className="self-stretch max-md:overflow-x-auto max-md:*:min-w-fit"
                      selectable={false}
                      heads={
                        <>
                          <DataTableHead
                            className="w-27 shrink-0"
                            sort="off"
                            label={t("trade.stock.part.head.place")}
                          />
                          <DataTableHead
                            className="w-37.5 shrink-0"
                            sort="off"
                            label={t("trade.stock.part.head.onHand")}
                          />
                          <DataTableHead
                            className="w-25 shrink-0"
                            sort="off"
                            label={t("trade.stock.part.head.minimum")}
                          />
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
                                className="w-27 shrink-0 min-h-10"
                                content="strong"
                                lines="one"
                                value={dataTableRow.value}
                              />
                              <DataTableCell
                                className="w-37.5 shrink-0 min-h-10"
                                content={dataTableRow.content}
                                lines="one"
                                value={dataTableRow.value2}
                              />
                              <DataTableCell
                                className="w-25 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={dataTableRow.value3}
                              />
                            </>
                          }
                        />
                      ))}
                      selectionBar={dataTableSelectionBar}
                    />
                  </div>
                }
              />
            )}
            {!partOpen && (
              <RecordSection
                className="self-stretch md:hidden md:hidden"
                label={t("trade.stock.part.onHandByPlace")}
                content={
                  <div className="flex flex-col gap-3 self-stretch">
                    <DataTable
                      className="self-stretch max-md:overflow-x-auto max-md:*:min-w-fit"
                      selectable={false}
                      heads={
                        <>
                          <DataTableHead
                            className="w-27 shrink-0"
                            sort="off"
                            label={t("trade.stock.part.head.place")}
                          />
                          <DataTableHead
                            className="w-37.5 shrink-0"
                            sort="off"
                            label={t("trade.stock.part.head.onHand")}
                          />
                          <DataTableHead
                            className="w-25 shrink-0"
                            sort="off"
                            label={t("trade.stock.part.head.minimum")}
                          />
                        </>
                      }
                      rows={dataTableRows4.map((dataTableRow) => (
                        <DataTableRow
                          key={dataTableRow.id}
                          className="self-stretch min-h-10"
                          state="default"
                          selectable={false}
                          cells={
                            <>
                              <DataTableCell
                                className="w-27 shrink-0 min-h-10"
                                content="strong"
                                lines="one"
                                value={dataTableRow.value}
                              />
                              <DataTableCell
                                className="w-37.5 shrink-0 min-h-10"
                                content={dataTableRow.content}
                                lines="one"
                                value={dataTableRow.value2}
                              />
                              <DataTableCell
                                className="w-25 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={dataTableRow.value3}
                              />
                            </>
                          }
                        />
                      ))}
                      selectionBar={dataTableSelectionBar}
                    />
                  </div>
                }
              />
            )}
          </>
        )}
        <>
          {((!partOpen && !transferred && !belowMinimum && !empty && !noMatch) ||
            (partOpen && !transferred && !belowMinimum && !empty && !noMatch) ||
            (!partOpen && transferred && !belowMinimum && !empty && !noMatch)) && (
            <PartsFilter className="self-stretch max-md:hidden" count={count} />
          )}
          {!partOpen && !transferred && !belowMinimum && !empty && !noMatch && (
            <div className="flex gap-2 items-center self-stretch md:hidden">
              <Input
                className="min-w-0 flex-1 h-11"
                placeholder={t("trade.stock.search")}
                {...inputInput}
              />
              <Toggle
                className="h-11 min-w-11"
                variant="outline"
                size="touch"
                {...belowMinimumPress}
              >
                {t("trade.stock.filter.belowMinimum", { count: count2 })}
              </Toggle>
            </div>
          )}
          {belowMinimum && (
            <div className="flex gap-2 items-center self-stretch max-md:hidden">
              <Input
                className="w-70 shrink-0 h-9"
                placeholder={t("trade.stock.search")}
                {...inputInput}
              />
              <Select defaultValue={t("trade.stock.filter.place")} {...placeSelect}>
                <SelectTrigger className="w-37.5 shrink-0 h-8" size="sm">
                  <SelectValue>
                    {placeSelect?.value === undefined ? t("trade.stock.filter.place") : undefined}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>{placeOptions}</SelectContent>
              </Select>
              <Toggle
                className="h-8 min-w-8"
                variant="outline"
                size="sm"
                defaultPressed
                {...belowMinimumPress}
              >
                {t("trade.stock.filter.belowMinimum", { count })}
              </Toggle>
            </div>
          )}
          {belowMinimum && (
            <div className="flex gap-2 items-center self-stretch md:hidden">
              <Input
                className="min-w-0 flex-1 h-11"
                placeholder={t("trade.stock.search")}
                {...inputInput}
              />
              <Toggle
                className="h-11 min-w-11"
                variant="outline"
                size="touch"
                defaultPressed
                {...belowMinimumPress}
              >
                {t("trade.stock.filter.belowMinimum", { count })}
              </Toggle>
            </div>
          )}
          {noMatch && (
            <div className="flex gap-2 items-center self-stretch max-md:hidden">
              <Input className="w-70 shrink-0 h-9" defaultValue={query} {...queryInput} />
              <Select defaultValue={t("trade.stock.filter.place")} {...placeSelect}>
                <SelectTrigger className="w-37.5 shrink-0 h-8" size="sm">
                  <SelectValue>
                    {placeSelect?.value === undefined ? t("trade.stock.filter.place") : undefined}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>{placeOptions}</SelectContent>
              </Select>
              <Toggle className="h-8 min-w-8" variant="outline" size="sm" {...belowMinimumPress}>
                {t("trade.stock.filter.belowMinimum", { count })}
              </Toggle>
            </div>
          )}
          {noMatch && (
            <div className="flex gap-2 items-center self-stretch md:hidden">
              <Input className="min-w-0 flex-1 h-11" defaultValue={query} {...queryInput} />
              <Toggle
                className="h-11 min-w-11"
                variant="outline"
                size="touch"
                {...belowMinimumPress}
              >
                {t("trade.stock.filter.belowMinimum", { count })}
              </Toggle>
            </div>
          )}
        </>
        {((!partOpen && !transferred && !belowMinimum && empty && !noMatch) ||
          (!partOpen && !transferred && !belowMinimum && !empty && noMatch)) && (
          <>
            {empty && (
              <EmptyState className="w-128 max-md:hidden" title={t("trade.stock.empty.title")} />
            )}
            {empty && (
              <EmptyState className="self-stretch md:hidden" title={t("trade.stock.empty.title")} />
            )}
            {!empty && (
              <EmptyState
                className="self-stretch max-md:hidden"
                title={t("trade.stock.noMatch.title", { query: query2 })}
                action={
                  <Button className="h-9" variant="default" size="default" {...actionPress}>
                    {t("trade.stock.noMatch.action")}
                  </Button>
                }
              />
            )}
            {!empty && (
              <EmptyState
                className="self-stretch md:hidden"
                title={t("trade.stock.noMatch.title", { query: query2 })}
                action={
                  <Button className="h-11" variant="default" size="touch" {...actionPress}>
                    {t("trade.stock.noMatch.action")}
                  </Button>
                }
              />
            )}
          </>
        )}
        {((!partOpen && !transferred && !belowMinimum && !empty && !noMatch) ||
          (partOpen && !transferred && !belowMinimum && !empty && !noMatch) ||
          (!partOpen && transferred && !belowMinimum && !empty && !noMatch) ||
          (!partOpen && !transferred && belowMinimum && !empty && !noMatch)) && (
          <>
            {!partOpen && !transferred && !belowMinimum && !empty && !noMatch && (
              <QueueGroup
                className="self-stretch md:hidden md:hidden"
                tone="plain"
                hasNote={false}
                label={t("trade.stock.group.belowMinimum")}
                rows={workRows.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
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
                count={count3}
              />
            )}
            {((partOpen && !transferred && !belowMinimum && !empty && !noMatch) ||
              (!partOpen && transferred && !belowMinimum && !empty && !noMatch)) && (
              <QueueGroup
                className="self-stretch md:hidden md:hidden"
                tone="plain"
                hasNote={false}
                label={t("trade.stock.part.bookedJobs")}
                rows={workRows3.map((workRow) => (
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
                count={count2}
              />
            )}
            {belowMinimum && (
              <QueueGroup
                className="self-stretch md:hidden md:hidden"
                tone="plain"
                hasNote={false}
                label={t("trade.stock.group.belowMinimum")}
                rows={workRows.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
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
                count={count2}
              />
            )}
          </>
        )}
        {((partOpen && !transferred && !belowMinimum && !empty && !noMatch) ||
          (!partOpen && transferred && !belowMinimum && !empty && !noMatch)) && (
          <RecordSection
            className="self-stretch md:hidden"
            label={t("trade.stock.part.movements", { days })}
            content={
              <div className="flex flex-col gap-3 self-stretch">
                <History
                  className="self-stretch *:self-stretch w-auto"
                  content={timelineEntries2.map((timelineEntry) => (
                    <TimelineEntry
                      key={timelineEntry.id}
                      className="self-stretch"
                      kind="default"
                      hasBody={false}
                      meta={timelineEntry.meta}
                      what={timelineEntry.what}
                    />
                  ))}
                />
              </div>
            }
          />
        )}
        {partOpen && (
          <PaneActions
            className="self-stretch md:hidden"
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
                  {...transferOtherPress}
                >
                  {t("trade.stock.part.transferOther")}
                </Button>
              </>
            }
          />
        )}
        {!partOpen && !transferred && !belowMinimum && !empty && !noMatch && (
          <QueueGroup
            className="self-stretch md:hidden"
            tone="plain"
            hasNote={false}
            label={t("trade.stock.group.atMinimum")}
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
            count={count4}
          />
        )}
        {((!partOpen && !transferred && !belowMinimum && !empty && !noMatch) ||
          (partOpen && !transferred && !belowMinimum && !empty && !noMatch) ||
          (!partOpen && transferred && !belowMinimum && !empty && !noMatch) ||
          (!partOpen && !transferred && belowMinimum && !empty && !noMatch)) && (
          <>
            {!partOpen && !transferred && !belowMinimum && !empty && !noMatch && (
              <DataTable
                className="self-stretch max-md:hidden max-md:hidden"
                selectable={false}
                heads={
                  <>
                    <DataTableHead
                      className="w-60 shrink-0"
                      sort="off"
                      label={t("trade.stock.head.part")}
                    />
                    <DataTableHead
                      className="w-23 shrink-0"
                      sort="off"
                      label={t("trade.stock.head.unit")}
                    />
                    <DataTableHead
                      className="w-35 shrink-0"
                      sort="off"
                      label={t("trade.stock.head.warehouse")}
                    />
                    <DataTableHead className="w-35 shrink-0" sort="off" label={van} />
                    <DataTableHead className="w-35 shrink-0" sort="off" label={van2} />
                    <DataTableHead className="w-35 shrink-0" sort="off" label={van3} />
                    <DataTableHead
                      className="w-21 shrink-0"
                      sort="off"
                      label={t("trade.stock.head.allPlaces")}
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
                          className="w-60 shrink-0 min-h-10"
                          content="strong"
                          lines="one"
                          value={dataTableRow.value}
                        />
                        <DataTableCell
                          className="w-23 shrink-0 min-h-10"
                          content="text"
                          lines="one"
                          value={dataTableRow.value2}
                        />
                        {dataTableRow.dataTableCells.map((dataTableCell) => (
                          <DataTableCell
                            key={dataTableCell.id}
                            className="w-35 shrink-0 min-h-10"
                            content={dataTableCell.content}
                            lines="one"
                            value={dataTableCell.value}
                          />
                        ))}
                        <DataTableCell
                          className="w-21 shrink-0 min-h-10"
                          content="text"
                          lines="one"
                          value={dataTableRow.value3}
                        />
                      </>
                    }
                  />
                ))}
                selectionBar={dataTableSelectionBar2}
              />
            )}
            {((partOpen && !transferred && !belowMinimum && !empty && !noMatch) ||
              (!partOpen && transferred && !belowMinimum && !empty && !noMatch)) && (
              <DataTable
                className="self-stretch max-md:hidden max-md:hidden"
                selectable={false}
                heads={
                  <>
                    <DataTableHead
                      className="w-60 shrink-0"
                      sort="off"
                      label={t("trade.stock.head.part")}
                    />
                    <DataTableHead
                      className="w-23 shrink-0"
                      sort="off"
                      label={t("trade.stock.head.unit")}
                    />
                    <DataTableHead
                      className="w-35 shrink-0"
                      sort="off"
                      label={t("trade.stock.head.warehouse")}
                    />
                    <DataTableHead className="w-35 shrink-0" sort="off" label={van} />
                    <DataTableHead className="w-35 shrink-0" sort="off" label={van2} />
                    <DataTableHead className="w-35 shrink-0" sort="off" label={van3} />
                    <DataTableHead
                      className="w-21 shrink-0"
                      sort="off"
                      label={t("trade.stock.head.allPlaces")}
                    />
                  </>
                }
                rows={dataTableRows2.map((dataTableRow) => (
                  <DataTableRow
                    key={dataTableRow.id}
                    className="self-stretch min-h-10"
                    state={dataTableRow.state}
                    selectable={false}
                    cells={
                      <>
                        <DataTableCell
                          className="w-60 shrink-0 min-h-10"
                          content="strong"
                          lines="one"
                          value={dataTableRow.value}
                        />
                        <DataTableCell
                          className="w-23 shrink-0 min-h-10"
                          content="text"
                          lines="one"
                          value={dataTableRow.value2}
                        />
                        {dataTableRow.dataTableCells.map((dataTableCell) => (
                          <DataTableCell
                            key={dataTableCell.id}
                            className="w-35 shrink-0 min-h-10"
                            content={dataTableCell.content}
                            lines="one"
                            value={dataTableCell.value}
                          />
                        ))}
                        <DataTableCell
                          className="w-21 shrink-0 min-h-10"
                          content="text"
                          lines="one"
                          value={dataTableRow.value3}
                        />
                      </>
                    }
                  />
                ))}
                selectionBar={dataTableSelectionBar2}
              />
            )}
            {belowMinimum && (
              <DataTable
                className="self-stretch max-md:hidden max-md:hidden"
                selectable={false}
                heads={
                  <>
                    <DataTableHead
                      className="w-60 shrink-0"
                      sort="off"
                      label={t("trade.stock.head.part")}
                    />
                    <DataTableHead
                      className="w-23 shrink-0"
                      sort="off"
                      label={t("trade.stock.head.unit")}
                    />
                    <DataTableHead
                      className="w-35 shrink-0"
                      sort="off"
                      label={t("trade.stock.head.warehouse")}
                    />
                    <DataTableHead className="w-35 shrink-0" sort="off" label={van} />
                    <DataTableHead className="w-35 shrink-0" sort="off" label={van2} />
                    <DataTableHead className="w-35 shrink-0" sort="off" label={van3} />
                    <DataTableHead
                      className="w-21 shrink-0"
                      sort="off"
                      label={t("trade.stock.head.allPlaces")}
                    />
                  </>
                }
                rows={dataTableRows5.map((dataTableRow) => (
                  <DataTableRow
                    key={dataTableRow.id}
                    className="self-stretch min-h-10"
                    state="default"
                    selectable={false}
                    cells={
                      <>
                        <DataTableCell
                          className="w-60 shrink-0 min-h-10"
                          content="strong"
                          lines="one"
                          value={dataTableRow.value}
                        />
                        <DataTableCell
                          className="w-23 shrink-0 min-h-10"
                          content="text"
                          lines="one"
                          value={dataTableRow.value2}
                        />
                        {dataTableRow.dataTableCells.map((dataTableCell) => (
                          <DataTableCell
                            key={dataTableCell.id}
                            className="w-35 shrink-0 min-h-10"
                            content={dataTableCell.content}
                            lines="one"
                            value={dataTableCell.value}
                          />
                        ))}
                        <DataTableCell
                          className="w-21 shrink-0 min-h-10"
                          content="text"
                          lines="one"
                          value={dataTableRow.value3}
                        />
                      </>
                    }
                  />
                ))}
                selectionBar={dataTableSelectionBar2}
              />
            )}
          </>
        )}
      </div>
      {((partOpen && !transferred && !belowMinimum && !empty && !noMatch) ||
        (!partOpen && transferred && !belowMinimum && !empty && !noMatch)) && (
        <>
          {partOpen && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={part}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      {...actionPress}
                    >
                      {label}
                    </Button>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="outline"
                      size="default"
                      {...transferOtherPress}
                    >
                      {t("trade.stock.part.transferOther")}
                    </Button>
                  </>
                }
              >
                {
                  <div className="flex flex-col gap-4 self-stretch">
                    <RecordSection
                      className="self-stretch"
                      label={t("trade.stock.part.onHandByPlace")}
                      content={
                        <div className="flex flex-col gap-3 self-stretch">
                          <DataTable
                            className="self-stretch max-md:overflow-x-auto max-md:*:min-w-fit"
                            selectable={false}
                            heads={
                              <>
                                <DataTableHead
                                  className="w-26.25 shrink-0"
                                  sort="off"
                                  label={t("trade.stock.part.head.place")}
                                />
                                <DataTableHead
                                  className="w-37.5 shrink-0"
                                  sort="off"
                                  label={t("trade.stock.part.head.onHand")}
                                />
                                <DataTableHead
                                  className="w-24 shrink-0"
                                  sort="off"
                                  label={t("trade.stock.part.head.minimum")}
                                />
                              </>
                            }
                            rows={
                              <>
                                <DataTableRow
                                  className="self-stretch min-h-10"
                                  state="default"
                                  selectable={false}
                                  cells={
                                    <>
                                      <DataTableCell
                                        className="w-26.25 shrink-0 min-h-10"
                                        content="strong"
                                        lines="one"
                                        value={t("trade.stock.head.warehouse")}
                                      />
                                      <DataTableCell
                                        className="w-37.5 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value115}
                                      />
                                      <DataTableCell
                                        className="w-24 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value116}
                                      />
                                    </>
                                  }
                                />
                                <DataTableRow
                                  className="self-stretch min-h-10"
                                  state="default"
                                  selectable={false}
                                  cells={
                                    <>
                                      <DataTableCell
                                        className="w-26.25 shrink-0 min-h-10"
                                        content="strong"
                                        lines="one"
                                        value={van4}
                                      />
                                      <DataTableCell
                                        className="w-37.5 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value117}
                                      />
                                      <DataTableCell
                                        className="w-24 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value118}
                                      />
                                    </>
                                  }
                                />
                                <DataTableRow
                                  className="self-stretch min-h-10"
                                  state="default"
                                  selectable={false}
                                  cells={
                                    <>
                                      <DataTableCell
                                        className="w-26.25 shrink-0 min-h-10"
                                        content="strong"
                                        lines="one"
                                        value={van5}
                                      />
                                      <DataTableCell
                                        className="w-37.5 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value119}
                                      />
                                      <DataTableCell
                                        className="w-24 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value120}
                                      />
                                    </>
                                  }
                                />
                                <DataTableRow
                                  className="self-stretch min-h-10"
                                  state="default"
                                  selectable={false}
                                  cells={
                                    <>
                                      <DataTableCell
                                        className="w-26.25 shrink-0 min-h-10"
                                        content="strong"
                                        lines="one"
                                        value={van6}
                                      />
                                      <DataTableCell
                                        className="w-37.5 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value121}
                                      />
                                      <DataTableCell
                                        className="w-24 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value122}
                                      />
                                    </>
                                  }
                                />
                              </>
                            }
                            selectionBar={dataTableSelectionBar3}
                          />
                        </div>
                      }
                    />
                    <QueueGroup
                      className="self-stretch"
                      tone="plain"
                      hasNote={false}
                      label={t("trade.stock.part.bookedJobs")}
                      rows={workRows3.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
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
                      count={count2}
                    />
                    <RecordSection
                      className="self-stretch"
                      label={t("trade.stock.part.movements", { days })}
                      content={
                        <div className="flex flex-col gap-3 self-stretch">
                          <History
                            className="self-stretch *:self-stretch w-auto"
                            content={timelineEntries.map((timelineEntry) => (
                              <TimelineEntry
                                key={timelineEntry.id}
                                className="self-stretch"
                                kind="default"
                                hasBody={false}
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
              </ItemSheet>
            </AtWidth>
          )}
          {!partOpen && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={part}
                description={description}
              >
                {
                  <div className="flex flex-col gap-4 self-stretch">
                    <RecordSection
                      className="self-stretch"
                      label={t("trade.stock.part.onHandByPlace")}
                      content={
                        <div className="flex flex-col gap-3 self-stretch">
                          <DataTable
                            className="self-stretch max-md:overflow-x-auto max-md:*:min-w-fit"
                            selectable={false}
                            heads={
                              <>
                                <DataTableHead
                                  className="w-26.25 shrink-0"
                                  sort="off"
                                  label={t("trade.stock.part.head.place")}
                                />
                                <DataTableHead
                                  className="w-37.5 shrink-0"
                                  sort="off"
                                  label={t("trade.stock.part.head.onHand")}
                                />
                                <DataTableHead
                                  className="w-24 shrink-0"
                                  sort="off"
                                  label={t("trade.stock.part.head.minimum")}
                                />
                              </>
                            }
                            rows={
                              <>
                                <DataTableRow
                                  className="self-stretch min-h-10"
                                  state="default"
                                  selectable={false}
                                  cells={
                                    <>
                                      <DataTableCell
                                        className="w-26.25 shrink-0 min-h-10"
                                        content="strong"
                                        lines="one"
                                        value={t("trade.stock.head.warehouse")}
                                      />
                                      <DataTableCell
                                        className="w-37.5 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value117}
                                      />
                                      <DataTableCell
                                        className="w-24 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value115}
                                      />
                                    </>
                                  }
                                />
                                <DataTableRow
                                  className="self-stretch min-h-10"
                                  state="default"
                                  selectable={false}
                                  cells={
                                    <>
                                      <DataTableCell
                                        className="w-26.25 shrink-0 min-h-10"
                                        content="strong"
                                        lines="one"
                                        value={van4}
                                      />
                                      <DataTableCell
                                        className="w-37.5 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value123}
                                      />
                                      <DataTableCell
                                        className="w-24 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value116}
                                      />
                                    </>
                                  }
                                />
                                <DataTableRow
                                  className="self-stretch min-h-10"
                                  state="default"
                                  selectable={false}
                                  cells={
                                    <>
                                      <DataTableCell
                                        className="w-26.25 shrink-0 min-h-10"
                                        content="strong"
                                        lines="one"
                                        value={van5}
                                      />
                                      <DataTableCell
                                        className="w-37.5 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value118}
                                      />
                                      <DataTableCell
                                        className="w-24 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value119}
                                      />
                                    </>
                                  }
                                />
                                <DataTableRow
                                  className="self-stretch min-h-10"
                                  state="default"
                                  selectable={false}
                                  cells={
                                    <>
                                      <DataTableCell
                                        className="w-26.25 shrink-0 min-h-10"
                                        content="strong"
                                        lines="one"
                                        value={van6}
                                      />
                                      <DataTableCell
                                        className="w-37.5 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value120}
                                      />
                                      <DataTableCell
                                        className="w-24 shrink-0 min-h-10"
                                        content="text"
                                        lines="one"
                                        value={value121}
                                      />
                                    </>
                                  }
                                />
                              </>
                            }
                            selectionBar={dataTableSelectionBar3}
                          />
                        </div>
                      }
                    />
                    <QueueGroup
                      className="self-stretch"
                      tone="plain"
                      hasNote={false}
                      label={t("trade.stock.part.bookedJobs")}
                      rows={workRows3.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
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
                      count={count2}
                    />
                    <RecordSection
                      className="self-stretch"
                      label={t("trade.stock.part.movements", { days })}
                      content={
                        <div className="flex flex-col gap-3 self-stretch">
                          <History
                            className="self-stretch *:self-stretch w-auto"
                            content={timelineEntries.map((timelineEntry) => (
                              <TimelineEntry
                                key={timelineEntry.id}
                                className="self-stretch"
                                kind="default"
                                hasBody={false}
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
              </ItemSheet>
            </AtWidth>
          )}
        </>
      )}
      {/* When transferred: On the action that raises it: toast.success(t("trade.stock.toast.transferAskedFor", { count: count3, part: part2, from, to }), { description: t("trade.stock.toast.toSend", { person }), action: undoAction }) */}
    </div>
  );
}
