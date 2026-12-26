import { formatDay, formatDayTime } from "@composable-os/client";
import { t } from "@composable-os/pack-rostering/messages";
import type { ComponentProps } from "react";
import { History } from "../../../jobs/blocks/jobs-parts/history.tsx";
import { AtWidth } from "../ui-at-width/at-width.tsx";
import { Button } from "../ui-button/button.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { DetailItem } from "../ui-record/record.tsx";
import { TimelineEntry } from "../ui-timeline/timeline.tsx";
import { TileRow, TodayTile } from "../ui-today/today.tsx";

export interface TimesheetsViewWorkRow {
  id: string;
  attention: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
  workRowPress?: Partial<ComponentProps<typeof WorkRow>>;
  divider: boolean;
}

export interface TimesheetsViewWorkRow2 {
  id: string;
  attention: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
  workRowPress?: Partial<ComponentProps<typeof WorkRow>>;
}

export interface TimesheetsViewWorkRow3 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
  workRowPress?: Partial<ComponentProps<typeof WorkRow>>;
  divider: boolean;
}

export interface TimesheetsViewWorkRow4 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
  workRowPress?: Partial<ComponentProps<typeof WorkRow>>;
}

export interface TimesheetsViewProps {
  open?: boolean;
  approved?: boolean;
  allApproved?: boolean;
  weekTitle: string;
  detail: string;
  toApprove: ComponentProps<typeof TodayTile>["value"];
  attentionLabel: string;
  detail2: string;
  hoursWorked: string;
  attentionLabel2: string;
  detail3: string;
  overtime: string;
  attentionLabel3: string;
  detail4: string;
  payRun: string;
  attentionLabel4: string;
  workRows: TimesheetsViewWorkRow[];
  count: number;
  workRows2: TimesheetsViewWorkRow2[];
  count2: number;
  workRows3: TimesheetsViewWorkRow3[];
  count3: number;
  title6: string;
  description: string;
  label: string;
  actionPress?: Partial<ComponentProps<typeof Button>>;
  name: string;
  sendBackPress?: Partial<ComponentProps<typeof Button>>;
  day: string;
  hours: string;
  day2: string;
  hours2: string;
  day3: string;
  hours3: string;
  day4: string;
  hours4: string;
  day5: string;
  hours5: string;
  total: string;
  note: string;
  when: string;
  timeZone: string | null;
  what: string;
  workRows4: TimesheetsViewWorkRow2[];
  workRows5: TimesheetsViewWorkRow4[];
  count4: number;
  approved2: ComponentProps<typeof TodayTile>["value"];
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
}

