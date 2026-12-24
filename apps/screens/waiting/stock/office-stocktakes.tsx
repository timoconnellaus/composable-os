import { formatDay, formatDayTime, formatMinor } from "@composable-os/client";
import { AtWidth } from "@composable-os/ui/components/at-width";
import { Button } from "@composable-os/ui/components/button";
import {
  DataTable,
  DataTableCell,
  DataTableHead,
  DataTableRow,
} from "@composable-os/ui/components/data-table";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@composable-os/ui/components/field";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
import { ListAndItem, PaneActions, PaneHeading } from "@composable-os/ui/components/list-and-item";
import { MessageDraft } from "@composable-os/ui/components/messages";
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
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { History } from "../../../../packs/jobs/blocks/jobs-parts/history";
import { t } from "./messages/en";

export interface OfficeStocktakesViewDataTableCell {
  id: string;
  value: ComponentProps<typeof DataTableCell>["value"];
  content: NonNullable<ComponentProps<typeof DataTableCell>["content"]>;
}

export interface OfficeStocktakesViewDataTableRow {
  id: string;
  value: number;
  dataTableCells: OfficeStocktakesViewDataTableCell[];
}

export interface OfficeStocktakesViewTimelineEntry {
  id: string;
  meta: string;
  what: string;
  kind: NonNullable<ComponentProps<typeof TimelineEntry>["kind"]>;
}

export interface OfficeStocktakesViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
  state: NonNullable<ComponentProps<typeof WorkRow>["state"]>;
  divider: boolean;
}

export interface OfficeStocktakesViewWorkRow2 {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
}

export interface OfficeStocktakesViewWorkRow3 {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface OfficeStocktakesViewDataTableRow2 {
  id: string;
  value: ComponentProps<typeof DataTableCell>["value"];
  value2: ComponentProps<typeof DataTableCell>["value"];
  value3: string;
  value4: number;
}

export interface OfficeStocktakesViewWorkRow4 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
  state: NonNullable<ComponentProps<typeof WorkRow>["state"]>;
  divider: boolean;
}

export interface OfficeStocktakesViewDataTableRow3 {
  id: string;
  value: string;
  value2: ComponentProps<typeof DataTableCell>["value"];
  value3: ComponentProps<typeof DataTableCell>["value"];
  value4: string;
  value5: string;
}

export interface OfficeStocktakesViewTimelineEntry2 {
  id: string;
  meta: string;
  what: string;
}

