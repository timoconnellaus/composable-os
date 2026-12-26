import { formatClock, formatDay } from "@composable-os/client";
import {
  type DayOffReason,
  usuallyOffWords,
  weekdayOf,
} from "@composable-os/pack-rostering/client";
import { t } from "@composable-os/pack-rostering/messages";
import { PlusIcon } from "lucide-react";
import { type ComponentProps, Fragment, type ReactNode, useId } from "react";
import { Alert, AlertDescription } from "../ui-alert/alert.tsx";
import { AtWidth } from "../ui-at-width/at-width.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldDescription, FieldLabel } from "../ui-field/field.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { DetailItem } from "../ui-record/record.tsx";
import { DayHead, PersonBand, VisitChip } from "../ui-schedule/schedule.tsx";
import { Select, SelectContent, SelectTrigger, SelectValue } from "../ui-select/select.tsx";
import { Separator } from "../ui-separator/separator.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { ToldCard } from "../ui-told-card/told-card.tsx";
import { cn } from "../ui-utils/utils.ts";
import { CrewWeek, WeekDay, WeekDays, WeekHead } from "../ui-week/week.tsx";

export interface RosterWeekViewDayHead {
  id: string;
  day: string;
  dayLoad: string;
  today: boolean;
}

export interface RosterWeekViewWeekDay {
  id: string;
  time: string;
  what: string;
  where: string;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
}

export interface RosterWeekViewWeekDay2 {
  id: string;
  time: string;
  what: string;
  where?: string;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
}

export interface RosterWeekViewCrewWeek {
  id: string;
  line: string;
  name: string;
  weekDays: RosterWeekViewWeekDay2[];
}

export interface RosterWeekViewToggleGroupItem {
  id: string;
  day: string;
  toggleGroupItemPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  pressed: boolean;
}

export interface RosterWeekViewCrewWeek2 {
  id: string;
  line: string;
  name: string;
  time: string;
  what: string;
  where: string;
}

export interface RosterWeekViewToggleGroupItem2 {
  id: string;
  label: string;
  toggleGroupItemPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  pressed: boolean;
}

export interface RosterWeekViewVisitChip {
  id: string;
  time?: string;
  what?: string;
  where?: string;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
}

export interface RosterWeekViewWeekDay3 {
  id: string;
  visitChips: RosterWeekViewVisitChip[];
}

export interface RosterWeekViewCrewWeek3 {
  id: string;
  line: string;
  name: string;
  weekDays: RosterWeekViewWeekDay3[];
}

export interface RosterWeekViewWeekDay4 {
  id: string;
  time: string;
  what: string;
  where: string;
}

export interface RosterWeekViewWeekDay5 {
  id: string;
  time: string;
  what?: string;
  where: string;
  note?: string;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
  hasWhat: boolean;
}

export interface RosterWeekViewWeekDay6 {
  id: string;
  time: string;
  what?: string;
  where?: string;
  note?: string;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
  hasWhat: boolean;
}

export interface RosterWeekViewCrewWeek4 {
  id: string;
  line: string;
  name: string;
  weekDays: RosterWeekViewWeekDay6[];
}

export interface RosterWeekViewCrewWeek5 {
  id: string;
  line: string;
  name: string;
  time: string;
  what: string;
  where: string;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
}

