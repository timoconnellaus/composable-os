import { formatClock, formatDay, formatDayTime } from "@composable-os/client";
import { t } from "@composable-os/pack-bookings/messages";
import { PlusIcon } from "lucide-react";
import { type ComponentProps, Fragment, type ReactNode } from "react";
import {
  CareBadges,
  type CareMarks,
  hasCareBadges,
} from "../bookings-one-to-one-parts/class-care.tsx";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui-alert-dialog/alert-dialog.tsx";
import { AtWidth } from "../ui-at-width/at-width.tsx";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldDescription, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { DetailItem } from "../ui-record/record.tsx";
import { DayHead, PersonBand, VisitChip } from "../ui-schedule/schedule.tsx";
import { SearchSelect } from "../ui-search-select/search-select.tsx";
import { Separator } from "../ui-separator/separator.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { cn } from "../ui-utils/utils.ts";
import { CrewWeek, WeekDay, WeekDays, WeekHead } from "../ui-week/week.tsx";

export interface StaffTimetableViewDayHead {
  id: string;
  day: string;
  count: number;
  today: boolean;
}

export interface StaffTimetableViewVisitChip {
  id: string;
  time: string;
  what: string;
  where: string;
  visitChipPress?: Partial<ComponentProps<typeof VisitChip>>;
}

export interface StaffTimetableViewVisitChip2 {
  id: string;
  time: string;
  what: string;
  where: string;
  visitChipPress?: Partial<ComponentProps<typeof VisitChip>>;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
}

export interface StaffTimetableViewWeekDay {
  id: string;
  visitChips: StaffTimetableViewVisitChip2[];
}

export interface StaffTimetableViewVisitChip3 {
  id: string;
  visitChipPress?: Partial<ComponentProps<typeof VisitChip>>;
  time?: string;
  what?: string;
  where?: string;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
}

export interface StaffTimetableViewWeekDay2 {
  id: string;
  visitChips: StaffTimetableViewVisitChip3[];
}

export interface StaffTimetableViewVisitChip4 {
  id: string;
  time?: string;
  what?: string;
  where?: string;
  visitChipPress?: Partial<ComponentProps<typeof VisitChip>>;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
}

export interface StaffTimetableViewWeekDay3 {
  id: string;
  visitChips: StaffTimetableViewVisitChip4[];
}

export interface StaffTimetableViewCrewWeek {
  id: string;
  line: string;
  name: string;
  weekDays: StaffTimetableViewWeekDay3[];
}

export interface StaffTimetableViewToggleGroupItem {
  id: string;
  day: string;
  toggleGroupItemPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  pressed: boolean;
}

export interface StaffTimetableViewCrewWeek2 {
  id: string;
  line: string;
  name: string;
  visitChips: StaffTimetableViewVisitChip2[];
}

export interface StaffTimetableViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  title: string;
  workRowPress?: Partial<ComponentProps<typeof WorkRow>>;
  /** Their bookings are on hold: said beside the name, never why (stage 146). */
  onHold?: boolean;
  /** What the class needs that they do not have (any more): "Needs Reformer Intro" (stage 157). */
  missing?: string | null;
  /** Photos they said no to, and what is still to sign (stage 178). */
  care?: CareMarks;
  divider: boolean;
}

export interface StaffTimetableViewQueueGroup {
  id: string;
  label: string;
  count: number;
  workRows: StaffTimetableViewWorkRow[];
}

export interface StaffTimetableViewWorkRow2 {
  id: string;
  fact1: string;
  fact2: string;
  title: string;
  workRowPress?: Partial<ComponentProps<typeof WorkRow>>;
  /** Their bookings are on hold: said beside the name, never why (stage 146). */
  onHold?: boolean;
  /** What the class needs that they do not have (any more): "Needs Reformer Intro" (stage 157). */
  missing?: string | null;
  /** Photos they said no to, and what is still to sign (stage 178). */
  care?: CareMarks;
}