export function TimesheetsView({
  open = false,
  approved = false,
  allApproved = false,
  weekTitle,
  detail,
  toApprove,
  attentionLabel,
  detail2,
  hoursWorked,
  attentionLabel2,
  detail3,
  overtime,
  attentionLabel3,
  detail4,
  payRun,
  attentionLabel4,
  workRows,
  count,
  workRows2,
  count2,
  workRows3,
  count3,
  title6,
  description,
  label,
  actionPress,
  name,
  sendBackPress,
  day,
  hours,
  day2,
  hours2,
  day3,
  hours3,
  day4,
  hours4,
  day5,
  hours5,
  total,
  note,
  when,
  timeZone,
  what,
  workRows4,
  workRows5,
  count4,
  approved2,
  itemSheetOnOpenChange,
}: TimesheetsViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader className="self-stretch" dated title={weekTitle} count={false} />
      <div className="flex flex-col gap-6 md:px-6 md:pt-5 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-4 max-md:pb-6">
        <>
          {!allApproved && (
            <TileRow
              className="self-stretch max-md:hidden"
              tiles={
                <>
                  <TodayTile
                    className="min-w-0 flex-1 min-w-35"
                    label={t("trade.time.tile.toApprove")}
                    value={toApprove}
                    detail={detail}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel={false}
                    attentionLabel={attentionLabel}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 min-w-35"
                    label={t("trade.time.tile.hoursWorked")}
                    value={hoursWorked}
                    detail={detail2}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel={false}
                    attentionLabel={attentionLabel2}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 min-w-35"
                    label={t("trade.time.tile.overtime")}
                    value={overtime}
                    detail={detail3}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel={false}
                    attentionLabel={attentionLabel3}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 min-w-35"
                    label={t("trade.time.tile.payRun")}
                    value={formatDay(payRun, { weekday: "short", year: false })}
                    detail={detail4}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel={false}
                    attentionLabel={attentionLabel4}
                  />
                </>
              }
            />
          )}
          {!allApproved && (
            <div className="flex flex-col gap-3 items-start self-stretch md:hidden">
              <TileRow
                className="self-stretch"
                tiles={
                  <>
                    <TodayTile
                      className="min-w-0 flex-1 h-29.5 min-w-35"
                      label={t("trade.time.tile.toApprove")}
                      value={toApprove}
                      detail={detail}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel
                      attentionLabel={attentionLabel}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.time.tile.hoursWorked")}
                      value={hoursWorked}
                      detail={detail2}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel
                      attentionLabel={attentionLabel2}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 h-33.5 min-w-35"
                      label={t("trade.time.tile.overtime")}
                      value={overtime}
                      detail={detail3}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel
                      attentionLabel={attentionLabel3}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.time.tile.payRun")}
                      value={formatDay(payRun, { weekday: "short", year: false })}
                      detail={detail4}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel
                      attentionLabel={attentionLabel4}
                    />
                  </>
                }
              />
            </div>
          )}
          {allApproved && (
            <TileRow
              className="self-stretch max-md:hidden"
              tiles={
                <>
                  <TodayTile
                    className="min-w-0 flex-1 min-w-35"
                    label={t("trade.time.tile.approved")}
                    value={approved2}
                    detail={detail}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel={false}
                    attentionLabel={attentionLabel}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 min-w-35"
                    label={t("trade.time.tile.hoursWorked")}
                    value={hoursWorked}
                    detail={detail2}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel={false}
                    attentionLabel={attentionLabel2}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 min-w-35"
                    label={t("trade.time.tile.overtime")}
                    value={overtime}
                    detail={detail3}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel={false}
                    attentionLabel={attentionLabel3}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 min-w-35"
                    label={t("trade.time.tile.payRun")}
                    value={formatDay(payRun, { weekday: "short", year: false })}
                    detail={detail4}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel={false}
                    attentionLabel={attentionLabel4}
                  />
                </>
              }
            />
          )}
          {allApproved && (
            <div className="flex flex-col gap-3 items-start self-stretch md:hidden">
              <TileRow
                className="self-stretch"
                tiles={
                  <>
                    <TodayTile
                      className="min-w-0 flex-1 h-29.5 min-w-35"
                      label={t("trade.time.tile.approved")}
                      value={approved2}
                      detail={detail}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel
                      attentionLabel={attentionLabel}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.time.tile.hoursWorked")}
                      value={hoursWorked}
                      detail={detail2}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel
                      attentionLabel={attentionLabel2}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 h-33.5 min-w-35"
                      label={t("trade.time.tile.overtime")}
                      value={overtime}
                      detail={detail3}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel
                      attentionLabel={attentionLabel3}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.time.tile.payRun")}
                      value={formatDay(payRun, { weekday: "short", year: false })}
                      detail={detail4}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel
                      attentionLabel={attentionLabel4}
                    />
                  </>
                }
              />
            </div>
          )}
        </>
        <>
          {((!open && !approved && !allApproved) || (open && !approved && !allApproved)) && (
            <QueueGroup
              className="self-stretch"
              tone="plain"
              hasNote={false}
              label={t("trade.time.group.longerThanRostered")}
              rows={workRows.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  attention={workRow.attention}
                  divider={workRow.divider}
                  fact1={workRow.fact1}
                  fact2={workRow.fact2}
                  fact3={workRow.fact3}
                  hasAction={false}
                  hasAttention
                  hasFact1
                  hasFact2
                  hasFact3
                  hasLine
                  hasName={false}
                  line={workRow.line}
                  strongFact2={false}
                  title={workRow.title}
                  {...workRow.workRowPress}
                />
              ))}
              count={count}
            />
          )}
          {approved && (
            <QueueGroup
              className="self-stretch"
              tone="plain"
              hasNote={false}
              label={t("trade.time.group.longerThanRostered")}
              rows={workRows2.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  attention={workRow.attention}
                  divider={false}
                  fact1={workRow.fact1}
                  fact2={workRow.fact2}
                  fact3={workRow.fact3}
                  hasAction={false}
                  hasAttention
                  hasFact1
                  hasFact2
                  hasFact3
                  hasLine
                  hasName={false}
                  line={workRow.line}
                  strongFact2={false}
                  title={workRow.title}
                  {...workRow.workRowPress}
                />
              ))}
              count={count}
            />
          )}
          {allApproved && (
            <QueueGroup
              className="self-stretch"
              tone="plain"
              hasNote={false}
              label={t("trade.time.group.approved")}
              rows={workRows3.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  divider={workRow.divider}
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
                  {...workRow.workRowPress}
                />
              ))}
              count={count}
            />
          )}
        </>
        {!allApproved && (
          <>
            {!approved && (
              <QueueGroup
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={t("trade.time.group.shorterThanRostered")}
                rows={workRows2.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    state="default"
                    attention={workRow.attention}
                    divider={false}
                    fact1={workRow.fact1}
                    fact2={workRow.fact2}
                    fact3={workRow.fact3}
                    hasAction={false}
                    hasAttention
                    hasFact1
                    hasFact2
                    hasFact3
                    hasLine
                    hasName={false}
                    line={workRow.line}
                    strongFact2={false}
                    title={workRow.title}
                    {...workRow.workRowPress}
                  />
                ))}
                count={count2}
              />
            )}
            {approved && (
              <QueueGroup
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={t("trade.time.group.shorterThanRostered")}
                rows={workRows4.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    state="default"
                    attention={workRow.attention}
                    divider={false}
                    fact1={workRow.fact1}
                    fact2={workRow.fact2}
                    fact3={workRow.fact3}
                    hasAction={false}
                    hasAttention
                    hasFact1
                    hasFact2
                    hasFact3
                    hasLine
                    hasName={false}
                    line={workRow.line}
                    strongFact2={false}
                    title={workRow.title}
                    {...workRow.workRowPress}
                  />
                ))}
                count={count2}
              />
            )}
          </>
        )}
        {!allApproved && (
          <QueueGroup
            className="self-stretch"
            tone="plain"
            hasNote={false}
            label={t("trade.time.group.asRostered")}
            rows={workRows3.map((workRow) => (
              <WorkRow
                key={workRow.id}
                className="self-stretch"
                state="default"
                divider={workRow.divider}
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
                {...workRow.workRowPress}
              />
            ))}
            count={count3}
          />
        )}
        {approved && (
          <QueueGroup
            className="self-stretch"
            tone="plain"
            hasNote={false}
            label={t("trade.time.group.approved")}
            rows={workRows5.map((workRow) => (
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
                {...workRow.workRowPress}
              />
            ))}
            count={count4}
          />
        )}
      </div>
      {/* When approved: On the action that raises it: toast.message(t("trade.time.toast.approved", { name, hours: hours2 }), { description: t("trade.time.toast.overtime", { hours, day: formatDay(day, { weekday: "short", year: false }) }), action: undoAction }) */}
      {open && (
        <>
          <AtWidth phone={false}>
            <ItemSheet
              open
              onOpenChange={itemSheetOnOpenChange}
              title={title6}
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
                    {...sendBackPress}
                  >
                    {t("trade.time.sheet.sendBack", { name })}
                  </Button>
                </>
              }
            >
              {
                <div className="flex flex-col gap-3.5 self-stretch">
                  <DetailItem
                    className="self-stretch"
                    label={formatDay(day, { weekday: "short", year: false })}
                    value={hours}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={formatDay(day2, { weekday: "short", year: false })}
                    value={hours2}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={formatDay(day3, { weekday: "short", year: false })}
                    value={hours3}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={formatDay(day4, { weekday: "short", year: false })}
                    value={hours4}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={formatDay(day5, { weekday: "short", year: false })}
                    value={hours5}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={t("trade.time.sheet.total")}
                    value={total}
                  />
                  <History
                    className="self-stretch *:self-stretch w-auto"
                    content={
                      <TimelineEntry
                        className="self-stretch"
                        kind="default"
                        body={note}
                        hasBody
                        meta={formatDayTime(when, {
                          weekday: "short",
                          year: false,
                          zone: timeZone,
                        })}
                        what={what}
                      />
                    }
                  />
                </div>
              }
            </ItemSheet>
          </AtWidth>
          <AtWidth phone>
            <ItemSheet
              open
              onOpenChange={itemSheetOnOpenChange}
              title={title6}
              description={description}
              footer={
                <>
                  <Button
                    className="h-11 self-stretch w-auto"
                    variant="default"
                    size="touch"
                    {...actionPress}
                  >
                    {label}
                  </Button>
                  <Button
                    className="h-11 self-stretch w-auto"
                    variant="outline"
                    size="touch"
                    {...sendBackPress}
                  >
                    {t("trade.time.sheet.sendBack", { name })}
                  </Button>
                </>
              }
            >
              {
                <div className="flex flex-col gap-3.5 self-stretch">
                  <DetailItem
                    className="self-stretch"
                    label={formatDay(day, { weekday: "short", year: false })}
                    value={hours}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={formatDay(day2, { weekday: "short", year: false })}
                    value={hours2}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={formatDay(day3, { weekday: "short", year: false })}
                    value={hours3}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={formatDay(day4, { weekday: "short", year: false })}
                    value={hours4}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={formatDay(day5, { weekday: "short", year: false })}
                    value={hours5}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={t("trade.time.sheet.total")}
                    value={total}
                  />
                  <History
                    className="self-stretch *:self-stretch w-auto"
                    content={
                      <TimelineEntry
                        className="self-stretch"
                        kind="default"
                        body={note}
                        hasBody
                        meta={formatDayTime(when, {
                          weekday: "short",
                          year: false,
                          zone: timeZone,
                        })}
                        what={what}
                      />
                    }
                  />
                </div>
              }
            </ItemSheet>
          </AtWidth>
        </>
      )}
    </div>
  );
}
