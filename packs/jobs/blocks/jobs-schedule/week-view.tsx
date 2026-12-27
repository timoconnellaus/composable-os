import { formatClock } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { PlusIcon } from "lucide-react";
import { type ComponentProps, Fragment } from "react";
import { History } from "../jobs-parts/history.tsx";
import { Alert, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { AtWidth } from "../ui-at-width/at-width.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PartyCard } from "../ui-party-card/party-card.tsx";
import { DetailItem } from "../ui-record/record.tsx";
import { DayHead, PersonBand, VisitChip } from "../ui-schedule/schedule.tsx";
import { Separator } from "../ui-separator/separator.tsx";
import { TimelineEntry } from "../ui-timeline/timeline.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { cn } from "../ui-utils/utils.ts";
import { CrewWeek, WeekDay, WeekDays, WeekHead } from "../ui-week/week.tsx";

export interface WeekByPersonViewDayHead {
  id: string;
  day: string;
  dayLoad: string;
  today: boolean;
}

export interface WeekByPersonViewVisitChip {
  id: string;
  time: string;
  what: string;
  where: string;
  visitChipPress?: Partial<ComponentProps<typeof VisitChip>>;
}

export interface WeekByPersonViewVisitChip2 {
  id: string;
  time: string;
  what: string;
  where: string;
  visitChipPress?: Partial<ComponentProps<typeof VisitChip>>;
  ends?: string;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
}

export interface WeekByPersonViewWeekDay {
  id: string;
  visitChips: WeekByPersonViewVisitChip2[];
}

export interface WeekByPersonViewVisitChip3 {
  id: string;
  time: string;
  what: string;
  where: string;
  visitChipPress?: Partial<ComponentProps<typeof VisitChip>>;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
}

export interface WeekByPersonViewWeekDay2 {
  id: string;
  visitChips: WeekByPersonViewVisitChip3[];
}

export interface WeekByPersonViewVisitChip4 {
  id: string;
  time: string;
  what: string;
  visitChipPress?: Partial<ComponentProps<typeof VisitChip>>;
}

export interface WeekByPersonViewVisitChip5 {
  id: string;
  time: string;
  what: string;
  where?: string;
  visitChipPress?: Partial<ComponentProps<typeof VisitChip>>;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
}

export interface WeekByPersonViewWeekDay3 {
  id: string;
  visitChips: WeekByPersonViewVisitChip5[];
}

export interface WeekByPersonViewVisitChip6 {
  id: string;
  time: string;
  what: string;
  where?: string;
  visitChipPress?: Partial<ComponentProps<typeof VisitChip>>;
  ends?: string;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
}

export interface WeekByPersonViewWeekDay4 {
  id: string;
  visitChips: WeekByPersonViewVisitChip6[];
}

export interface WeekByPersonViewCrewWeek {
  id: string;
  line: string;
  name: string;
  personBandPress?: Partial<ComponentProps<typeof PersonBand>>;
  weekDays: WeekByPersonViewWeekDay4[];
}

export interface WeekByPersonViewToggleGroupItem {
  id: string;
  day: string;
  toggleGroupItemPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  pressed: boolean;
}

export interface WeekByPersonViewVisitChip7 {
  id: string;
  time: string;
  what: string;
  where: string;
  visitChipPress?: Partial<ComponentProps<typeof VisitChip>>;
  note?: string;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
}

export interface WeekByPersonViewCrewWeek2 {
  id: string;
  line: string;
  name: string;
  personBandPress?: Partial<ComponentProps<typeof PersonBand>>;
  visitChips: WeekByPersonViewVisitChip7[];
}

export interface WeekByPersonViewTimelineEntry {
  id: string;
  body?: string;
  meta: string;
  what: string;
  hasBody: boolean;
}

export interface WeekByPersonViewPartyCard {
  id: string;
  removeCrewPress?: Partial<ComponentProps<typeof Button>>;
  crewName: string;
  van: string;
}

export interface WeekByPersonViewCrewWeek3 {
  id: string;
  line: string;
  name: string;
  personBandPress?: Partial<ComponentProps<typeof PersonBand>>;
  visitChips: WeekByPersonViewVisitChip3[];
}

export interface WeekByPersonViewWeekDay5 {
  id: string;
  visitChips: WeekByPersonViewVisitChip7[];
}

export interface WeekByPersonViewVisitChip8 {
  id: string;
  time: string;
  what: string;
  visitChipPress?: Partial<ComponentProps<typeof VisitChip>>;
  where?: string;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
}

export interface WeekByPersonViewWeekDay6 {
  id: string;
  visitChips: WeekByPersonViewVisitChip4[];
}

export interface WeekByPersonViewVisitChip9 {
  id: string;
  time: string;
  what: string;
  where?: string;
  visitChipPress?: Partial<ComponentProps<typeof VisitChip>>;
  note?: string;
  state: NonNullable<ComponentProps<typeof VisitChip>["state"]>;
}

export interface WeekByPersonViewWeekDay7 {
  id: string;
  visitChips: WeekByPersonViewVisitChip9[];
}

export interface WeekByPersonViewCrewWeek4 {
  id: string;
  line: string;
  name: string;
  personBandPress?: Partial<ComponentProps<typeof PersonBand>>;
  weekDays: WeekByPersonViewWeekDay7[];
}

export interface WeekByPersonViewCrewWeek5 {
  id: string;
  line: string;
  name: string;
  personBandPress?: Partial<ComponentProps<typeof PersonBand>>;
  visitChips: WeekByPersonViewVisitChip5[];
}

export interface WeekByPersonViewCrewWeek6 {
  id: string;
  line: string;
  name: string;
  personBandPress?: Partial<ComponentProps<typeof PersonBand>>;
  weekDays: WeekByPersonViewWeekDay3[];
}

export interface WeekByPersonViewProps {
  open?: boolean;
  choosing?: boolean;
  sick?: boolean;
  none?: boolean;
  previousPress?: Partial<ComponentProps<typeof Button>>;
  nextPress?: Partial<ComponentProps<typeof Button>>;
  bookVisitPress?: Partial<ComponentProps<typeof Button>>;
  title: string;
  dayHeads: WeekByPersonViewDayHead[];
  timeZone: string | null;
  visitChips15: WeekByPersonViewVisitChip[];
  line4: string;
  name4: string;
  personBandPress4?: Partial<ComponentProps<typeof PersonBand>>;
  visitChips17: WeekByPersonViewVisitChip3[];
  crewWeeks: WeekByPersonViewCrewWeek[];
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  title2: string;
  toggleGroupItems: WeekByPersonViewToggleGroupItem[];
  crewWeeks2: WeekByPersonViewCrewWeek2[];
  visitChips22: WeekByPersonViewVisitChip3[];
  description: string;
  movePress?: Partial<ComponentProps<typeof Button>>;
  openJobPress?: Partial<ComponentProps<typeof Button>>;
  window: string;
  lengthAndLicence: string;
  textPress?: Partial<ComponentProps<typeof Button>>;
  callPress?: Partial<ComponentProps<typeof Button>>;
  phone: string;
  name5: string;
  partyRole: string;
  timelineEntries: WeekByPersonViewTimelineEntry[];
  partyCards: WeekByPersonViewPartyCard[];
  title3: string;
  crewWeeks3: WeekByPersonViewCrewWeek3[];
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  customer: string;
  crewWeeks4: WeekByPersonViewCrewWeek4[];
  crewWeeks5: WeekByPersonViewCrewWeek5[];
  crewWeeks6: WeekByPersonViewCrewWeek6[];
  actionPress?: Partial<ComponentProps<typeof Button>>;
  count?: number;
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
}

export function WeekByPersonView({
  open = false,
  choosing = false,
  sick = false,
  none = false,
  previousPress,
  nextPress,
  bookVisitPress,
  title,
  dayHeads,
  timeZone,
  visitChips15,
  line4,
  name4,
  personBandPress4,
  visitChips17,
  crewWeeks,
  buttonPress,
  title2,
  toggleGroupItems,
  crewWeeks2,
  visitChips22,
  description,
  movePress,
  openJobPress,
  window,
  lengthAndLicence,
  textPress,
  callPress,
  phone,
  name5,
  partyRole,
  timelineEntries,
  partyCards,
  title3,
  crewWeeks3,
  cancelPress,
  customer,
  crewWeeks4,
  crewWeeks5,
  crewWeeks6,
  actionPress,
  count,
  itemSheetOnOpenChange,
}: WeekByPersonViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        {((!open && !choosing && !sick && !none) ||
          (open && !choosing && !sick && !none) ||
          (!open && !choosing && sick && !none)) && (
          <PageHeader
            className="self-stretch max-md:hidden"
            dated
            title={title}
            count={false}
            actions={
              <>
                <Button className="h-9" variant="outline" size="default" {...previousPress}>
                  {t("trade.schedule.week.previous")}
                </Button>
                <Button className="h-9" variant="outline" size="default" {...nextPress}>
                  {t("trade.schedule.week.next")}
                </Button>
                <Button className="h-9 px-3" variant="default" size="default" {...bookVisitPress}>
                  <PlusIcon />
                  {t("trade.schedule.action.bookVisit")}
                </Button>
              </>
            }
          />
        )}
        {!open && !choosing && !sick && !none && (
          <PageHeader
            className="self-stretch md:hidden"
            dated
            title={title2}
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
        {open && (
          <PageHeader
            className="self-stretch md:hidden"
            dated
            title={title3}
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
        {choosing && (
          <PageHeader
            className="self-stretch max-md:hidden"
            dated
            title={title}
            count={false}
            actions={
              <>
                <Button className="h-9" variant="outline" size="default" {...previousPress}>
                  {t("trade.schedule.week.previous")}
                </Button>
                <Button className="h-9" variant="outline" size="default" {...nextPress}>
                  {t("trade.schedule.week.next")}
                </Button>
                <Button className="h-9" variant="outline" size="default" {...cancelPress}>
                  {t("trade.schedule.booking.cancel")}
                </Button>
              </>
            }
          />
        )}
        {((!open && choosing && !sick && !none) || (!open && !choosing && !sick && none)) && (
          <PageHeader className="self-stretch md:hidden" dated title={title2} count={false} />
        )}
        {none && (
          <PageHeader className="self-stretch max-md:hidden" dated title={title} count={false} />
        )}
      </>
      <div
        className={cn(
          "flex flex-col md:px-6 self-stretch max-md:px-4",
          !none && "md:pt-4 md:pb-8 items-start max-md:gap-2 max-md:pt-3 max-md:pb-6",
          none && "gap-4 md:py-12 items-center max-md:py-8",
        )}
      >
        {none && (
          <>
            <EmptyState
              className="w-128 max-md:hidden"
              title={t("trade.schedule.empty.title")}
              description={
                count !== undefined
                  ? t("trade.schedule.empty.visitsToArrange", { count })
                  : undefined
              }
              action={
                <Button className="h-9" variant="default" size="default" {...actionPress}>
                  {t("trade.schedule.empty.action")}
                </Button>
              }
            />
            <EmptyState
              className="self-stretch md:hidden"
              title={t("trade.schedule.empty.title")}
              description={
                count !== undefined
                  ? t("trade.schedule.empty.visitsToArrange", { count })
                  : undefined
              }
              action={
                <Button className="h-11" variant="default" size="touch" {...actionPress}>
                  {t("trade.schedule.empty.action")}
                </Button>
              }
            />
          </>
        )}
        {choosing && (
          <div className="flex flex-col gap-2 md:pb-4 items-start self-stretch max-md:pb-1">
            <Alert className="self-stretch" variant="default">
              <AlertTitle>{t("trade.schedule.booking.title", { customer })}</AlertTitle>
              <AlertDescription>{description}</AlertDescription>
            </Alert>
            <Button
              className="h-11 self-stretch min-w-11 w-auto md:hidden"
              variant="outline"
              size="touch"
              {...cancelPress}
            >
              {t("trade.schedule.booking.cancel")}
            </Button>
          </div>
        )}
        {!none && (
          <ToggleGroup
            className="self-stretch *:self-stretch w-auto md:hidden"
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
        {!none && (
          <div className="flex flex-col items-start self-stretch">
            <>
              {!open && !choosing && !sick && !none && (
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
                              {...crewWeek.personBandPress}
                            />
                            <WeekDay
                              className="self-stretch *:self-stretch w-auto"
                              content={crewWeek.visitChips.map((visitChip) => (
                                <VisitChip
                                  key={visitChip.id}
                                  className="self-stretch"
                                  state={visitChip.state}
                                  hasWhat
                                  note={visitChip.note}
                                  time={visitChip.time}
                                  what={visitChip.what}
                                  where={visitChip.where}
                                  {...visitChip.visitChipPress}
                                />
                              ))}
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
                  {crewWeeks3.map((crewWeek) => (
                    <Fragment key={crewWeek.id}>
                      <CrewWeek
                        className="self-stretch *:self-stretch w-auto"
                        content={
                          <>
                            <PersonBand
                              className="self-stretch w-auto"
                              line={crewWeek.line}
                              name={crewWeek.name}
                              {...crewWeek.personBandPress}
                            />
                            <WeekDay
                              className="self-stretch *:self-stretch w-auto"
                              content={crewWeek.visitChips.map((visitChip) => (
                                <VisitChip
                                  key={visitChip.id}
                                  className="self-stretch"
                                  state={visitChip.state}
                                  hasWhat
                                  time={visitChip.time}
                                  what={visitChip.what}
                                  where={visitChip.where}
                                  {...visitChip.visitChipPress}
                                />
                              ))}
                            />
                          </>
                        }
                      />
                      <Separator className="h-px self-stretch" orientation="horizontal" />
                    </Fragment>
                  ))}
                </div>
              )}
              {choosing && (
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
                              {...crewWeek.personBandPress}
                            />
                            <WeekDay
                              className="self-stretch *:self-stretch w-auto"
                              content={crewWeek.visitChips.map((visitChip) => (
                                <VisitChip
                                  key={visitChip.id}
                                  className="self-stretch"
                                  state={visitChip.state}
                                  hasWhat
                                  time={visitChip.time}
                                  what={visitChip.what}
                                  where={visitChip.where}
                                  {...visitChip.visitChipPress}
                                />
                              ))}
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
              {!open && !choosing && !sick && !none && (
                <CrewWeek
                  className="self-stretch *:self-stretch w-auto md:hidden md:hidden"
                  content={
                    <>
                      <PersonBand
                        className="self-stretch w-auto"
                        line={line4}
                        name={name4}
                        {...personBandPress4}
                      />
                      <WeekDay
                        className="self-stretch *:self-stretch w-auto"
                        content={visitChips17.map((visitChip) => (
                          <VisitChip
                            key={visitChip.id}
                            className="self-stretch"
                            state={visitChip.state}
                            hasWhat
                            time={visitChip.time}
                            what={visitChip.what}
                            where={visitChip.where}
                            {...visitChip.visitChipPress}
                          />
                        ))}
                      />
                    </>
                  }
                />
              )}
              {open && (
                <CrewWeek
                  className="self-stretch *:self-stretch w-auto md:hidden md:hidden"
                  content={
                    <>
                      <PersonBand
                        className="self-stretch w-auto"
                        line={line4}
                        name={name4}
                        {...personBandPress4}
                      />
                      <WeekDay
                        className="self-stretch *:self-stretch w-auto"
                        content={visitChips15.map((visitChip) => (
                          <VisitChip
                            key={visitChip.id}
                            className="self-stretch"
                            state="default"
                            hasWhat
                            time={visitChip.time}
                            what={visitChip.what}
                            where={visitChip.where}
                            {...visitChip.visitChipPress}
                          />
                        ))}
                      />
                    </>
                  }
                />
              )}
              {choosing && (
                <CrewWeek
                  className="self-stretch *:self-stretch w-auto md:hidden md:hidden"
                  content={
                    <>
                      <PersonBand
                        className="self-stretch w-auto"
                        line={line4}
                        name={name4}
                        {...personBandPress4}
                      />
                      <WeekDay
                        className="self-stretch *:self-stretch w-auto"
                        content={visitChips22.map((visitChip) => (
                          <VisitChip
                            key={visitChip.id}
                            className="self-stretch"
                            state={visitChip.state}
                            hasWhat
                            time={visitChip.time}
                            what={visitChip.what}
                            where={visitChip.where}
                            {...visitChip.visitChipPress}
                          />
                        ))}
                      />
                    </>
                  }
                />
              )}
            </>
            <WeekHead
              className="self-stretch max-md:hidden"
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
            <>
              {((!open && !choosing && !sick && !none) ||
                (open && !choosing && !sick && !none)) && (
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
                              {...crewWeek.personBandPress}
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
                                      note={
                                        visitChip.ends
                                          ? t("trade.schedule.chip.windowEnds", {
                                              ends: formatClock(visitChip.ends, timeZone),
                                            })
                                          : undefined
                                      }
                                      time={visitChip.time}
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
              {choosing && (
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
                              {...crewWeek.personBandPress}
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
                                      note={visitChip.note}
                                      time={visitChip.time}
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
              {sick && (
                <div className="contents max-md:hidden max-md:hidden">
                  {crewWeeks6.map((crewWeek) => (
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
                              {...crewWeek.personBandPress}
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
                                      note={t("trade.schedule.chip.visitToMove")}
                                      time={visitChip.time}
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
            </>
          </div>
        )}
      </div>
      {open && (
        <>
          <AtWidth phone={false}>
            <ItemSheet
              open
              onOpenChange={itemSheetOnOpenChange}
              title={title2}
              description={description}
              footer={
                <>
                  <Button
                    className="h-9 self-stretch w-auto"
                    variant="default"
                    size="default"
                    {...movePress}
                  >
                    {t("trade.schedule.visit.move")}
                  </Button>
                  <Button
                    className="h-9 self-stretch w-auto"
                    variant="outline"
                    size="default"
                    {...openJobPress}
                  >
                    {t("trade.schedule.visit.openJob")}
                  </Button>
                </>
              }
            >
              {
                <div className="flex flex-col gap-3.5 self-stretch">
                  <DetailItem
                    className="self-stretch"
                    label={t("trade.schedule.visit.window")}
                    value={window}
                  />
                  {partyCards.map((partyCard) => (
                    <PartyCard
                      key={partyCard.id}
                      className="self-stretch"
                      frame="card"
                      actions={
                        <Button
                          className="h-8"
                          variant="outline"
                          size="sm"
                          {...partyCard.removeCrewPress}
                        >
                          {t("trade.schedule.visit.removeCrew")}
                        </Button>
                      }
                      hasActions
                      hasDetail={false}
                      hasNote={false}
                      name={partyCard.crewName}
                      partyRole={t("trade.schedule.visit.crewRole", { van: partyCard.van })}
                    />
                  ))}
                  <DetailItem
                    className="self-stretch"
                    label={t("trade.schedule.visit.lengthAndLicence")}
                    value={lengthAndLicence}
                  />
                  <PartyCard
                    className="self-stretch"
                    frame="card"
                    actions={
                      <>
                        <Button className="h-8" variant="outline" size="sm" {...textPress}>
                          {t("trade.common.text")}
                        </Button>
                        <Button className="h-8" variant="outline" size="sm" {...callPress}>
                          {t("trade.common.call")}
                        </Button>
                      </>
                    }
                    detail={phone}
                    hasActions
                    hasDetail
                    hasNote={false}
                    name={name5}
                    partyRole={t("trade.schedule.visit.partyRole", { partyRole })}
                  />
                  <History
                    className="self-stretch *:self-stretch w-auto"
                    content={timelineEntries.map((timelineEntry) => (
                      <TimelineEntry
                        key={timelineEntry.id}
                        className="self-stretch"
                        kind="default"
                        body={timelineEntry.body}
                        hasBody={timelineEntry.hasBody}
                        meta={timelineEntry.meta}
                        what={timelineEntry.what}
                      />
                    ))}
                  />
                </div>
              }
            </ItemSheet>
          </AtWidth>
          <AtWidth phone>
            <ItemSheet
              open
              onOpenChange={itemSheetOnOpenChange}
              title={title2}
              description={description}
              footer={
                <>
                  <Button
                    className="h-11 self-stretch w-auto"
                    variant="default"
                    size="touch"
                    {...movePress}
                  >
                    {t("trade.schedule.visit.move")}
                  </Button>
                  <Button
                    className="h-11 self-stretch w-auto"
                    variant="outline"
                    size="touch"
                    {...openJobPress}
                  >
                    {t("trade.schedule.visit.openJob")}
                  </Button>
                </>
              }
            >
              {
                <div className="flex flex-col gap-3.5 self-stretch">
                  <DetailItem
                    className="self-stretch"
                    label={t("trade.schedule.visit.window")}
                    value={window}
                  />
                  {partyCards.map((partyCard) => (
                    <PartyCard
                      key={partyCard.id}
                      className="self-stretch"
                      frame="card"
                      actions={
                        <Button
                          className="h-11 min-w-11"
                          variant="outline"
                          size="touch"
                          {...partyCard.removeCrewPress}
                        >
                          {t("trade.schedule.visit.removeCrew")}
                        </Button>
                      }
                      hasActions
                      hasDetail={false}
                      hasNote={false}
                      name={partyCard.crewName}
                      partyRole={t("trade.schedule.visit.crewRole", { van: partyCard.van })}
                    />
                  ))}
                  <DetailItem
                    className="self-stretch"
                    label={t("trade.schedule.visit.lengthAndLicence")}
                    value={lengthAndLicence}
                  />
                  <PartyCard
                    className="self-stretch"
                    frame="card"
                    actions={
                      <>
                        <Button className="h-11" variant="outline" size="touch" {...textPress}>
                          {t("trade.common.text")}
                        </Button>
                        <Button className="h-11" variant="outline" size="touch" {...callPress}>
                          {t("trade.common.call")}
                        </Button>
                      </>
                    }
                    detail={phone}
                    hasActions
                    hasDetail
                    hasNote={false}
                    name={name5}
                    partyRole={t("trade.schedule.visit.partyRole", { partyRole })}
                  />
                  <History
                    className="self-stretch *:self-stretch w-auto"
                    content={timelineEntries.map((timelineEntry) => (
                      <TimelineEntry
                        key={timelineEntry.id}
                        className="self-stretch"
                        kind="default"
                        body={timelineEntry.body}
                        hasBody={timelineEntry.hasBody}
                        meta={timelineEntry.meta}
                        what={timelineEntry.what}
                      />
                    ))}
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