export interface StaffTimetableViewProps {
  empty?: boolean;
  open?: boolean;
  freed?: boolean;
  cancelLate?: boolean;
  cancelInTime?: boolean;
  cancelClass?: boolean;
  bookFull?: boolean;
  move?: boolean;
  previousWeekPress?: Partial<ComponentProps<typeof Button>>;
  nextWeekPress?: Partial<ComponentProps<typeof Button>>;
  bookSomeoneInPress?: Partial<ComponentProps<typeof Button>>;
  weekStart: string;
  day2: string;
  dayHeads: StaffTimetableViewDayHead[];
  timeZone: string | null;
  crewWeeks: StaffTimetableViewCrewWeek[];
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  toggleGroupItems: StaffTimetableViewToggleGroupItem[];
  crewWeeks2: StaffTimetableViewCrewWeek2[];
  actionPress?: Partial<ComponentProps<typeof Button>>;
  from?: string;
  to?: string;
  title: string;
  description: string;
  bookSomeoneInPress2?: Partial<ComponentProps<typeof Button>>;
  cancelClassPress?: Partial<ComponentProps<typeof Button>>;
  when: string;
  title11: string;
  workRows: StaffTimetableViewWorkRow[];
  count7: number;
  count8: number;
  /** Under the lists in the class's sheet: who needs what. */
  sheetMore?: ReactNode;
  queueGroups: StaffTimetableViewQueueGroup[];
  workRows3: StaffTimetableViewWorkRow2[];
  name3: string;
  name4: string;
  summary: string;
  keepPlacePress?: Partial<ComponentProps<typeof Button>>;
  cancelPlaceLatePress?: Partial<ComponentProps<typeof Button>>;
  cancelPlacePress?: Partial<ComponentProps<typeof Button>>;
  title18: string;
  reason: string;
  reasonInput?: Partial<ComponentProps<typeof Input>>;
  /** What members read of why the class is cancelled. */
  membersReasonInput?: Partial<ComponentProps<typeof Input>>;
  keepClassPress?: Partial<ComponentProps<typeof Button>>;
  count9: number;
  cancelAndTellPress?: Partial<ComponentProps<typeof Button>>;
  className: string;
  when2: string;
  memberSearchSelect: ComponentProps<typeof SearchSelect>;
  closePress?: Partial<ComponentProps<typeof Button>>;
  addToWaitlistPress?: Partial<ComponentProps<typeof Button>>;
  moveToSearchSelect: ComponentProps<typeof SearchSelect>;
  movePress?: Partial<ComponentProps<typeof Button>>;
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
  alertDialogOnOpenChange?: ComponentProps<typeof AlertDialog>["onOpenChange"];
  dialogOnOpenChange?: ComponentProps<typeof Dialog>["onOpenChange"];
}

/** What staff see beside a name: that they are on hold, never why, and what they are missing. */
function Marks({
  onHold,
  missing,
  care,
}: Pick<StaffTimetableViewWorkRow, "onHold" | "missing" | "care">) {
  return (
    <>
      {onHold ? (
        <Badge className="phone:self-start" variant="warning">
          {t("gym.bookings.onHold")}
        </Badge>
      ) : null}
      {missing ? (
        <Badge className="phone:self-start" variant="warning">
          {missing}
        </Badge>
      ) : null}
      <CareBadges care={care} />
    </>
  );
}