export interface OfficeStocktakesViewWorkRow5 {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface OfficeStocktakesViewDataTableRow4 {
  id: string;
  value: string;
  value2: ComponentProps<typeof DataTableCell>["value"];
}

export interface OfficeStocktakesViewProps {
  nothingOpen?: boolean;
  difference?: boolean;
  addToJob?: boolean;
  finished?: boolean;
  newStocktake?: boolean;
  refused?: boolean;
  noDifferences?: boolean;
  empty?: boolean;
  writtenOff?: boolean;
  notFinished?: boolean;
  newPress?: Partial<ComponentProps<typeof Button>>;
  countAgainPress?: Partial<ComponentProps<typeof Button>>;
  place: string;
  day: string;
  person: string;
  title: string;
  currency: string;
  dataTableRows: OfficeStocktakesViewDataTableRow[];
  timelineEntries: OfficeStocktakesViewTimelineEntry[];
  place2: string;
  day2: string;
  addToJobPress?: Partial<ComponentProps<typeof Button>>;
  clearLabel: string;
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  workRows: OfficeStocktakesViewWorkRow[];
  count: number;
  workRows2: OfficeStocktakesViewWorkRow2[];
  count2: number;
  workRows3: OfficeStocktakesViewWorkRow3[];
  count3: number;
  workRows4: OfficeStocktakesViewWorkRow3[];
  description: string;
  dataTableRows2: OfficeStocktakesViewDataTableRow2[];
  label: string;
  count4: number;
  part: string;
  label2: string;
  actionPress?: Partial<ComponentProps<typeof Button>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  place3: string;
  day3: string;
  workRows5: OfficeStocktakesViewWorkRow4[];
  count5: number;
  description2: string;
  workRows6: OfficeStocktakesViewWorkRow4[];
  time: string;
  parts: number;
  differences: number;
  date: string;
  dataTableRows3: OfficeStocktakesViewDataTableRow3[];
  timelineEntries2: OfficeStocktakesViewTimelineEntry2[];
  workRows7: OfficeStocktakesViewWorkRow5[];
  name: string;
  sendPress?: Partial<ComponentProps<typeof Button>>;
  placeToCount: string;
  placeSelect?: Partial<ComponentProps<typeof Select>>;
  days: number;
  countedBy: string;
  countedBySelect?: Partial<ComponentProps<typeof Select>>;
  person2: string;
  workRows8: OfficeStocktakesViewWorkRow2[];
  when: string;
  timeZone: string | null;
  counted: number;
  dataTableRows4: OfficeStocktakesViewDataTableRow4[];
  remindPress?: Partial<ComponentProps<typeof Button>>;
  text: string;
  name2: string;
  name3: string;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
  dataTableSelectionBar?: ComponentProps<typeof DataTable>["selectionBar"];
  dataTableSelectionBar2?: ComponentProps<typeof DataTable>["selectionBar"];
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
  placeOptions?: ReactNode;
  countedByOptions?: ReactNode;
}

export function OfficeStocktakesView({
  nothingOpen = false,
  difference = false,
  addToJob = false,
  finished = false,
  newStocktake = false,
  refused = false,
  noDifferences = false,
  empty = false,
  writtenOff = false,
  notFinished = false,
  newPress,
  countAgainPress,
  place,
  day,
  person,
  title,
  currency,
  dataTableRows,
  timelineEntries,
  place2,
  day2,
  addToJobPress,
  clearLabel,
  buttonPress,
  workRows,
  count,
  workRows2,
  count2,
  workRows3,
  count3,
  workRows4,
  description,
  dataTableRows2,
  label,
  count4,
  part,
  label2,
  actionPress,
  cancelPress,
  place3,
  day3,
  workRows5,
  count5,
  description2,
  workRows6,
  time,
  parts,
  differences,
  date,
  dataTableRows3,
  timelineEntries2,
  workRows7,
  name,
  sendPress,
  placeToCount,
  placeSelect,
  days,
  countedBy,
  countedBySelect,
  person2,
  workRows8,
  when,
  timeZone,
  counted,
  dataTableRows4,
  remindPress,
  text,
  name2,
  name3,
  pageHeaderHref,
  dataTableSelectionBar,
  dataTableSelectionBar2,
  itemSheetOnOpenChange,
  placeOptions,
  countedByOptions,
}: OfficeStocktakesViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          title={t("trade.stockTakes.title")}
          count={false}
          actions={
            <Button className="h-9" variant="default" size="default" {...newPress}>
              <PlusIcon />
              {t("trade.stockTakes.new")}
            </Button>
          }
        />
        {((!nothingOpen &&
          !difference &&
          !addToJob &&
          !finished &&
          !newStocktake &&
          !refused &&
          !noDifferences &&
          !empty &&
          !writtenOff &&
          !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            empty &&
            !writtenOff &&
            !notFinished)) && (
          <PageHeader
            className="self-stretch md:hidden"
            title={t("trade.stockTakes.title")}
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
        {((!nothingOpen &&
          difference &&
          !addToJob &&
          !finished &&
          !newStocktake &&
          !refused &&
          !noDifferences &&
          !empty &&
          !writtenOff &&
          !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            writtenOff &&
            !notFinished)) && (
          <PageHeader
            className="self-stretch md:hidden"
            title={title}
            description={description}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {t("trade.stockTakes.back")}
              </PageBack>
            }
          />
        )}
        {addToJob && (
          <PageHeader
            className="self-stretch md:hidden"
            title={title}
            description={description2}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {t("trade.stockTakes.back")}
              </PageBack>
            }
          />
        )}
        {finished && (
          <PageHeader
            className="self-stretch md:hidden"
            title={t("trade.stockTakes.stockTake.title", {
              place,
              date: formatDay(date, { weekday: "short", year: false }),
            })}
            description={description}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {t("trade.stockTakes.back")}
              </PageBack>
            }
          />
        )}
        {notFinished && (
          <PageHeader
            className="self-stretch md:hidden"
            title={t("trade.stockTakes.stockTake.titleNotFinished", { place })}
            description={description}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {t("trade.stockTakes.back")}
              </PageBack>
            }
          />
        )}
      </>
      <div
        className={cn(
          "flex flex-col md:px-6 self-stretch max-md:px-4",
          !noDifferences && "md:gap-4",
          empty && "max-md:gap-4 md:py-12 items-center max-md:py-8",
          !empty && "md:pt-5 md:pb-8 items-start max-md:gap-5 max-md:pt-4 max-md:pb-6",
          noDifferences && "md:gap-5",
        )}
      >
        {((!nothingOpen &&
          !difference &&
          !addToJob &&
          !finished &&
          !newStocktake &&
          !refused &&
          noDifferences &&
          !empty &&
          !writtenOff &&
          !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            empty &&
            !writtenOff &&
            !notFinished)) && (
          <>
            {noDifferences && (
              <EmptyState
                className="self-stretch"
                title={t("trade.stockTakes.noneWaiting.title")}
                description={t("trade.stockTakes.empty.allFinished")}
              />
            )}
            {!noDifferences && (
              <EmptyState
                className="w-128 max-md:hidden"
                title={t("trade.stockTakes.empty.title")}
              />
            )}
            {!noDifferences && (
              <EmptyState
                className="self-stretch md:hidden"
                title={t("trade.stockTakes.empty.title")}
              />
            )}
          </>
        )}
        {((!nothingOpen &&
          difference &&
          !addToJob &&
          !finished &&
          !newStocktake &&
          !refused &&
          !noDifferences &&
          !empty &&
          !writtenOff &&
          !notFinished) ||
          (!nothingOpen &&
            !difference &&
            addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            notFinished)) && (
          <>
            {!notFinished && (
              <DataTable
                className="self-stretch md:hidden max-md:overflow-x-auto max-md:*:min-w-fit"
                selectable={false}
                heads={
                  <>
                    <DataTableHead
                      className="w-22.5 shrink-0"
                      sort="off"
                      label={t("trade.stockTakes.difference.head.recorded")}
                    />
                    <DataTableHead
                      className="w-21 shrink-0"
                      sort="off"
                      label={t("trade.stockTakes.difference.head.counted")}
                    />
                    <DataTableHead
                      className="w-25 shrink-0"
                      sort="off"
                      label={t("trade.stockTakes.difference.head.difference")}
                    />
                    <DataTableHead
                      className="w-21 shrink-0"
                      sort="off"
                      label={t("trade.stockTakes.difference.head.atCost")}
                    />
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
                          className="w-22.5 shrink-0 min-h-10"
                          content="text"
                          lines="one"
                          value={dataTableRow.value}
                        />
                        <DataTableCell
                          className="w-21 shrink-0 min-h-10"
                          content="text"
                          lines="one"
                          value={dataTableRow.value2}
                        />
                        <DataTableCell
                          className="w-25 shrink-0 min-h-10"
                          content="strong"
                          lines="one"
                          value={dataTableRow.value3}
                        />
                        <DataTableCell
                          className="w-21 shrink-0 min-h-10"
                          content="text"
                          lines="one"
                          value={formatMinor(dataTableRow.value4, currency)}
                        />
                      </>
                    }
                  />
                ))}
                selectionBar={dataTableSelectionBar}
              />
            )}
            {notFinished && (
              <DataTable
                className="self-stretch md:hidden max-md:overflow-x-auto max-md:*:min-w-fit"
                selectable={false}
                heads={
                  <>
                    <DataTableHead
                      className="w-52 shrink-0"
                      sort="off"
                      label={t("trade.stockTakes.stockTake.left.head.part")}
                    />
                    <DataTableHead
                      className="w-37.5 shrink-0"
                      sort="off"
                      label={t("trade.stockTakes.stockTake.left.head.recorded", { place: place2 })}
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
                          className="w-52 shrink-0 min-h-10"
                          content="strong"
                          lines="one"
                          value={dataTableRow.value}
                        />
                        <DataTableCell
                          className="w-37.5 shrink-0 min-h-10"
                          content="text"
                          lines="one"
                          value={dataTableRow.value2}
                        />
                      </>
                    }
                  />
                ))}
                selectionBar={dataTableSelectionBar}
              />
            )}
          </>
        )}
        <>
          {((!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished) ||
            (!nothingOpen &&
              !difference &&
              !addToJob &&
              !finished &&
              newStocktake &&
              !refused &&
              !noDifferences &&
              !empty &&
              !writtenOff &&
              !notFinished) ||
            (!nothingOpen &&
              !difference &&
              !addToJob &&
              !finished &&
              !newStocktake &&
              refused &&
              !noDifferences &&
              !empty &&
              !writtenOff &&
              !notFinished)) && (
            <QueueGroup
              className="self-stretch md:hidden"
              tone="plain"
              hasNote={false}
              label={t("trade.stockTakes.group.differencesToCheck")}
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
          {finished && (
            <QueueGroup
              className="self-stretch md:hidden"
              tone="plain"
              hasNote={false}
              label={t("trade.stockTakes.stockTake.differences")}
              rows={workRows7.map((workRow) => (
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
          {noDifferences && (
            <QueueGroup
              className="self-stretch"
              tone="plain"
              hasNote={false}
              label={t("trade.stockTakes.group.finished")}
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
              count={count}
            />
          )}
        </>
        {((!nothingOpen &&
          difference &&
          !addToJob &&
          !finished &&
          !newStocktake &&
          !refused &&
          !noDifferences &&
          !empty &&
          !writtenOff &&
          !notFinished) ||
          (!nothingOpen &&
            !difference &&
            addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            notFinished)) && (
          <>
            {difference && (
              <RecordSection
                className="self-stretch md:hidden md:hidden"
                label={t("trade.stockTakes.difference.movements", {
                  place,
                  day: formatDay(day, { weekday: "short", year: false }),
                })}
                content={
                  <div className="flex flex-col gap-3 self-stretch">
                    <History
                      className="self-stretch *:self-stretch w-auto"
                      content={timelineEntries.map((timelineEntry) => (
                        <TimelineEntry
                          key={timelineEntry.id}
                          className="self-stretch"
                          kind={timelineEntry.kind}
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
            {((!nothingOpen &&
              !difference &&
              addToJob &&
              !finished &&
              !newStocktake &&
              !refused &&
              !noDifferences &&
              !empty &&
              !writtenOff &&
              !notFinished) ||
              (!nothingOpen &&
                !difference &&
                !addToJob &&
                !finished &&
                !newStocktake &&
                !refused &&
                !noDifferences &&
                !empty &&
                writtenOff &&
                !notFinished)) && (
              <RecordSection
                className="self-stretch md:hidden md:hidden"
                label={t("trade.stockTakes.difference.movements", {
                  place,
                  day: formatDay(day2, { weekday: "short", year: false }),
                })}
                content={
                  <div className="flex flex-col gap-3 self-stretch">
                    <History
                      className="self-stretch *:self-stretch w-auto"
                      content={timelineEntries.map((timelineEntry) => (
                        <TimelineEntry
                          key={timelineEntry.id}
                          className="self-stretch"
                          kind={timelineEntry.kind}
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
            {finished && (
              <RecordSection
                className="self-stretch md:hidden md:hidden"
                label={t("trade.stockTakes.stockTake.history")}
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
            {notFinished && (
              <RecordSection
                className="self-stretch md:hidden md:hidden"
                label={t("trade.stockTakes.stockTake.reminder", { name: name3 })}
                content={
                  <div className="flex flex-col gap-3 self-stretch">
                    <MessageDraft
                      className="self-stretch"
                      actions={
                        <Button
                          className="h-11 self-stretch min-w-11 w-auto"
                          variant="default"
                          size="touch"
                          {...remindPress}
                        >
                          {t("trade.stockTakes.stockTake.remind", { name })}
                        </Button>
                      }
                      hasActions
                      hasAttached={false}
                      hasSubject={false}
                      text={text}
                      to={t("trade.stockTakes.stockTake.remindTo", { name: name2 })}
                    />
                  </div>
                }
              />
            )}
          </>
        )}
        {((!nothingOpen &&
          difference &&
          !addToJob &&
          !finished &&
          !newStocktake &&
          !refused &&
          !noDifferences &&
          !empty &&
          !writtenOff &&
          !notFinished) ||
          (!nothingOpen &&
            !difference &&
            addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            notFinished)) && (
          <>
            {difference && (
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
                      {clearLabel}
                    </Button>
                    <Button
                      className="h-11 self-stretch min-w-11 w-auto"
                      variant="outline"
                      size="touch"
                      {...countAgainPress}
                    >
                      {t("trade.stockTakes.difference.countAgain")}
                    </Button>
                    <Button
                      className="h-11 self-stretch min-w-11 w-auto"
                      variant="outline"
                      size="touch"
                      {...addToJobPress}
                    >
                      {t("trade.stockTakes.difference.addToJob")}
                    </Button>
                  </>
                }
              />
            )}
            {addToJob && (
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
                      {...countAgainPress}
                    >
                      {t("trade.stockTakes.difference.countAgain")}
                    </Button>
                    <Button
                      className="h-11 self-stretch min-w-11 w-auto"
                      variant="outline"
                      size="touch"
                      {...addToJobPress}
                    >
                      {t("trade.stockTakes.difference.addToJob")}
                    </Button>
                  </>
                }
              />
            )}
            {writtenOff && (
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
                      {clearLabel}
                    </Button>
                    <Button
                      className="h-11 self-stretch min-w-11 w-auto"
                      variant="outline"
                      size="touch"
                      {...countAgainPress}
                    >
                      {t("trade.stockTakes.difference.countAgain")}
                    </Button>
                  </>
                }
              />
            )}
            {notFinished && (
              <PaneActions
                className="self-stretch md:hidden md:hidden"
                layout="stacked"
                content={
                  <Button
                    className="h-11 self-stretch min-w-11 w-auto"
                    variant="outline"
                    size="touch"
                    {...cancelPress}
                  >
                    {t("trade.stockTakes.stockTake.cancel")}
                  </Button>
                }
              />
            )}
          </>
        )}
        {((!nothingOpen &&
          !difference &&
          !addToJob &&
          !finished &&
          !newStocktake &&
          !refused &&
          !noDifferences &&
          !empty &&
          !writtenOff &&
          !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished)) && (
          <QueueGroup
            className="self-stretch md:hidden"
            tone="plain"
            hasNote={false}
            label={t("trade.stockTakes.group.notFinished")}
            rows={workRows2.map((workRow) => (
              <WorkRow
                key={workRow.id}
                className="self-stretch"
                state="default"
                divider={false}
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
        {!nothingOpen &&
          !difference &&
          !addToJob &&
          !finished &&
          !newStocktake &&
          !refused &&
          !noDifferences &&
          !empty &&
          !writtenOff &&
          !notFinished && (
            <QueueGroup
              className="self-stretch md:hidden"
              tone="plain"
              hasNote={false}
              label={t("trade.stockTakes.group.finished")}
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
        {((!nothingOpen &&
          !difference &&
          !addToJob &&
          !finished &&
          !newStocktake &&
          !refused &&
          !noDifferences &&
          !empty &&
          !writtenOff &&
          !notFinished) ||
          (nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            writtenOff &&
            !notFinished) ||
          (!nothingOpen &&
            !difference &&
            !addToJob &&
            !finished &&
            !newStocktake &&
            !refused &&
            !noDifferences &&
            !empty &&
            !writtenOff &&
            notFinished)) && (
          <>
            {((!nothingOpen &&
              !difference &&
              !addToJob &&
              !finished &&
              !newStocktake &&
              !refused &&
              !noDifferences &&
              !empty &&
              !writtenOff &&
              !notFinished) ||
              (!nothingOpen &&
                !difference &&
                !addToJob &&
                !finished &&
                newStocktake &&
                !refused &&
                !noDifferences &&
                !empty &&
                !writtenOff &&
                !notFinished) ||
              (!nothingOpen &&
                !difference &&
                !addToJob &&
                !finished &&
                !newStocktake &&
                refused &&
                !noDifferences &&
                !empty &&
                !writtenOff &&
                !notFinished)) && (
              <ListAndItem
                className="self-stretch max-md:hidden max-md:hidden"
                listWidth="narrow"
                item={
                  <>
                    <PaneHeading
                      className="self-stretch w-auto"
                      actions={
                        <Button className="h-8" variant="outline" size="sm" {...countAgainPress}>
                          {t("trade.stockTakes.difference.countAgain")}
                        </Button>
                      }
                      hasSubtitle
                      subtitle={t("trade.stockTakes.pane.stocktakeOn", {
                        place,
                        day: formatDay(day, { weekday: "short", year: false }),
                        person,
                      })}
                      title={title}
                    />
                    <DataTable
                      className="self-stretch max-md:overflow-x-auto max-md:*:min-w-fit"
                      selectable={false}
                      heads={
                        <>
                          <DataTableHead
                            className="w-37.5 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.difference.head.recorded")}
                          />
                          <DataTableHead
                            className="w-37.5 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.difference.head.counted")}
                          />
                          <DataTableHead
                            className="w-37.5 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.difference.head.difference")}
                          />
                          <DataTableHead
                            className="w-40.5 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.difference.head.atCost")}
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
                              {dataTableRow.dataTableCells.map((dataTableCell) => (
                                <DataTableCell
                                  key={dataTableCell.id}
                                  className="w-37.5 shrink-0 min-h-10"
                                  content={dataTableCell.content}
                                  lines="one"
                                  value={dataTableCell.value}
                                />
                              ))}
                              <DataTableCell
                                className="w-40.5 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={formatMinor(dataTableRow.value, currency)}
                              />
                            </>
                          }
                        />
                      ))}
                      selectionBar={dataTableSelectionBar2}
                    />
                    <RecordSection
                      className="self-stretch"
                      label={t("trade.stockTakes.difference.movements", {
                        place: place2,
                        day: formatDay(day2, { weekday: "short", year: false }),
                      })}
                      content={
                        <div className="flex flex-col gap-3 self-stretch">
                          <History
                            className="self-stretch *:self-stretch w-auto"
                            content={timelineEntries.map((timelineEntry) => (
                              <TimelineEntry
                                key={timelineEntry.id}
                                className="self-stretch"
                                kind={timelineEntry.kind}
                                hasBody={false}
                                meta={timelineEntry.meta}
                                what={timelineEntry.what}
                              />
                            ))}
                          />
                        </div>
                      }
                    />
                    <PaneActions
                      className="desk:h-auto self-stretch"
                      layout="row"
                      content={
                        <>
                          <Button
                            className="h-9"
                            variant="outline"
                            size="default"
                            {...addToJobPress}
                          >
                            {t("trade.stockTakes.difference.addToJob")}
                          </Button>
                          <Button className="h-9" variant="default" size="default" {...buttonPress}>
                            {clearLabel}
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
                      label={t("trade.stockTakes.group.differencesToCheck")}
                      rows={workRows.map((workRow) => (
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
                      count={count}
                    />
                    <QueueGroup
                      className="self-stretch"
                      tone="plain"
                      hasNote={false}
                      label={t("trade.stockTakes.group.notFinished")}
                      rows={workRows2.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="default"
                          divider={false}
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
                      label={t("trade.stockTakes.group.finished")}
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
            {nothingOpen && (
              <ListAndItem
                className="self-stretch max-md:hidden max-md:hidden"
                listWidth="full"
                list={
                  <>
                    <QueueGroup
                      className="self-stretch"
                      tone="plain"
                      hasNote={false}
                      label={t("trade.stockTakes.group.differencesToCheck")}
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
                      count={count}
                    />
                    <QueueGroup
                      className="self-stretch"
                      tone="plain"
                      hasNote={false}
                      label={t("trade.stockTakes.group.notFinished")}
                      rows={workRows2.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="default"
                          divider={false}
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
                      label={t("trade.stockTakes.group.finished")}
                      rows={workRows4.map((workRow) => (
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
            {addToJob && (
              <ListAndItem
                className="self-stretch max-md:hidden max-md:hidden"
                listWidth="narrow"
                item={
                  <>
                    <PaneHeading
                      className="self-stretch w-auto"
                      actions={
                        <Button className="h-8" variant="outline" size="sm" {...countAgainPress}>
                          {t("trade.stockTakes.difference.countAgain")}
                        </Button>
                      }
                      hasSubtitle
                      subtitle={t("trade.stockTakes.pane.stocktakeOn", {
                        place,
                        day: formatDay(day, { weekday: "short", year: false }),
                        person,
                      })}
                      title={title}
                    />
                    <DataTable
                      className="self-stretch max-md:overflow-x-auto max-md:*:min-w-fit"
                      selectable={false}
                      heads={
                        <>
                          <DataTableHead
                            className="w-37.5 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.difference.head.recorded")}
                          />
                          <DataTableHead
                            className="w-37.5 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.difference.head.counted")}
                          />
                          <DataTableHead
                            className="w-37.5 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.difference.head.difference")}
                          />
                          <DataTableHead
                            className="w-40.5 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.difference.head.atCost")}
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
                              {dataTableRow.dataTableCells.map((dataTableCell) => (
                                <DataTableCell
                                  key={dataTableCell.id}
                                  className="w-37.5 shrink-0 min-h-10"
                                  content={dataTableCell.content}
                                  lines="one"
                                  value={dataTableCell.value}
                                />
                              ))}
                              <DataTableCell
                                className="w-40.5 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={formatMinor(dataTableRow.value, currency)}
                              />
                            </>
                          }
                        />
                      ))}
                      selectionBar={dataTableSelectionBar2}
                    />
                    <RecordSection
                      className="self-stretch"
                      label={t("trade.stockTakes.difference.movements", {
                        place: place2,
                        day: formatDay(day2, { weekday: "short", year: false }),
                      })}
                      content={
                        <div className="flex flex-col gap-3 self-stretch">
                          <History
                            className="self-stretch *:self-stretch w-auto"
                            content={timelineEntries.map((timelineEntry) => (
                              <TimelineEntry
                                key={timelineEntry.id}
                                className="self-stretch"
                                kind={timelineEntry.kind}
                                hasBody={false}
                                meta={timelineEntry.meta}
                                what={timelineEntry.what}
                              />
                            ))}
                          />
                        </div>
                      }
                    />
                    <PaneActions
                      className="desk:h-auto self-stretch"
                      layout="row"
                      content={
                        <>
                          <Button
                            className="h-9"
                            variant="outline"
                            size="default"
                            {...addToJobPress}
                          >
                            {t("trade.stockTakes.difference.addToJob")}
                          </Button>
                          <Button className="h-9" variant="default" size="default" {...buttonPress}>
                            {label}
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
                      label={t("trade.stockTakes.group.differencesToCheck")}
                      rows={workRows.map((workRow) => (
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
                      count={count}
                    />
                    <QueueGroup
                      className="self-stretch"
                      tone="plain"
                      hasNote={false}
                      label={t("trade.stockTakes.group.notFinished")}
                      rows={workRows2.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="default"
                          divider={false}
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
                      label={t("trade.stockTakes.group.finished")}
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
            {finished && (
              <ListAndItem
                className="self-stretch max-md:hidden max-md:hidden"
                listWidth="narrow"
                item={
                  <>
                    <PaneHeading
                      className="self-stretch w-auto"
                      hasSubtitle
                      subtitle={t("trade.stockTakes.pane.countedBy", {
                        person,
                        time,
                        parts,
                        differences,
                      })}
                      title={t("trade.stockTakes.stockTake.title", {
                        place,
                        date: formatDay(date, { weekday: "short", year: false }),
                      })}
                    />
                    <DataTable
                      className="self-stretch max-md:overflow-x-auto max-md:*:min-w-fit"
                      selectable={false}
                      heads={
                        <>
                          <DataTableHead
                            className="w-47 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.stockTake.head.part")}
                          />
                          <DataTableHead
                            className="w-20.5 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.stockTake.head.recorded")}
                          />
                          <DataTableHead
                            className="w-19 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.stockTake.head.counted")}
                          />
                          <DataTableHead
                            className="w-21.5 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.stockTake.head.difference")}
                          />
                          <DataTableHead
                            sort="off"
                            label={t("trade.stockTakes.stockTake.head.whatWasDone")}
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
                                className="w-47 shrink-0 min-h-10"
                                content="strong"
                                lines="one"
                                value={dataTableRow.value}
                              />
                              <DataTableCell
                                className="w-20.5 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={dataTableRow.value2}
                              />
                              <DataTableCell
                                className="w-19 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={dataTableRow.value3}
                              />
                              <DataTableCell
                                className="w-21.5 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={dataTableRow.value4}
                              />
                              <DataTableCell
                                className="w-45 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={dataTableRow.value5}
                              />
                            </>
                          }
                        />
                      ))}
                      selectionBar={dataTableSelectionBar2}
                    />
                    <RecordSection
                      className="self-stretch"
                      label={t("trade.stockTakes.stockTake.history")}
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
                  </>
                }
                list={
                  <>
                    <QueueGroup
                      className="self-stretch"
                      tone="plain"
                      hasNote={false}
                      label={t("trade.stockTakes.group.differencesToCheck")}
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
                      count={count}
                    />
                    <QueueGroup
                      className="self-stretch"
                      tone="plain"
                      hasNote={false}
                      label={t("trade.stockTakes.group.notFinished")}
                      rows={workRows2.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="default"
                          divider={false}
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
                      label={t("trade.stockTakes.group.finished")}
                      rows={workRows.map((workRow) => (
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
                  </>
                }
              />
            )}
            {writtenOff && (
              <ListAndItem
                className="self-stretch max-md:hidden max-md:hidden"
                listWidth="narrow"
                item={
                  <>
                    <PaneHeading
                      className="self-stretch w-auto"
                      actions={
                        <Button className="h-8" variant="outline" size="sm" {...countAgainPress}>
                          {t("trade.stockTakes.difference.countAgain")}
                        </Button>
                      }
                      hasSubtitle
                      subtitle={t("trade.stockTakes.pane.stocktakeOn", {
                        place,
                        day: formatDay(day, { weekday: "short", year: false }),
                        person,
                      })}
                      title={title}
                    />
                    <DataTable
                      className="self-stretch max-md:overflow-x-auto max-md:*:min-w-fit"
                      selectable={false}
                      heads={
                        <>
                          <DataTableHead
                            className="w-37.5 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.difference.head.recorded")}
                          />
                          <DataTableHead
                            className="w-37.5 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.difference.head.counted")}
                          />
                          <DataTableHead
                            className="w-37.5 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.difference.head.difference")}
                          />
                          <DataTableHead
                            className="w-40.5 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.difference.head.atCost")}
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
                              {dataTableRow.dataTableCells.map((dataTableCell) => (
                                <DataTableCell
                                  key={dataTableCell.id}
                                  className="w-37.5 shrink-0 min-h-10"
                                  content={dataTableCell.content}
                                  lines="one"
                                  value={dataTableCell.value}
                                />
                              ))}
                              <DataTableCell
                                className="w-40.5 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={formatMinor(dataTableRow.value, currency)}
                              />
                            </>
                          }
                        />
                      ))}
                      selectionBar={dataTableSelectionBar2}
                    />
                    <RecordSection
                      className="self-stretch"
                      label={t("trade.stockTakes.difference.movements", {
                        place: place2,
                        day: formatDay(day2, { weekday: "short", year: false }),
                      })}
                      content={
                        <div className="flex flex-col gap-3 self-stretch">
                          <History
                            className="self-stretch *:self-stretch w-auto"
                            content={timelineEntries.map((timelineEntry) => (
                              <TimelineEntry
                                key={timelineEntry.id}
                                className="self-stretch"
                                kind={timelineEntry.kind}
                                hasBody={false}
                                meta={timelineEntry.meta}
                                what={timelineEntry.what}
                              />
                            ))}
                          />
                        </div>
                      }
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
                      label={t("trade.stockTakes.group.differencesToCheck")}
                      rows={workRows2.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="open"
                          divider={false}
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
                    <QueueGroup
                      className="self-stretch"
                      tone="plain"
                      hasNote={false}
                      label={t("trade.stockTakes.group.notFinished")}
                      rows={workRows8.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="default"
                          divider={false}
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
                      label={t("trade.stockTakes.group.finished")}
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
            {notFinished && (
              <ListAndItem
                className="self-stretch max-md:hidden max-md:hidden"
                listWidth="narrow"
                item={
                  <>
                    <PaneHeading
                      className="self-stretch w-auto"
                      actions={
                        <Button className="h-8" variant="outline" size="sm" {...cancelPress}>
                          {t("trade.stockTakes.stockTake.cancel")}
                        </Button>
                      }
                      hasSubtitle
                      subtitle={t("trade.stockTakes.pane.startedBy", {
                        when: formatDayTime(when, {
                          weekday: "short",
                          year: false,
                          zone: timeZone,
                        }),
                        person,
                        counted,
                        parts,
                      })}
                      title={t("trade.stockTakes.stockTake.titleNotFinished", { place })}
                    />
                    <DataTable
                      className="self-stretch max-md:overflow-x-auto max-md:*:min-w-fit"
                      selectable={false}
                      heads={
                        <>
                          <DataTableHead
                            className="w-93 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.stockTake.left.head.part")}
                          />
                          <DataTableHead
                            className="w-60 shrink-0"
                            sort="off"
                            label={t("trade.stockTakes.stockTake.left.head.recorded", {
                              place: place2,
                            })}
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
                                className="w-93 shrink-0 min-h-10"
                                content="strong"
                                lines="one"
                                value={dataTableRow.value}
                              />
                              <DataTableCell
                                className="w-60 shrink-0 min-h-10"
                                content="text"
                                lines="one"
                                value={dataTableRow.value2}
                              />
                            </>
                          }
                        />
                      ))}
                      selectionBar={dataTableSelectionBar2}
                    />
                    <RecordSection
                      className="self-stretch"
                      label={t("trade.stockTakes.stockTake.reminder", { name: name3 })}
                      content={
                        <div className="flex flex-col gap-3 self-stretch">
                          <MessageDraft
                            className="self-stretch"
                            actions={
                              <Button
                                className="h-9"
                                variant="default"
                                size="default"
                                {...remindPress}
                              >
                                {t("trade.stockTakes.stockTake.remind", { name })}
                              </Button>
                            }
                            hasActions
                            hasAttached={false}
                            hasSubject={false}
                            text={text}
                            to={t("trade.stockTakes.stockTake.remindTo", { name: name2 })}
                          />
                        </div>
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
                      label={t("trade.stockTakes.group.differencesToCheck")}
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
                      count={count}
                    />
                    <QueueGroup
                      className="self-stretch"
                      tone="plain"
                      hasNote={false}
                      label={t("trade.stockTakes.group.notFinished")}
                      rows={workRows2.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state="open"
                          divider={false}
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
                      label={t("trade.stockTakes.group.finished")}
                      rows={workRows4.map((workRow) => (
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
          </>
        )}
      </div>
      {writtenOff && (
        <>
          <div className="contents max-md:hidden">
            {/* On the action that raises it: toast.success(t("trade.stockTakes.toast.writtenOff", { count: count4, part, place: place3 }), { description: t("trade.stockTakes.toast.atCost", { amount: formatMinor(amount, currency) }), action: undoAction }) */}
          </div>
          <div className="contents md:hidden">
            {/* On the action that raises it: toast.success(t("trade.stockTakes.toast.writtenOff", { count, part, place: place2 }), { description: t("trade.stockTakes.toast.atCost", { amount: formatMinor(amount, currency) }), action: undoAction }) */}
          </div>
        </>
      )}
      {((!nothingOpen &&
        !difference &&
        addToJob &&
        !finished &&
        !newStocktake &&
        !refused &&
        !noDifferences &&
        !empty &&
        !writtenOff &&
        !notFinished) ||
        (!nothingOpen &&
          !difference &&
          !addToJob &&
          !finished &&
          newStocktake &&
          !refused &&
          !noDifferences &&
          !empty &&
          !writtenOff &&
          !notFinished) ||
        (!nothingOpen &&
          !difference &&
          !addToJob &&
          !finished &&
          !newStocktake &&
          refused &&
          !noDifferences &&
          !empty &&
          !writtenOff &&
          !notFinished)) && (
        <>
          {addToJob && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.stockTakes.addToJob.title", { count: count4, part })}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      {...actionPress}
                    >
                      {label2}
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
                    <QueueGroup
                      className="self-stretch"
                      tone="plain"
                      hasNote={false}
                      label={t("trade.stockTakes.addToJob.jobs", {
                        place: place3,
                        day: formatDay(day3, { weekday: "short", year: false }),
                      })}
                      rows={workRows5.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          breakpoint="phone"
                          state={workRow.state}
                          divider={workRow.divider}
                          fact1={formatDay(workRow.fact1, { weekday: "short", year: false })}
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
                      count={count5}
                    />
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {addToJob && (
            <AtWidth phone>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.stockTakes.addToJob.title", { count: count2, part })}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      {...actionPress}
                    >
                      {label2}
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
                    <QueueGroup
                      className="self-stretch"
                      tone="plain"
                      hasNote={false}
                      label={t("trade.stockTakes.addToJob.jobs", {
                        place: place2,
                        day: formatDay(day3, { weekday: "short", year: false }),
                      })}
                      rows={workRows6.map((workRow) => (
                        <WorkRow
                          key={workRow.id}
                          className="self-stretch"
                          state={workRow.state}
                          divider={workRow.divider}
                          fact1={formatDay(workRow.fact1, { weekday: "short", year: false })}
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
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {newStocktake && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.stockTakes.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      {...sendPress}
                    >
                      {t("trade.stockTakes.form.send", { name })}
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
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.stockTakes.form.place")}</FieldLabel>
                          <Select defaultValue={placeToCount} {...placeSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {placeSelect?.value === undefined ? placeToCount : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{placeOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">
                            {t("trade.stockTakes.lastCounted", {
                              day: formatDay(day3, { weekday: "short", year: false }),
                              days,
                            })}
                          </FieldDescription>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.stockTakes.form.countedBy")}</FieldLabel>
                          <Select defaultValue={countedBy} {...countedBySelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {countedBySelect?.value === undefined ? countedBy : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{countedByOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {newStocktake && (
            <AtWidth phone>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.stockTakes.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      {...sendPress}
                    >
                      {t("trade.stockTakes.form.send", { name })}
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
                          <FieldLabel>{t("trade.stockTakes.form.place")}</FieldLabel>
                          <Select defaultValue={placeToCount} {...placeSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {placeSelect?.value === undefined ? placeToCount : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{placeOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">
                            {t("trade.stockTakes.lastCounted", {
                              day: formatDay(day2, { weekday: "short", year: false }),
                              days,
                            })}
                          </FieldDescription>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.stockTakes.form.countedBy")}</FieldLabel>
                          <Select defaultValue={countedBy} {...countedBySelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {countedBySelect?.value === undefined ? countedBy : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{countedByOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {refused && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.stockTakes.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      disabled
                      {...sendPress}
                    >
                      {t("trade.stockTakes.form.send", { name })}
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
                    <Field
                      className="self-stretch gap-1.5"
                      orientation="vertical"
                      data-invalid="true"
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.stockTakes.form.place")}</FieldLabel>
                          <Select defaultValue={placeToCount} {...placeSelect}>
                            <SelectTrigger className="h-9 self-stretch border-input" size="default">
                              <SelectValue>
                                {placeSelect?.value === undefined ? placeToCount : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{placeOptions}</SelectContent>
                          </Select>
                          <FieldError className="self-stretch">
                            {t("trade.stockTakes.error.stocktakeOpen", {
                              person: person2,
                              place: place3,
                            })}
                          </FieldError>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.stockTakes.form.countedBy")}</FieldLabel>
                          <Select defaultValue={countedBy} {...countedBySelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {countedBySelect?.value === undefined ? countedBy : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{countedByOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {refused && (
            <AtWidth phone>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.stockTakes.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      disabled
                      {...sendPress}
                    >
                      {t("trade.stockTakes.form.send", { name })}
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
                    <Field
                      className="self-stretch gap-1.5"
                      orientation="vertical"
                      data-invalid="true"
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.stockTakes.form.place")}</FieldLabel>
                          <Select defaultValue={placeToCount} {...placeSelect}>
                            <SelectTrigger className="h-11 self-stretch border-input" size="touch">
                              <SelectValue>
                                {placeSelect?.value === undefined ? placeToCount : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{placeOptions}</SelectContent>
                          </Select>
                          <FieldError className="self-stretch">
                            {t("trade.stockTakes.error.stocktakeOpen", { person, place: place3 })}
                          </FieldError>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.stockTakes.form.countedBy")}</FieldLabel>
                          <Select defaultValue={countedBy} {...countedBySelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {countedBySelect?.value === undefined ? countedBy : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{countedByOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
        </>
      )}
    </div>
  );
}
