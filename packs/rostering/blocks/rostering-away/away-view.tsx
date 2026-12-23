import { formatDay, formatDayTime } from "@composable-os/client";
import { t } from "@composable-os/pack-rostering/messages";
import { PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { History } from "../../../jobs/blocks/jobs-parts/history.tsx";
import { AtWidth } from "../ui-at-width/at-width.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { DetailItem } from "../ui-record/record.tsx";
import { Select, SelectContent, SelectTrigger, SelectValue } from "../ui-select/select.tsx";
import { TimelineEntry } from "../ui-timeline/timeline.tsx";
import { TileRow, TodayTile } from "../ui-today/today.tsx";
import { ToldCard } from "../ui-told-card/told-card.tsx";

export interface TimeOffViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
  workRowPress?: Partial<ComponentProps<typeof WorkRow>>;
}

export interface TimeOffViewWorkRow2 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
  workRowPress?: Partial<ComponentProps<typeof WorkRow>>;
  divider: boolean;
}

export interface TimeOffViewProps {
  added?: boolean;
  empty?: boolean;
  refused?: boolean;
  addEmpty?: boolean;
  add?: boolean;
  open?: boolean;
  approved?: boolean;
  addTimeOffPress?: Partial<ComponentProps<typeof Button>>;
  detail: string;
  toAnswer: ComponentProps<typeof TodayTile>["value"];
  attentionLabel: string;
  detail2: string;
  awayThisWeek: ComponentProps<typeof TodayTile>["value"];
  attentionLabel2: string;
  detail3: string;
  nextClose: string;
  attentionLabel3: string;
  detail4: string;
  leaveOwed: string;
  attentionLabel4: string;
  workRows: TimeOffViewWorkRow[];
  count: number;
  workRows2: TimeOffViewWorkRow2[];
  count2: number;
  workRows3: TimeOffViewWorkRow2[];
  count3: number;
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  title7: string;
  person: string;
  actionPress?: Partial<ComponentProps<typeof Button>>;
  description: string;
  chooseOtherDaysPress?: Partial<ComponentProps<typeof Button>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  who: string;
  whoSelect?: Partial<ComponentProps<typeof Select>>;
  kind: string;
  kindSelect?: Partial<ComponentProps<typeof Select>>;
  kindNote: string;
  firstDay: string;
  firstDaySelect?: Partial<ComponentProps<typeof Select>>;
  lastDay: string;
  lastDaySelect?: Partial<ComponentProps<typeof Select>>;
  from: string;
  to: string;
  chooseWhoAndDaysPress?: Partial<ComponentProps<typeof Button>>;
  addPress?: Partial<ComponentProps<typeof Button>>;
  cover: string;
  coverSelect?: Partial<ComponentProps<typeof Select>>;
  coverNote: string;
  how: string;
  who2: string;
  message: string;
  approvePress?: Partial<ComponentProps<typeof Button>>;
  declinePress?: Partial<ComponentProps<typeof Button>>;
  leaveLeft: string;
  rostered: string;
  visitsBooked: string;
  alsoAway: string;
  note: string;
  when2: string;
  timeZone: string | null;
  what: string;
  awaySoon: ComponentProps<typeof TodayTile>["value"];
  whoOptions?: ReactNode;
  kindOptions?: ReactNode;
  firstDayOptions?: ReactNode;
  lastDayOptions?: ReactNode;
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
  coverOptions?: ReactNode;
}