export interface RosterWeekViewProps {
  added?: boolean;
  refused?: boolean;
  addEmpty?: boolean;
  add?: boolean;
  leave?: boolean;
  empty?: boolean;
  open?: boolean;
  previousPress?: Partial<ComponentProps<typeof Button>>;
  nextPress?: Partial<ComponentProps<typeof Button>>;
  addShiftPress?: Partial<ComponentProps<typeof Button>>;
  weekTitle: string;
  day4: string;
  day5: string;
  dayHeads: RosterWeekViewDayHead[];
  what5: string;
  what6: string;
  where8: string;
  where21: string;
  time25: string;
  where24: string;
  line6: string;
  name6: string;
  time26: string;
  where25: string;
  where29: string;
  crewWeeks: RosterWeekViewCrewWeek[];
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  weekStart: string;
  day6: string;
  toggleGroupItems: RosterWeekViewToggleGroupItem[];
  crewWeeks2: RosterWeekViewCrewWeek2[];
  person: string;
  /** Why the person does not usually work that day. */
  reason: DayOffReason;
  toggleGroupItems2: RosterWeekViewToggleGroupItem2[];
  crewWeeks3: RosterWeekViewCrewWeek3[];
  description: string;
  addAnywayPress?: Partial<ComponentProps<typeof Button>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  who: string;
  whoSelect?: Partial<ComponentProps<typeof Select>>;
  daySelect?: Partial<ComponentProps<typeof Select>>;
  starts: string;
  timeZone: string | null;
  startsSelect?: Partial<ComponentProps<typeof Select>>;
  finishes: string;
  finishesSelect?: Partial<ComponentProps<typeof Select>>;
  unpaidBreak: string;
  unpaidBreakSelect?: Partial<ComponentProps<typeof Select>>;
  paidNote: string;
  whereSelect?: Partial<ComponentProps<typeof Select>>;
  chooseWhoAndDayPress?: Partial<ComponentProps<typeof Button>>;
  addPress?: Partial<ComponentProps<typeof Button>>;
  how: string;
  who2: string;
  message: string;
  crewWeeks4: RosterWeekViewCrewWeek4[];
  week: string;
  actionPress?: Partial<ComponentProps<typeof Button>>;
  week2: string;
  shifts: number;
  people: number;
  title: string;
  changePress?: Partial<ComponentProps<typeof Button>>;
  removePress?: Partial<ComponentProps<typeof Button>>;
  hours: string;
  break2: string;
  paidHours: string;
  visitsBooked: string;
  crewWeeks5: RosterWeekViewCrewWeek5[];
  whoOptions?: ReactNode;
  dayOptions?: ReactNode;
  startsOptions?: ReactNode;
  finishesOptions?: ReactNode;
  unpaidBreakOptions?: ReactNode;
  whereOptions?: ReactNode;
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
}