export function StaffTimetableView({
  empty = false,
  open = false,
  freed = false,
  cancelLate = false,
  cancelInTime = false,
  cancelClass = false,
  bookFull = false,
  move = false,
  previousWeekPress,
  nextWeekPress,
  bookSomeoneInPress,
  weekStart,
  day2,
  dayHeads,
  timeZone,
  crewWeeks,
  buttonPress,
  toggleGroupItems,
  crewWeeks2,
  actionPress,
  from,
  to,
  title,
  description,
  bookSomeoneInPress2,
  cancelClassPress,
  when,
  title11,
  workRows,
  count7,
  count8,
  sheetMore,
  queueGroups,
  workRows3,
  name3,
  name4,
  summary,
  keepPlacePress,
  cancelPlaceLatePress,
  cancelPlacePress,
  title18,
  reason,
  reasonInput,
  membersReasonInput,
  keepClassPress,
  count9,
  cancelAndTellPress,
  className,
  when2,
  memberSearchSelect,
  closePress,
  addToWaitlistPress,
  moveToSearchSelect,
  movePress,
  itemSheetOnOpenChange,
  alertDialogOnOpenChange,
  dialogOnOpenChange,
}: StaffTimetableViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        {!empty && (
          <PageHeader
            className="self-stretch max-md:hidden"
            dated
            title={t("gym.timetable.week.title", {
              weekStart: formatDay(weekStart, { year: false }),
            })}
            count={false}
            actions={
              <>
                <Button className="h-9" variant="outline" size="default" {...previousWeekPress}>
                  {t("gym.timetable.previousWeek")}
                </Button>
                <Button className="h-9" variant="outline" size="default" {...nextWeekPress}>
                  {t("gym.timetable.nextWeek")}
                </Button>
                <Button
                  className="h-9 px-3"
                  variant="default"
                  size="default"
                  {...bookSomeoneInPress}
                >
                  <PlusIcon />
                  {t("gym.timetable.bookSomeoneIn")}
                </Button>
              </>
            }
          />
        )}
        {!empty && (
          <PageHeader
            className="self-stretch md:hidden"
            dated
            title={formatDay(day2, { weekday: "short", year: false })}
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
            title={t("gym.timetable.week.title", {
              weekStart: formatDay(weekStart, { year: false }),
            })}
            count={false}
            actions={
              <>
                <Button className="h-9" variant="outline" size="default" {...previousWeekPress}>
                  {t("gym.timetable.previousWeek")}
                </Button>
                <Button className="h-9" variant="outline" size="default" {...nextWeekPress}>
                  {t("gym.timetable.nextWeek")}
                </Button>
              </>
            }
          />
        )}
        {empty && (
          <PageHeader
            className="self-stretch md:hidden"
            dated
            title={t("gym.timetable.week.title", {
              weekStart: formatDay(weekStart, { year: false }),
            })}
            count={false}
          />
        )}
      </>
      {empty && (
        <div className="flex flex-col items-start self-stretch overflow-hidden md:hidden">
          <div className="flex flex-col gap-4 px-4 pt-3 pb-6 items-start self-stretch">
            <EmptyState
              className="self-stretch"
              title={t("gym.timetable.empty.title")}
              description={
                from !== undefined && to !== undefined
                  ? t("gym.timetable.empty.closed", {
                      from: formatDay(from, { weekday: "short", year: false }),
                      to: formatDay(to, { weekday: "short", year: false }),
                    })
                  : undefined
              }
              action={
                <Button className="h-11" variant="outline" size="touch" {...actionPress}>
                  {t("gym.timetable.empty.action")}
                </Button>
              }
            />
          </div>
        </div>
      )}
      {!empty && (
        <div className="flex flex-col items-start self-stretch overflow-hidden md:hidden">
          <div className="flex flex-col gap-2 px-4 pt-3 pb-6 items-start self-stretch">
            <ToggleGroup
              className="self-stretch *:self-stretch w-auto"
              value={toggleGroupItems.find((item) => item.pressed)?.day ?? ""}
              type="single"
              variant="outline"
              size="default"
              spacing={1}
            >
              {toggleGroupItems.map((toggleGroupItem) => (
                <ToggleGroupItem
                  key={toggleGroupItem.id}
                  className="min-w-0 flex-1 h-11 min-w-11"
                  value={toggleGroupItem.day}
                  {...toggleGroupItem.toggleGroupItemPress}
                >
                  {toggleGroupItem.day}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {crewWeeks2.map((crewWeek) => (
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
                      <WeekDay
                        className="self-stretch *:self-stretch w-auto"
                        content={crewWeek.visitChips.map((visitChip) => (
                          <VisitChip
                            key={visitChip.id}
                            className="self-stretch"
                            state={visitChip.state}
                            hasWhat
                            time={formatClock(visitChip.time, timeZone)}
                            what={visitChip.what}
                            where={visitChip.where}
                            {...visitChip.visitChipPress}
                          />
                        ))}
                      />
                    </>
                  }
                />
              </Fragment>
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-col items-start self-stretch overflow-hidden max-md:hidden">
        <div
          className={cn(
            "flex flex-col px-6 self-stretch",
            !empty && "md:pt-4 md:pb-8 md:items-start",
            empty && "md:gap-4 md:py-12 md:items-center",
          )}
        >
          {empty && (
            <EmptyState
              className="w-128 max-md:hidden"
              title={t("gym.timetable.empty.title")}
              description={
                from !== undefined && to !== undefined
                  ? t("gym.timetable.empty.closed", {
                      from: formatDay(from, { weekday: "short", year: false }),
                      to: formatDay(to, { weekday: "short", year: false }),
                    })
                  : undefined
              }
              action={
                <Button className="h-9" variant="outline" size="default" {...actionPress}>
                  {t("gym.timetable.empty.action")}
                </Button>
              }
            />
          )}
          {!empty && (
            <WeekHead
              className="self-stretch max-md:hidden"
              content={dayHeads.map((dayHead) => (
                <DayHead
                  key={dayHead.id}
                  className="min-w-0 flex-1"
                  today={dayHead.today}
                  day={formatDay(dayHead.day, { weekday: "short", year: false })}
                  load={t("gym.timetable.dayCount", { count: dayHead.count })}
                />
              ))}
            />
          )}
          {!empty && (
            <div className="contents max-md:hidden">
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
                              content={weekDay.visitChips.map((visitChip) => (
                                <VisitChip
                                  key={visitChip.id}
                                  className="self-stretch"
                                  state={visitChip.state}
                                  hasWhat
                                  time={formatClock(visitChip.time, timeZone)}
                                  what={visitChip.what}
                                  where={visitChip.where}
                                  {...visitChip.visitChipPress}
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
        </div>
      </div>
      {((!empty &&
        !open &&
        freed &&
        !cancelLate &&
        !cancelInTime &&
        !cancelClass &&
        !bookFull &&
        !move) ||
        (!empty &&
          !open &&
          !freed &&
          cancelLate &&
          !cancelInTime &&
          !cancelClass &&
          !bookFull &&
          !move)) && (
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
                  {...bookSomeoneInPress2}
                >
                  {t("gym.class.bookSomeoneIn")}
                </Button>
                <Button
                  className="h-9 self-stretch w-auto"
                  variant="outline"
                  size="default"
                  {...cancelClassPress}
                >
                  {t("gym.class.cancelClass")}
                </Button>
              </>
            }
          >
            {
              <div className="flex flex-col gap-3.5 self-stretch">
                <DetailItem
                  className="self-stretch"
                  label={t("gym.class.checkIn")}
                  value={t("gym.class.checkInOpens", { when })}
                />
                <QueueGroup
                  className="self-stretch"
                  tone="plain"
                  hasNote={false}
                  label={t("gym.bookings.booked")}
                  rows={workRows.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      breakpoint="phone"
                      state="default"
                      divider={workRow.divider}
                      fact1={workRow.fact1}
                      fact2={workRow.fact2}
                      hasAction={Boolean(
                        workRow.onHold || workRow.missing || hasCareBadges(workRow.care),
                      )}
                      action={
                        <Marks
                          onHold={workRow.onHold}
                          missing={workRow.missing}
                          care={workRow.care}
                        />
                      }
                      hasAttention={false}
                      hasFact1
                      hasFact2
                      hasFact3={false}
                      hasLine={false}
                      hasName={false}
                      strongFact2={false}
                      title={workRow.title}
                      {...workRow.workRowPress}
                    />
                  ))}
                  count={count7}
                />
                <QueueGroup
                  className="self-stretch"
                  tone="plain"
                  hasNote={false}
                  label={t("gym.bookings.waitlist")}
                  rows={workRows3.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      breakpoint="phone"
                      state="default"
                      divider={false}
                      fact1={workRow.fact1}
                      fact2={workRow.fact2}
                      hasAction={Boolean(
                        workRow.onHold || workRow.missing || hasCareBadges(workRow.care),
                      )}
                      action={
                        <Marks
                          onHold={workRow.onHold}
                          missing={workRow.missing}
                          care={workRow.care}
                        />
                      }
                      hasAttention={false}
                      hasFact1
                      hasFact2
                      hasFact3={false}
                      hasLine={false}
                      hasName={false}
                      strongFact2={false}
                      title={workRow.title}
                      {...workRow.workRowPress}
                    />
                  ))}
                  count={count8}
                />
                {sheetMore}
              </div>
            }
          </ItemSheet>
        </AtWidth>
      )}
      {freed && (
        <div className="contents max-md:hidden">
          {/* On the action that raises it: toast.success(t("gym.bookings.placeCancelled", { name: name4 }), { description: t("gym.timetable.placeGiven", { name: name3 }), action: undoAction }) */}
        </div>
      )}
      {((!empty &&
        open &&
        !freed &&
        !cancelLate &&
        !cancelInTime &&
        !cancelClass &&
        !bookFull &&
        !move) ||
        (!empty &&
          !open &&
          !freed &&
          !cancelLate &&
          cancelInTime &&
          !cancelClass &&
          !bookFull &&
          !move) ||
        (!empty &&
          !open &&
          !freed &&
          !cancelLate &&
          !cancelInTime &&
          cancelClass &&
          !bookFull &&
          !move) ||
        (!empty &&
          !open &&
          !freed &&
          !cancelLate &&
          !cancelInTime &&
          !cancelClass &&
          bookFull &&
          !move) ||
        (!empty &&
          !open &&
          !freed &&
          !cancelLate &&
          !cancelInTime &&
          !cancelClass &&
          !bookFull &&
          move)) && (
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
                  {...bookSomeoneInPress2}
                >
                  {t("gym.class.bookSomeoneIn")}
                </Button>
                <Button
                  className="h-9 self-stretch w-auto"
                  variant="outline"
                  size="default"
                  {...cancelClassPress}
                >
                  {t("gym.class.cancelClass")}
                </Button>
              </>
            }
          >
            {
              <>
                <DetailItem
                  className="self-stretch"
                  label={t("gym.class.checkIn")}
                  value={t("gym.class.checkInOpens", { when })}
                />
                {queueGroups.map((queueGroup) => (
                  <QueueGroup
                    key={queueGroup.id}
                    className="self-stretch"
                    tone="plain"
                    hasNote={false}
                    label={queueGroup.label}
                    rows={queueGroup.workRows.map((workRow) => (
                      <WorkRow
                        key={workRow.id}
                        className="self-stretch"
                        breakpoint="phone"
                        state="default"
                        divider={workRow.divider}
                        fact1={workRow.fact1}
                        fact2={workRow.fact2}
                        hasAction={Boolean(
                          workRow.onHold || workRow.missing || hasCareBadges(workRow.care),
                        )}
                        action={
                          <Marks
                            onHold={workRow.onHold}
                            missing={workRow.missing}
                            care={workRow.care}
                          />
                        }
                        hasAttention={false}
                        hasFact1
                        hasFact2
                        hasFact3={false}
                        hasLine={false}
                        hasName={false}
                        strongFact2={false}
                        title={workRow.title}
                        {...workRow.workRowPress}
                      />
                    ))}
                    count={queueGroup.count}
                  />
                ))}
              </>
            }
          </ItemSheet>
        </AtWidth>
      )}
      {((!empty &&
        !open &&
        !freed &&
        cancelLate &&
        !cancelInTime &&
        !cancelClass &&
        !bookFull &&
        !move) ||
        (!empty &&
          !open &&
          !freed &&
          !cancelLate &&
          cancelInTime &&
          !cancelClass &&
          !bookFull &&
          !move)) && (
        <>
          {cancelLate && (
            <AtWidth phone={false}>
              <AlertDialog open onOpenChange={alertDialogOnOpenChange}>
                <AlertDialogContent size="default">
                  <AlertDialogHeader>
                    <AlertDialogTitle>{title11}</AlertDialogTitle>
                    <AlertDialogDescription>{summary}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    {
                      <>
                        <Button
                          className="h-9"
                          variant="outline"
                          size="default"
                          {...keepPlacePress}
                        >
                          {t("gym.bookings.keepPlace")}
                        </Button>
                        <Button
                          className="h-9"
                          variant="destructive"
                          size="default"
                          {...cancelPlaceLatePress}
                        >
                          {t("gym.bookings.cancelPlaceLate")}
                        </Button>
                      </>
                    }
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </AtWidth>
          )}
          {!cancelLate && (
            <AtWidth phone={false}>
              <AlertDialog open onOpenChange={alertDialogOnOpenChange}>
                <AlertDialogContent size="default">
                  <AlertDialogHeader>
                    <AlertDialogTitle>{title18}</AlertDialogTitle>
                    <AlertDialogDescription>{summary}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    {
                      <>
                        <Button
                          className="h-9"
                          variant="outline"
                          size="default"
                          {...keepPlacePress}
                        >
                          {t("gym.bookings.keepPlace")}
                        </Button>
                        <Button
                          className="h-9"
                          variant="destructive"
                          size="default"
                          {...cancelPlacePress}
                        >
                          {t("gym.bookings.cancelPlace")}
                        </Button>
                      </>
                    }
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </AtWidth>
          )}
        </>
      )}
      {((!empty &&
        !open &&
        !freed &&
        !cancelLate &&
        !cancelInTime &&
        cancelClass &&
        !bookFull &&
        !move) ||
        (!empty &&
          !open &&
          !freed &&
          !cancelLate &&
          !cancelInTime &&
          !cancelClass &&
          bookFull &&
          !move) ||
        (!empty &&
          !open &&
          !freed &&
          !cancelLate &&
          !cancelInTime &&
          !cancelClass &&
          !bookFull &&
          move)) && (
        <>
          {cancelClass && (
            <AtWidth phone={false}>
              <Dialog open onOpenChange={dialogOnOpenChange}>
                <DialogContent showCloseButton>
                  <DialogHeader>
                    <DialogTitle>
                      {t("gym.bookings.cancelNamed", {
                        className,
                        when: formatDayTime(when2, {
                          weekday: "short",
                          year: false,
                          zone: timeZone,
                        }),
                      })}
                    </DialogTitle>
                    <DialogDescription>{summary}</DialogDescription>
                  </DialogHeader>
                  <Field className="self-stretch" orientation="vertical" need="optional">
                    <FieldLabel>{t("gym.class.membersReason")}</FieldLabel>
                    <Input className="h-9 self-stretch" maxLength={200} {...membersReasonInput} />
                    <FieldDescription>{t("gym.class.membersReasonLine")}</FieldDescription>
                  </Field>
                  <Field className="self-stretch" orientation="vertical">
                    <FieldLabel>{t("gym.class.reason")}</FieldLabel>
                    <Input className="h-9 self-stretch" defaultValue={reason} {...reasonInput} />
                  </Field>
                  <DialogFooter>
                    {
                      <>
                        <Button
                          className="h-9"
                          variant="outline"
                          size="default"
                          {...keepClassPress}
                        >
                          {t("gym.class.keepClass")}
                        </Button>
                        <Button
                          className="h-9"
                          variant="destructive"
                          size="default"
                          {...cancelAndTellPress}
                        >
                          {t("gym.class.cancelAndTell", { count: count9 })}
                        </Button>
                      </>
                    }
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </AtWidth>
          )}
          {bookFull && (
            <AtWidth phone={false}>
              <Dialog open onOpenChange={dialogOnOpenChange}>
                <DialogContent showCloseButton>
                  <DialogHeader>
                    <DialogTitle>{t("gym.bookings.bookSomeoneInto", { className })}</DialogTitle>
                    <DialogDescription>{summary}</DialogDescription>
                  </DialogHeader>
                  {
                    <Field className="self-stretch" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("gym.timetable.member")}</FieldLabel>
                          <SearchSelect className="h-9 self-stretch" {...memberSearchSelect} />
                        </>
                      }
                    </Field>
                  }
                  <DialogFooter>
                    {
                      <>
                        <Button className="h-9" variant="outline" size="default" {...closePress}>
                          {t("gym.timetable.close")}
                        </Button>
                        <Button
                          className="h-9"
                          variant="default"
                          size="default"
                          {...addToWaitlistPress}
                        >
                          {t("gym.bookings.addToWaitlist", { name: name3 })}
                        </Button>
                      </>
                    }
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </AtWidth>
          )}
          {move && (
            <AtWidth phone={false}>
              <Dialog open onOpenChange={dialogOnOpenChange}>
                <DialogContent showCloseButton>
                  <DialogHeader>
                    <DialogTitle>
                      {t("gym.bookings.moveToAnotherClass", { name: name4 })}
                    </DialogTitle>
                    <DialogDescription>{summary}</DialogDescription>
                  </DialogHeader>
                  {
                    <Field className="self-stretch" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("gym.timetable.moveTo")}</FieldLabel>
                          <SearchSelect className="h-9 self-stretch" {...moveToSearchSelect} />
                        </>
                      }
                    </Field>
                  }
                  <DialogFooter>
                    {
                      <>
                        <Button className="h-9" variant="outline" size="default" {...closePress}>
                          {t("gym.timetable.close")}
                        </Button>
                        <Button className="h-9" variant="default" size="default" {...movePress}>
                          {t("gym.bookings.move", { name: name3 })}
                        </Button>
                      </>
                    }
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </AtWidth>
          )}
        </>
      )}
    </div>
  );
}