export function TimeOffView({
  added = false,
  empty = false,
  refused = false,
  addEmpty = false,
  add = false,
  open = false,
  approved = false,
  addTimeOffPress,
  detail,
  toAnswer,
  attentionLabel,
  detail2,
  awayThisWeek,
  attentionLabel2,
  detail3,
  nextClose,
  attentionLabel3,
  detail4,
  leaveOwed,
  attentionLabel4,
  workRows,
  count,
  workRows2,
  count2,
  workRows3,
  count3,
  buttonPress,
  title7,
  person,
  actionPress,
  description,
  chooseOtherDaysPress,
  cancelPress,
  who,
  whoSelect,
  kind,
  kindSelect,
  kindNote,
  firstDay,
  firstDaySelect,
  lastDay,
  lastDaySelect,
  from,
  to,
  chooseWhoAndDaysPress,
  addPress,
  cover,
  coverSelect,
  coverNote,
  how,
  who2,
  message,
  approvePress,
  declinePress,
  leaveLeft,
  rostered,
  visitsBooked,
  alsoAway,
  note,
  when2,
  timeZone,
  what,
  awaySoon,
  whoOptions,
  kindOptions,
  firstDayOptions,
  lastDayOptions,
  itemSheetOnOpenChange,
  coverOptions,
}: TimeOffViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          title={t("trade.timeOff.title")}
          count={false}
          actions={
            <Button className="h-9" variant="default" size="default" {...addTimeOffPress}>
              <PlusIcon />
              {t("trade.timeOff.addTimeOff")}
            </Button>
          }
        />
        <PageHeader
          className="self-stretch md:hidden"
          title={t("trade.timeOff.title")}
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
      </>
      <div className="flex flex-col gap-6 md:px-6 md:pt-5 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-4 max-md:pb-6">
        {empty && (
          <>
            <EmptyState
              className="w-128 max-md:hidden"
              title={t("trade.timeOff.empty.title")}
              action={
                <Button className="h-9" variant="default" size="default" {...actionPress}>
                  {t("trade.timeOff.empty.action")}
                </Button>
              }
            />
            <EmptyState
              className="self-stretch md:hidden"
              title={t("trade.timeOff.empty.title")}
              action={
                <Button className="h-11" variant="default" size="touch" {...actionPress}>
                  {t("trade.timeOff.empty.action")}
                </Button>
              }
            />
          </>
        )}
        {!empty && (
          <>
            {!approved && (
              <TileRow
                className="self-stretch max-md:hidden"
                tiles={
                  <>
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.timeOff.tile.toAnswer")}
                      value={toAnswer}
                      detail={detail}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel={false}
                      attentionLabel={attentionLabel}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.timeOff.tile.awayThisWeek")}
                      value={awayThisWeek}
                      detail={detail2}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel={false}
                      attentionLabel={attentionLabel2}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.timeOff.tile.christmasClose")}
                      value={formatDay(nextClose, { year: false })}
                      detail={detail3}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel={false}
                      attentionLabel={attentionLabel3}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.timeOff.tile.leaveOwed")}
                      value={leaveOwed}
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
            {!approved && (
              <div className="flex flex-col gap-3 items-start self-stretch md:hidden">
                <TileRow
                  className="self-stretch"
                  tiles={
                    <>
                      <TodayTile
                        className="min-w-0 flex-1 h-29.5 min-w-35"
                        label={t("trade.timeOff.tile.toAnswer")}
                        value={toAnswer}
                        detail={detail}
                        hasDetail
                        hasCompare={false}
                        attention={false}
                        twoLineLabel
                        attentionLabel={attentionLabel}
                      />
                      <TodayTile
                        className="min-w-0 flex-1 min-w-35"
                        label={t("trade.timeOff.tile.awayThisWeek")}
                        value={awayThisWeek}
                        detail={detail2}
                        hasDetail
                        hasCompare={false}
                        attention={false}
                        twoLineLabel
                        attentionLabel={attentionLabel2}
                      />
                      <TodayTile
                        className="min-w-0 flex-1 h-29.5 min-w-35"
                        label={t("trade.timeOff.tile.christmasClose")}
                        value={formatDay(nextClose, { year: false })}
                        detail={detail3}
                        hasDetail
                        hasCompare={false}
                        attention={false}
                        twoLineLabel
                        attentionLabel={attentionLabel3}
                      />
                      <TodayTile
                        className="min-w-0 flex-1 min-w-35"
                        label={t("trade.timeOff.tile.leaveOwed")}
                        value={leaveOwed}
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
            {approved && (
              <TileRow
                className="self-stretch max-md:hidden"
                tiles={
                  <>
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.timeOff.tile.awaySoon")}
                      value={awaySoon}
                      detail={detail}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel={false}
                      attentionLabel={attentionLabel}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.timeOff.tile.awayThisWeek")}
                      value={awayThisWeek}
                      detail={detail2}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel={false}
                      attentionLabel={attentionLabel2}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.timeOff.tile.christmasClose")}
                      value={formatDay(nextClose, { year: false })}
                      detail={detail3}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel={false}
                      attentionLabel={attentionLabel3}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.timeOff.tile.leaveOwed")}
                      value={leaveOwed}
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
            {approved && (
              <div className="flex flex-col gap-3 items-start self-stretch md:hidden">
                <TileRow
                  className="self-stretch"
                  tiles={
                    <>
                      <TodayTile
                        className="min-w-0 flex-1 h-29.5 min-w-35"
                        label={t("trade.timeOff.tile.awaySoon")}
                        value={awaySoon}
                        detail={detail}
                        hasDetail
                        hasCompare={false}
                        attention={false}
                        twoLineLabel
                        attentionLabel={attentionLabel}
                      />
                      <TodayTile
                        className="min-w-0 flex-1 min-w-35"
                        label={t("trade.timeOff.tile.awayThisWeek")}
                        value={awayThisWeek}
                        detail={detail2}
                        hasDetail
                        hasCompare={false}
                        attention={false}
                        twoLineLabel
                        attentionLabel={attentionLabel2}
                      />
                      <TodayTile
                        className="min-w-0 flex-1 h-29.5 min-w-35"
                        label={t("trade.timeOff.tile.christmasClose")}
                        value={formatDay(nextClose, { year: false })}
                        detail={detail3}
                        hasDetail
                        hasCompare={false}
                        attention={false}
                        twoLineLabel
                        attentionLabel={attentionLabel3}
                      />
                      <TodayTile
                        className="min-w-0 flex-1 min-w-35"
                        label={t("trade.timeOff.tile.leaveOwed")}
                        value={leaveOwed}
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
        )}
        {!empty && (
          <>
            {!approved && (
              <QueueGroup
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={t("trade.timeOff.group.toAnswer")}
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
                label={t("trade.timeOff.group.comingUp")}
                rows={workRows2.map((workRow) => (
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
        )}
        {!empty && (
          <>
            {!approved && (
              <QueueGroup
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={t("trade.timeOff.group.comingUp")}
                rows={workRows2.map((workRow) => (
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
                count={count2}
              />
            )}
            {approved && (
              <QueueGroup
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={t("trade.timeOff.group.recent")}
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
                count={count2}
              />
            )}
          </>
        )}
        {((!added && !empty && !refused && !addEmpty && !add && !open && !approved) ||
          (added && !empty && !refused && !addEmpty && !add && !open && !approved) ||
          (!added && !empty && refused && !addEmpty && !add && !open && !approved) ||
          (!added && !empty && !refused && addEmpty && !add && !open && !approved) ||
          (!added && !empty && !refused && !addEmpty && add && !open && !approved) ||
          (!added && !empty && !refused && !addEmpty && !add && open && !approved)) && (
          <QueueGroup
            className="self-stretch"
            tone="plain"
            hasNote={false}
            label={t("trade.timeOff.group.recent")}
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
      </div>
      {((!added && !empty && refused && !addEmpty && !add && !open && !approved) ||
        (!added && !empty && !refused && addEmpty && !add && !open && !approved) ||
        (!added && !empty && !refused && !addEmpty && add && !open && !approved) ||
        (!added && !empty && !refused && !addEmpty && !add && open && !approved)) && (
        <>
          {refused && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.timeOff.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      disabled
                      {...chooseOtherDaysPress}
                    >
                      {t("trade.timeOff.form.chooseOtherDays")}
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
                          <FieldLabel>{t("trade.timeOff.form.who")}</FieldLabel>
                          <Select defaultValue={who} {...whoSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {whoSelect?.value === undefined ? who : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{whoOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.kind")}</FieldLabel>
                          <Select defaultValue={kind} {...kindSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {kindSelect?.value === undefined ? kind : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{kindOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">{kindNote}</FieldDescription>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.firstDay")}</FieldLabel>
                          <Select
                            defaultValue={formatDay(firstDay, { weekday: "short", year: false })}
                            {...firstDaySelect}
                          >
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {firstDaySelect?.value === undefined
                                  ? formatDay(firstDay, { weekday: "short", year: false })
                                  : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{firstDayOptions}</SelectContent>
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
                          <FieldLabel>{t("trade.timeOff.form.lastDay")}</FieldLabel>
                          <Select
                            defaultValue={formatDay(lastDay, { weekday: "short", year: false })}
                            {...lastDaySelect}
                          >
                            <SelectTrigger className="h-9 self-stretch" size="default" aria-invalid>
                              <SelectValue>
                                {lastDaySelect?.value === undefined
                                  ? formatDay(lastDay, { weekday: "short", year: false })
                                  : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{lastDayOptions}</SelectContent>
                          </Select>
                          <FieldError className="self-stretch">
                            {t("trade.timeOff.error.leaveClash", {
                              person,
                              from,
                              to: formatDay(to, { weekday: "short", year: false }),
                            })}
                          </FieldError>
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
                title={t("trade.timeOff.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      disabled
                      {...chooseOtherDaysPress}
                    >
                      {t("trade.timeOff.form.chooseOtherDays")}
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
                          <FieldLabel>{t("trade.timeOff.form.who")}</FieldLabel>
                          <Select defaultValue={who} {...whoSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {whoSelect?.value === undefined ? who : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{whoOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.kind")}</FieldLabel>
                          <Select defaultValue={kind} {...kindSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {kindSelect?.value === undefined ? kind : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{kindOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">{kindNote}</FieldDescription>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.firstDay")}</FieldLabel>
                          <Select
                            defaultValue={formatDay(firstDay, { weekday: "short", year: false })}
                            {...firstDaySelect}
                          >
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {firstDaySelect?.value === undefined
                                  ? formatDay(firstDay, { weekday: "short", year: false })
                                  : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{firstDayOptions}</SelectContent>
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
                          <FieldLabel>{t("trade.timeOff.form.lastDay")}</FieldLabel>
                          <Select
                            defaultValue={formatDay(lastDay, { weekday: "short", year: false })}
                            {...lastDaySelect}
                          >
                            <SelectTrigger className="h-11 self-stretch" size="touch" aria-invalid>
                              <SelectValue>
                                {lastDaySelect?.value === undefined
                                  ? formatDay(lastDay, { weekday: "short", year: false })
                                  : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{lastDayOptions}</SelectContent>
                          </Select>
                          <FieldError className="self-stretch">
                            {t("trade.timeOff.error.leaveClash", {
                              person,
                              from,
                              to: formatDay(to, { weekday: "short", year: false }),
                            })}
                          </FieldError>
                        </>
                      }
                    </Field>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {addEmpty && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.timeOff.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      disabled
                      {...chooseWhoAndDaysPress}
                    >
                      {t("trade.timeOff.form.chooseWhoAndDays")}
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
                          <FieldLabel>{t("trade.timeOff.form.who")}</FieldLabel>
                          <Select {...whoSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue
                                placeholder={t("trade.timeOff.form.who.placeholder")}
                              ></SelectValue>
                            </SelectTrigger>
                            <SelectContent>{whoOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.kind")}</FieldLabel>
                          <Select defaultValue={kind} {...kindSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {kindSelect?.value === undefined ? kind : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{kindOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.firstDay")}</FieldLabel>
                          <Select {...firstDaySelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue
                                placeholder={t("trade.timeOff.form.firstDay.placeholder")}
                              ></SelectValue>
                            </SelectTrigger>
                            <SelectContent>{firstDayOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.lastDay")}</FieldLabel>
                          <Select {...lastDaySelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue
                                placeholder={t("trade.timeOff.form.lastDay.placeholder")}
                              ></SelectValue>
                            </SelectTrigger>
                            <SelectContent>{lastDayOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {addEmpty && (
            <AtWidth phone>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.timeOff.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      disabled
                      {...chooseWhoAndDaysPress}
                    >
                      {t("trade.timeOff.form.chooseWhoAndDays")}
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
                          <FieldLabel>{t("trade.timeOff.form.who")}</FieldLabel>
                          <Select {...whoSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue
                                placeholder={t("trade.timeOff.form.who.placeholder")}
                              ></SelectValue>
                            </SelectTrigger>
                            <SelectContent>{whoOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.kind")}</FieldLabel>
                          <Select defaultValue={kind} {...kindSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {kindSelect?.value === undefined ? kind : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{kindOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.firstDay")}</FieldLabel>
                          <Select {...firstDaySelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue
                                placeholder={t("trade.timeOff.form.firstDay.placeholder")}
                              ></SelectValue>
                            </SelectTrigger>
                            <SelectContent>{firstDayOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.lastDay")}</FieldLabel>
                          <Select {...lastDaySelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue
                                placeholder={t("trade.timeOff.form.lastDay.placeholder")}
                              ></SelectValue>
                            </SelectTrigger>
                            <SelectContent>{lastDayOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {add && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.timeOff.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      {...addPress}
                    >
                      {t("trade.timeOff.form.add")}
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
                          <FieldLabel>{t("trade.timeOff.form.who")}</FieldLabel>
                          <Select defaultValue={who} {...whoSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {whoSelect?.value === undefined ? who : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{whoOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.kind")}</FieldLabel>
                          <Select defaultValue={kind} {...kindSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {kindSelect?.value === undefined ? kind : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{kindOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">{kindNote}</FieldDescription>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.firstDay")}</FieldLabel>
                          <Select
                            defaultValue={formatDay(firstDay, { weekday: "short", year: false })}
                            {...firstDaySelect}
                          >
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {firstDaySelect?.value === undefined
                                  ? formatDay(firstDay, { weekday: "short", year: false })
                                  : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{firstDayOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.lastDay")}</FieldLabel>
                          <Select
                            defaultValue={formatDay(lastDay, { weekday: "short", year: false })}
                            {...lastDaySelect}
                          >
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {lastDaySelect?.value === undefined
                                  ? formatDay(lastDay, { weekday: "short", year: false })
                                  : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{lastDayOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.cover")}</FieldLabel>
                          <Select defaultValue={cover} {...coverSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {coverSelect?.value === undefined ? cover : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{coverOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">{coverNote}</FieldDescription>
                        </>
                      }
                    </Field>
                    <div className="flex flex-col gap-2 items-start self-stretch">
                      <span className="self-stretch text-sm font-semibold text-foreground">
                        {t("trade.timeOff.form.told")}
                      </span>
                      <ToldCard
                        className="self-stretch"
                        told
                        how={how}
                        who={who2}
                        words={message}
                      />
                    </div>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {add && (
            <AtWidth phone>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.timeOff.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      {...addPress}
                    >
                      {t("trade.timeOff.form.add")}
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
                          <FieldLabel>{t("trade.timeOff.form.who")}</FieldLabel>
                          <Select defaultValue={who} {...whoSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {whoSelect?.value === undefined ? who : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{whoOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.kind")}</FieldLabel>
                          <Select defaultValue={kind} {...kindSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {kindSelect?.value === undefined ? kind : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{kindOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">{kindNote}</FieldDescription>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.firstDay")}</FieldLabel>
                          <Select
                            defaultValue={formatDay(firstDay, { weekday: "short", year: false })}
                            {...firstDaySelect}
                          >
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {firstDaySelect?.value === undefined
                                  ? formatDay(firstDay, { weekday: "short", year: false })
                                  : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{firstDayOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.lastDay")}</FieldLabel>
                          <Select
                            defaultValue={formatDay(lastDay, { weekday: "short", year: false })}
                            {...lastDaySelect}
                          >
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {lastDaySelect?.value === undefined
                                  ? formatDay(lastDay, { weekday: "short", year: false })
                                  : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{lastDayOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.timeOff.form.cover")}</FieldLabel>
                          <Select defaultValue={cover} {...coverSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {coverSelect?.value === undefined ? cover : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{coverOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">{coverNote}</FieldDescription>
                        </>
                      }
                    </Field>
                    <div className="flex flex-col gap-2 items-start self-stretch">
                      <span className="self-stretch text-sm font-semibold text-foreground">
                        {t("trade.timeOff.form.told")}
                      </span>
                      <ToldCard
                        className="self-stretch"
                        told
                        how={how}
                        who={who2}
                        words={message}
                      />
                    </div>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {open && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={title7}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      {...approvePress}
                    >
                      {t("trade.timeOff.sheet.approve")}
                    </Button>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="outline"
                      size="default"
                      {...declinePress}
                    >
                      {t("trade.timeOff.sheet.decline")}
                    </Button>
                  </>
                }
              >
                {
                  <div className="flex flex-col gap-3.5 self-stretch">
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.timeOff.sheet.leaveLeft")}
                      value={leaveLeft}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.timeOff.sheet.rostered")}
                      value={rostered}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.timeOff.request.visitsBooked")}
                      value={visitsBooked}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.timeOff.request.alsoAway")}
                      value={alsoAway}
                    />
                    <History
                      className="self-stretch *:self-stretch w-auto"
                      content={
                        <TimelineEntry
                          className="self-stretch"
                          kind="default"
                          body={note}
                          hasBody
                          meta={formatDayTime(when2, {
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
          )}
          {open && (
            <AtWidth phone>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={title7}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      {...approvePress}
                    >
                      {t("trade.timeOff.sheet.approve")}
                    </Button>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="outline"
                      size="touch"
                      {...declinePress}
                    >
                      {t("trade.timeOff.sheet.decline")}
                    </Button>
                  </>
                }
              >
                {
                  <div className="flex flex-col gap-3.5 self-stretch">
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.timeOff.sheet.leaveLeft")}
                      value={leaveLeft}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.timeOff.sheet.rostered")}
                      value={rostered}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.timeOff.request.visitsBooked")}
                      value={visitsBooked}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.timeOff.request.alsoAway")}
                      value={alsoAway}
                    />
                    <History
                      className="self-stretch *:self-stretch w-auto"
                      content={
                        <TimelineEntry
                          className="self-stretch"
                          kind="default"
                          body={note}
                          hasBody
                          meta={formatDayTime(when2, {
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
          )}
        </>
      )}
      {((added && !empty && !refused && !addEmpty && !add && !open && !approved) ||
        (!added && !empty && !refused && !addEmpty && !add && !open && approved)) && (
        <>
          {/* When added: On the action that raises it: toast.message(t("trade.timeOff.toast.added", { name }), { description: t("trade.timeOff.toast.whenTold", { when, person }), action: undoAction }) */}
          {/* When !added: On the action that raises it: toast.message(t("trade.timeOff.toast.approved", { day: formatDay(day, { weekday: "short", year: false }), name }), { description: t("trade.timeOff.toast.toldByText", { person, count: count3, van }), action: undoAction }) */}
        </>
      )}
    </div>
  );
}