export function RosterWeekView({
  added = false,
  refused = false,
  addEmpty = false,
  add = false,
  leave = false,
  empty = false,
  open = false,
  previousPress,
  nextPress,
  addShiftPress,
  weekTitle,
  day4,
  day5,
  dayHeads,
  what5,
  what6,
  where8,
  where21,
  time25,
  where24,
  line6,
  name6,
  time26,
  where25,
  where29,
  crewWeeks,
  buttonPress,
  weekStart,
  day6,
  toggleGroupItems,
  crewWeeks2,
  person,
  reason,
  toggleGroupItems2,
  crewWeeks3,
  description,
  addAnywayPress,
  cancelPress,
  who,
  whoSelect,
  daySelect,
  starts,
  timeZone,
  startsSelect,
  finishes,
  finishesSelect,
  unpaidBreak,
  unpaidBreakSelect,
  paidNote,
  whereSelect,
  chooseWhoAndDayPress,
  addPress,
  how,
  who2,
  message,
  crewWeeks4,
  week,
  actionPress,
  week2,
  shifts,
  people,
  title,
  changePress,
  removePress,
  hours,
  break2,
  paidHours,
  visitsBooked,
  crewWeeks5,
  whoOptions,
  dayOptions,
  startsOptions,
  finishesOptions,
  unpaidBreakOptions,
  whereOptions,
  itemSheetOnOpenChange,
}: RosterWeekViewProps) {
  const warningId = useId();
  return (
    <div className="flex flex-col items-start">
      <>
        {!empty && (
          <PageHeader
            className="self-stretch max-md:hidden"
            dated
            title={weekTitle}
            count={false}
            actions={
              <>
                <Button className="h-9" variant="outline" size="default" {...previousPress}>
                  {t("trade.roster.week.previous")}
                </Button>
                <Button className="h-9" variant="outline" size="default" {...nextPress}>
                  {t("trade.roster.week.next")}
                </Button>
                <Button className="h-9 px-3" variant="default" size="default" {...addShiftPress}>
                  <PlusIcon />
                  {t("trade.roster.action.addShift")}
                </Button>
              </>
            }
          />
        )}
        {!empty && (
          <PageHeader
            className="self-stretch md:hidden"
            dated
            title={t("trade.roster.week.titlePhone", {
              weekStart: formatDay(weekStart, { year: false }),
            })}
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
        {empty && (
          <PageHeader
            className="self-stretch max-md:hidden"
            dated
            title={weekTitle}
            count={false}
          />
        )}
        {empty && (
          <PageHeader
            className="self-stretch md:hidden"
            dated
            title={t("trade.roster.week.titlePhone", {
              weekStart: formatDay(weekStart, { year: false }),
            })}
            count={false}
          />
        )}
      </>
      <div
        className={cn(
          "flex flex-col md:px-6 self-stretch max-md:px-4",
          !empty && "md:pt-4 md:pb-8 items-start max-md:gap-2 max-md:pt-3 max-md:pb-6",
          empty && "gap-4 md:py-12 items-center max-md:py-8",
        )}
      >
        {empty && (
          <>
            <EmptyState
              className="w-128 max-md:hidden"
              title={t("trade.roster.empty.title")}
              description={t("trade.roster.empty.weekShifts", {
                week: formatDay(week2, { month: "long", year: false }),
                shifts,
                people,
              })}
              action={
                <Button className="h-9" variant="default" size="default" {...actionPress}>
                  {t("trade.roster.empty.action", {
                    week: formatDay(week, { month: "long", year: false }),
                  })}
                </Button>
              }
            />
            <EmptyState
              className="self-stretch md:hidden"
              title={t("trade.roster.empty.title")}
              description={t("trade.roster.empty.weekShifts", {
                week: formatDay(week2, { month: "long", year: false }),
                shifts,
                people,
              })}
              action={
                <Button className="h-11" variant="default" size="touch" {...actionPress}>
                  {t("trade.roster.empty.action", {
                    week: formatDay(week, { month: "long", year: false }),
                  })}
                </Button>
              }
            />
          </>
        )}
        {!empty && (
          <>
            {!added && !refused && !addEmpty && !add && !leave && !empty && !open && (
              <ToggleGroup
                className="self-stretch *:self-stretch w-auto md:hidden md:hidden"
                value={toggleGroupItems.find((item) => item.pressed)?.day ?? ""}
                type="single"
                variant="outline"
                size="default"
                spacing={1}
              >
                {toggleGroupItems.map((toggleGroupItem) => (
                  <ToggleGroupItem
                    key={toggleGroupItem.id}
                    className="h-11 min-w-11"
                    value={toggleGroupItem.day}
                    {...toggleGroupItem.toggleGroupItemPress}
                  >
                    {toggleGroupItem.day}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
            {((added && !refused && !addEmpty && !add && !leave && !empty && !open) ||
              (!added && refused && !addEmpty && !add && !leave && !empty && !open) ||
              (!added && !refused && addEmpty && !add && !leave && !empty && !open) ||
              (!added && !refused && !addEmpty && add && !leave && !empty && !open) ||
              (!added && !refused && !addEmpty && !add && !leave && !empty && open)) && (
              <ToggleGroup
                className="self-stretch *:self-stretch w-auto md:hidden md:hidden"
                value={toggleGroupItems2.find((item) => item.pressed)?.label ?? ""}
                type="single"
                variant="outline"
                size="default"
                spacing={1}
              >
                {toggleGroupItems2.map((toggleGroupItem) => (
                  <ToggleGroupItem
                    key={toggleGroupItem.id}
                    className="h-11 min-w-11"
                    value={toggleGroupItem.label}
                    {...toggleGroupItem.toggleGroupItemPress}
                  >
                    {toggleGroupItem.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
          </>
        )}
        {!empty && (
          <div className="flex flex-col items-start self-stretch">
            <>
              {!open && (
                <div className="contents md:hidden md:hidden">
                  {crewWeeks2.map((crewWeek) => (
                    <Fragment key={crewWeek.id}>
                      <CrewWeek
                        className="self-stretch *:self-stretch w-auto"
                        content={
                          <>
                            <PersonBand
                              className="self-stretch w-auto"
                              line={crewWeek.line}
                              name={crewWeek.name}
                            />
                            <WeekDay
                              className="self-stretch *:self-stretch w-auto"
                              content={
                                <VisitChip
                                  className="self-stretch"
                                  state="default"
                                  hasWhat
                                  time={crewWeek.time}
                                  what={crewWeek.what}
                                  where={crewWeek.where}
                                />
                              }
                            />
                          </>
                        }
                      />
                      <Separator className="h-px self-stretch" orientation="horizontal" />
                    </Fragment>
                  ))}
                </div>
              )}
              {open && (
                <div className="contents md:hidden md:hidden">
                  {crewWeeks5.map((crewWeek) => (
                    <Fragment key={crewWeek.id}>
                      <CrewWeek
                        className="self-stretch *:self-stretch w-auto"
                        content={
                          <>
                            <PersonBand
                              className="self-stretch w-auto"
                              line={crewWeek.line}
                              name={crewWeek.name}
                            />
                            <WeekDay
                              className="self-stretch *:self-stretch w-auto"
                              content={
                                <VisitChip
                                  className="self-stretch"
                                  state={crewWeek.state}
                                  hasWhat
                                  time={crewWeek.time}
                                  what={crewWeek.what}
                                  where={crewWeek.where}
                                />
                              }
                            />
                          </>
                        }
                      />
                      <Separator className="h-px self-stretch" orientation="horizontal" />
                    </Fragment>
                  ))}
                </div>
              )}
            </>
            <>
              {((!added && !refused && !addEmpty && !add && !leave && !empty && !open) ||
                (!added && !refused && !addEmpty && !add && !leave && !empty && open)) && (
                <CrewWeek
                  className="self-stretch *:self-stretch w-auto md:hidden md:hidden"
                  content={
                    <>
                      <PersonBand className="self-stretch w-auto" line={line6} name={name6} />
                      <WeekDay
                        className="self-stretch *:self-stretch w-auto"
                        content={
                          <VisitChip
                            className="self-stretch"
                            state="default"
                            hasWhat
                            time={time26}
                            what={what6}
                            where={where25}
                          />
                        }
                      />
                    </>
                  }
                />
              )}
              {added && (
                <CrewWeek
                  className="self-stretch *:self-stretch w-auto md:hidden md:hidden"
                  content={
                    <>
                      <PersonBand className="self-stretch w-auto" line={line6} name={name6} />
                      <WeekDay
                        className="self-stretch *:self-stretch w-auto"
                        content={
                          <VisitChip
                            className="self-stretch"
                            state="default"
                            hasWhat
                            time={time26}
                            what={what5}
                            where={where25}
                          />
                        }
                      />
                    </>
                  }
                />
              )}
              {((!added && refused && !addEmpty && !add && !leave && !empty && !open) ||
                (!added && !refused && addEmpty && !add && !leave && !empty && !open) ||
                (!added && !refused && !addEmpty && add && !leave && !empty && !open)) && (
                <CrewWeek
                  className="self-stretch *:self-stretch w-auto md:hidden md:hidden"
                  content={
                    <>
                      <PersonBand className="self-stretch w-auto" line={line6} name={name6} />
                      <WeekDay
                        className="self-stretch *:self-stretch w-auto"
                        content={
                          <VisitChip
                            className="self-stretch"
                            state="default"
                            hasWhat
                            time={time25}
                            what={what6}
                            where={where24}
                          />
                        }
                      />
                    </>
                  }
                />
              )}
            </>
            <>
              {!leave && (
                <WeekHead
                  className="self-stretch max-md:hidden max-md:hidden"
                  content={dayHeads.map((dayHead) => (
                    <DayHead
                      key={dayHead.id}
                      className="min-w-0 flex-1"
                      today={dayHead.today}
                      day={dayHead.day}
                      load={dayHead.dayLoad}
                    />
                  ))}
                />
              )}
              {leave && (
                <WeekHead
                  className="self-stretch max-md:hidden max-md:hidden"
                  content={dayHeads.map((dayHead) => (
                    <DayHead
                      key={dayHead.id}
                      className="min-w-0 flex-1"
                      today={dayHead.today}
                      day={formatDay(dayHead.day, { weekday: "short", year: false })}
                      load={dayHead.dayLoad}
                    />
                  ))}
                />
              )}
            </>
            <>
              {((!added && !refused && !addEmpty && !add && !leave && !empty && !open) ||
                (added && !refused && !addEmpty && !add && !leave && !empty && !open) ||
                (!added && !refused && !addEmpty && !add && !leave && !empty && open)) && (
                <div className="contents max-md:hidden max-md:hidden">
                  {crewWeeks.map((crewWeek) => (
                    <Fragment key={crewWeek.id}>
                      <Separator className="h-px self-stretch" orientation="horizontal" />
                      <CrewWeek
                        className="self-stretch *:self-stretch w-auto"
                        content={
                          <>
                            <PersonBand
                              className="self-stretch w-auto"
                              line={crewWeek.line}
                              name={crewWeek.name}
                            />
                            <WeekDays
                              className="self-stretch"
                              content={crewWeek.weekDays.map((weekDay) => (
                                <WeekDay
                                  key={weekDay.id}
                                  className="min-w-0 flex-1 *:self-stretch"
                                  content={
                                    <VisitChip
                                      className="self-stretch"
                                      state={weekDay.state}
                                      hasWhat
                                      time={weekDay.time}
                                      what={weekDay.what}
                                      where={weekDay.where}
                                    />
                                  }
                                />
                              ))}
                            />
                          </>
                        }
                      />
                    </Fragment>
                  ))}
                </div>
              )}
              {((!added && refused && !addEmpty && !add && !leave && !empty && !open) ||
                (!added && !refused && addEmpty && !add && !leave && !empty && !open) ||
                (!added && !refused && !addEmpty && add && !leave && !empty && !open)) && (
                <div className="contents max-md:hidden max-md:hidden">
                  {crewWeeks3.map((crewWeek) => (
                    <Fragment key={crewWeek.id}>
                      <Separator className="h-px self-stretch" orientation="horizontal" />
                      <CrewWeek
                        className="self-stretch *:self-stretch w-auto"
                        content={
                          <>
                            <PersonBand
                              className="self-stretch w-auto"
                              line={crewWeek.line}
                              name={crewWeek.name}
                            />
                            <WeekDays
                              className="self-stretch"
                              content={crewWeek.weekDays.map((weekDay) => (
                                <WeekDay
                                  key={weekDay.id}
                                  className="min-w-0 flex-1 *:self-stretch"
                                  content={weekDay.visitChips.map((visitChip) => (
                                    <VisitChip
                                      key={visitChip.id}
                                      className="self-stretch"
                                      state={visitChip.state}
                                      hasWhat
                                      time={visitChip.time}
                                      what={visitChip.what}
                                      where={visitChip.where}
                                    />
                                  ))}
                                />
                              ))}
                            />
                          </>
                        }
                      />
                    </Fragment>
                  ))}
                </div>
              )}
              {leave && (
                <div className="contents max-md:hidden max-md:hidden">
                  {crewWeeks4.map((crewWeek) => (
                    <Fragment key={crewWeek.id}>
                      <Separator className="h-px self-stretch" orientation="horizontal" />
                      <CrewWeek
                        className="self-stretch *:self-stretch w-auto"
                        content={
                          <>
                            <PersonBand
                              className="self-stretch w-auto"
                              line={crewWeek.line}
                              name={crewWeek.name}
                            />
                            <WeekDays
                              className="self-stretch"
                              content={crewWeek.weekDays.map((weekDay) => (
                                <WeekDay
                                  key={weekDay.id}
                                  className="min-w-0 flex-1 *:self-stretch"
                                  content={
                                    <VisitChip
                                      className="self-stretch"
                                      state={weekDay.state}
                                      hasWhat={weekDay.hasWhat}
                                      note={weekDay.note}
                                      time={weekDay.time}
                                      what={weekDay.what}
                                      where={weekDay.where}
                                    />
                                  }
                                />
                              ))}
                            />
                          </>
                        }
                      />
                    </Fragment>
                  ))}
                </div>
              )}
            </>
          </div>
        )}
      </div>
      {((!added && refused && !addEmpty && !add && !leave && !empty && !open) ||
        (!added && !refused && addEmpty && !add && !leave && !empty && !open) ||
        (!added && !refused && !addEmpty && add && !leave && !empty && !open) ||
        (!added && !refused && !addEmpty && !add && !leave && !empty && open)) && (
        <>
          {refused && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.roster.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      {...addAnywayPress}
                    >
                      {t("trade.roster.form.addAnyway", { person })}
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
                          <FieldLabel>{t("trade.roster.form.who")}</FieldLabel>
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
                          <FieldLabel>{t("trade.roster.form.day")}</FieldLabel>
                          <Select
                            defaultValue={formatDay(day6, { weekday: "short", year: false })}
                            {...daySelect}
                          >
                            <SelectTrigger
                              aria-describedby={warningId}
                              className="h-9 self-stretch"
                              size="default"
                            >
                              <SelectValue>
                                {daySelect?.value === undefined
                                  ? formatDay(day6, { weekday: "short", year: false })
                                  : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{dayOptions}</SelectContent>
                          </Select>
                          <Alert id={warningId} variant="warning">
                            <AlertDescription>
                              {usuallyOffWords(person, weekdayOf(day6), reason)}
                            </AlertDescription>
                          </Alert>
                        </>
                      }
                    </Field>
                    <div className="flex gap-3 items-start self-stretch">
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.roster.form.starts")}</FieldLabel>
                            <Select defaultValue={formatClock(starts, timeZone)} {...startsSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {startsSelect?.value === undefined
                                    ? formatClock(starts, timeZone)
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{startsOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.roster.form.finishes")}</FieldLabel>
                            <Select
                              defaultValue={formatClock(finishes, timeZone)}
                              {...finishesSelect}
                            >
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {finishesSelect?.value === undefined
                                    ? formatClock(finishes, timeZone)
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{finishesOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                    </div>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.roster.form.unpaidBreak")}</FieldLabel>
                          <Select defaultValue={unpaidBreak} {...unpaidBreakSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {unpaidBreakSelect?.value === undefined ? unpaidBreak : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{unpaidBreakOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">{paidNote}</FieldDescription>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.roster.form.where")}</FieldLabel>
                          <Select defaultValue={where29} {...whereSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {whereSelect?.value === undefined ? where29 : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{whereOptions}</SelectContent>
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
                title={t("trade.roster.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      {...addAnywayPress}
                    >
                      {t("trade.roster.form.addAnyway", { person })}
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
                          <FieldLabel>{t("trade.roster.form.who")}</FieldLabel>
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
                          <FieldLabel>{t("trade.roster.form.day")}</FieldLabel>
                          <Select
                            defaultValue={formatDay(day4, { weekday: "short", year: false })}
                            {...daySelect}
                          >
                            <SelectTrigger
                              aria-describedby={warningId}
                              className="h-11 self-stretch"
                              size="touch"
                            >
                              <SelectValue>
                                {daySelect?.value === undefined
                                  ? formatDay(day4, { weekday: "short", year: false })
                                  : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{dayOptions}</SelectContent>
                          </Select>
                          <Alert id={warningId} variant="warning">
                            <AlertDescription>
                              {usuallyOffWords(person, weekdayOf(day4), reason)}
                            </AlertDescription>
                          </Alert>
                        </>
                      }
                    </Field>
                    <div className="flex gap-3 items-start self-stretch">
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.roster.form.starts")}</FieldLabel>
                            <Select defaultValue={formatClock(starts, timeZone)} {...startsSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {startsSelect?.value === undefined
                                    ? formatClock(starts, timeZone)
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{startsOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.roster.form.finishes")}</FieldLabel>
                            <Select
                              defaultValue={formatClock(finishes, timeZone)}
                              {...finishesSelect}
                            >
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {finishesSelect?.value === undefined
                                    ? formatClock(finishes, timeZone)
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{finishesOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                    </div>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.roster.form.unpaidBreak")}</FieldLabel>
                          <Select defaultValue={unpaidBreak} {...unpaidBreakSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {unpaidBreakSelect?.value === undefined ? unpaidBreak : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{unpaidBreakOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">{paidNote}</FieldDescription>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.roster.form.where")}</FieldLabel>
                          <Select defaultValue={where8} {...whereSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {whereSelect?.value === undefined ? where8 : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{whereOptions}</SelectContent>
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
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.roster.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      disabled
                      {...chooseWhoAndDayPress}
                    >
                      {t("trade.roster.form.chooseWhoAndDay")}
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
                          <FieldLabel>{t("trade.roster.form.who")}</FieldLabel>
                          <Select {...whoSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue
                                placeholder={t("trade.roster.form.who.placeholder")}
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
                          <FieldLabel>{t("trade.roster.form.day")}</FieldLabel>
                          <Select {...daySelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue
                                placeholder={t("trade.roster.form.day.placeholder")}
                              ></SelectValue>
                            </SelectTrigger>
                            <SelectContent>{dayOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <div className="flex gap-3 items-start self-stretch">
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.roster.form.starts")}</FieldLabel>
                            <Select defaultValue={formatClock(starts, timeZone)} {...startsSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {startsSelect?.value === undefined
                                    ? formatClock(starts, timeZone)
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{startsOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.roster.form.finishes")}</FieldLabel>
                            <Select
                              defaultValue={formatClock(finishes, timeZone)}
                              {...finishesSelect}
                            >
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {finishesSelect?.value === undefined
                                    ? formatClock(finishes, timeZone)
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{finishesOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                    </div>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.roster.form.unpaidBreak")}</FieldLabel>
                          <Select defaultValue={unpaidBreak} {...unpaidBreakSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {unpaidBreakSelect?.value === undefined ? unpaidBreak : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{unpaidBreakOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">{paidNote}</FieldDescription>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.roster.form.where")}</FieldLabel>
                          <Select {...whereSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue
                                placeholder={t("trade.roster.form.where.placeholder")}
                              ></SelectValue>
                            </SelectTrigger>
                            <SelectContent>{whereOptions}</SelectContent>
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
                title={t("trade.roster.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      disabled
                      {...chooseWhoAndDayPress}
                    >
                      {t("trade.roster.form.chooseWhoAndDay")}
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
                          <FieldLabel>{t("trade.roster.form.who")}</FieldLabel>
                          <Select {...whoSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue
                                placeholder={t("trade.roster.form.who.placeholder")}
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
                          <FieldLabel>{t("trade.roster.form.day")}</FieldLabel>
                          <Select {...daySelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue
                                placeholder={t("trade.roster.form.day.placeholder")}
                              ></SelectValue>
                            </SelectTrigger>
                            <SelectContent>{dayOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <div className="flex gap-3 items-start self-stretch">
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.roster.form.starts")}</FieldLabel>
                            <Select defaultValue={formatClock(starts, timeZone)} {...startsSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {startsSelect?.value === undefined
                                    ? formatClock(starts, timeZone)
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{startsOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.roster.form.finishes")}</FieldLabel>
                            <Select
                              defaultValue={formatClock(finishes, timeZone)}
                              {...finishesSelect}
                            >
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {finishesSelect?.value === undefined
                                    ? formatClock(finishes, timeZone)
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{finishesOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                    </div>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.roster.form.unpaidBreak")}</FieldLabel>
                          <Select defaultValue={unpaidBreak} {...unpaidBreakSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {unpaidBreakSelect?.value === undefined ? unpaidBreak : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{unpaidBreakOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">{paidNote}</FieldDescription>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.roster.form.where")}</FieldLabel>
                          <Select {...whereSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue
                                placeholder={t("trade.roster.form.where.placeholder")}
                              ></SelectValue>
                            </SelectTrigger>
                            <SelectContent>{whereOptions}</SelectContent>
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
                title={t("trade.roster.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      {...addPress}
                    >
                      {t("trade.roster.form.add")}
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
                          <FieldLabel>{t("trade.roster.form.who")}</FieldLabel>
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
                          <FieldLabel>{t("trade.roster.form.day")}</FieldLabel>
                          <Select
                            defaultValue={formatDay(day6, { weekday: "short", year: false })}
                            {...daySelect}
                          >
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {daySelect?.value === undefined
                                  ? formatDay(day6, { weekday: "short", year: false })
                                  : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{dayOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <div className="flex gap-3 items-start self-stretch">
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.roster.form.starts")}</FieldLabel>
                            <Select defaultValue={formatClock(starts, timeZone)} {...startsSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {startsSelect?.value === undefined
                                    ? formatClock(starts, timeZone)
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{startsOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.roster.form.finishes")}</FieldLabel>
                            <Select
                              defaultValue={formatClock(finishes, timeZone)}
                              {...finishesSelect}
                            >
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {finishesSelect?.value === undefined
                                    ? formatClock(finishes, timeZone)
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{finishesOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                    </div>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.roster.form.unpaidBreak")}</FieldLabel>
                          <Select defaultValue={unpaidBreak} {...unpaidBreakSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {unpaidBreakSelect?.value === undefined ? unpaidBreak : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{unpaidBreakOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">{paidNote}</FieldDescription>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.roster.form.where")}</FieldLabel>
                          <Select defaultValue={where29} {...whereSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {whereSelect?.value === undefined ? where29 : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{whereOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <div className="flex flex-col gap-2 items-start self-stretch">
                      <span className="self-stretch text-sm font-semibold text-foreground">
                        {t("trade.roster.form.told")}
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
                title={t("trade.roster.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      {...addPress}
                    >
                      {t("trade.roster.form.add")}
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
                          <FieldLabel>{t("trade.roster.form.who")}</FieldLabel>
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
                          <FieldLabel>{t("trade.roster.form.day")}</FieldLabel>
                          <Select
                            defaultValue={formatDay(day5, { weekday: "short", year: false })}
                            {...daySelect}
                          >
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {daySelect?.value === undefined
                                  ? formatDay(day5, { weekday: "short", year: false })
                                  : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{dayOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <div className="flex gap-3 items-start self-stretch">
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.roster.form.starts")}</FieldLabel>
                            <Select defaultValue={formatClock(starts, timeZone)} {...startsSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {startsSelect?.value === undefined
                                    ? formatClock(starts, timeZone)
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{startsOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.roster.form.finishes")}</FieldLabel>
                            <Select
                              defaultValue={formatClock(finishes, timeZone)}
                              {...finishesSelect}
                            >
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {finishesSelect?.value === undefined
                                    ? formatClock(finishes, timeZone)
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{finishesOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                    </div>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.roster.form.unpaidBreak")}</FieldLabel>
                          <Select defaultValue={unpaidBreak} {...unpaidBreakSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {unpaidBreakSelect?.value === undefined ? unpaidBreak : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{unpaidBreakOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">{paidNote}</FieldDescription>
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.roster.form.where")}</FieldLabel>
                          <Select defaultValue={where21} {...whereSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {whereSelect?.value === undefined ? where21 : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{whereOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <div className="flex flex-col gap-2 items-start self-stretch">
                      <span className="self-stretch text-sm font-semibold text-foreground">
                        {t("trade.roster.form.told")}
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
                title={title}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      {...changePress}
                    >
                      {t("trade.roster.sheet.change")}
                    </Button>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="outline"
                      size="default"
                      {...removePress}
                    >
                      {t("trade.roster.sheet.remove")}
                    </Button>
                  </>
                }
              >
                {
                  <div className="flex flex-col gap-3.5 self-stretch">
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.roster.sheet.shift")}
                      value={hours}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.roster.sheet.break")}
                      value={break2}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.roster.shift.paidHours")}
                      value={paidHours}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.roster.shift.visitsBooked")}
                      value={visitsBooked}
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
                title={title}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      {...changePress}
                    >
                      {t("trade.roster.sheet.change")}
                    </Button>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="outline"
                      size="touch"
                      {...removePress}
                    >
                      {t("trade.roster.sheet.remove")}
                    </Button>
                  </>
                }
              >
                {
                  <div className="flex flex-col gap-3.5 self-stretch">
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.roster.sheet.shift")}
                      value={hours}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.roster.sheet.break")}
                      value={break2}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.roster.shift.paidHours")}
                      value={paidHours}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.roster.shift.visitsBooked")}
                      value={visitsBooked}
                    />
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
        </>
      )}
      {/* When added: On the action that raises it: toast.message(t("trade.roster.toast.shiftAdded", { name: name7 }), { description: t("trade.roster.toast.whenTold", { when, person }), action: undoAction }) */}
    </div>
  );
}
