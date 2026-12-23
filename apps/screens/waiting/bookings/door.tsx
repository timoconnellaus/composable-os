import { formatClock, formatDayTime } from "@composable-os/client";
import { t } from "@composable-os/pack-bookings/messages";
import { AtWidth } from "@composable-os/ui/components/at-width";
import { Button } from "@composable-os/ui/components/button";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import { Input } from "@composable-os/ui/components/input";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { DetailItem } from "@composable-os/ui/components/record";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";

export interface DoorViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface DoorViewWorkRow2 {
  id: string;
  fact1: string;
  line: string;
  title: string;
  state: NonNullable<ComponentProps<typeof WorkRow>["state"]>;
}

export interface DoorViewProps {
  someone?: boolean;
  nobody?: boolean;
  checkIn?: boolean;
  checkSomeoneInPress?: Partial<ComponentProps<typeof Button>>;
  timeZone: string | null;
  workRows: DoorViewWorkRow[];
  count: number;
  workRows2: DoorViewWorkRow[];
  count2: number;
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  value: string;
  membershipName: string;
  value2: string;
  summary: string;
  className: string;
  bookIntoAndCheckInPress?: Partial<ComponentProps<typeof Button>>;
  checkInForOpenGymPress?: Partial<ComponentProps<typeof Button>>;
  personName: string;
  search: string;
  searchInput?: Partial<ComponentProps<typeof Input>>;
  workRows3: DoorViewWorkRow2[];
  description: string;
  name: string;
  checkInNamedPress?: Partial<ComponentProps<typeof Button>>;
  sheetOnOpenChange?: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function DoorView({
  someone = false,
  nobody = false,
  checkIn = false,
  checkSomeoneInPress,
  timeZone,
  workRows,
  count,
  workRows2,
  count2,
  buttonPress,
  value,
  membershipName,
  value2,
  summary,
  className,
  bookIntoAndCheckInPress,
  checkInForOpenGymPress,
  personName,
  search,
  searchInput,
  workRows3,
  description,
  name,
  checkInNamedPress,
  sheetOnOpenChange,
}: DoorViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          title={t("gym.door.title")}
          count={false}
          actions={
            <Button className="h-9" variant="default" size="default" {...checkSomeoneInPress}>
              {t("gym.door.checkSomeoneIn")}
            </Button>
          }
        />
        <PageHeader
          className="self-stretch md:hidden"
          title={t("gym.door.title")}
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
      <div className="flex flex-col items-start self-stretch overflow-hidden">
        <div className="flex flex-col gap-4 md:px-6 md:pt-4 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-3 max-md:pb-6">
          {nobody && (
            <EmptyState
              className="self-stretch max-md:hidden"
              title={t("gym.door.nobodyHasComeInToday")}
            />
          )}
          {!nobody && (
            <QueueGroup
              className="self-stretch"
              tone="attention"
              hasNote={false}
              label={t("gym.door.seeTheDesk")}
              rows={workRows.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  divider={workRow.divider}
                  fact1={workRow.fact1}
                  fact2={formatClock(workRow.fact2, timeZone)}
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
          {!nobody && (
            <QueueGroup
              className="self-stretch"
              tone="plain"
              hasNote={false}
              label={t("gym.door.in")}
              rows={workRows2.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  divider={workRow.divider}
                  fact1={workRow.fact1}
                  fact2={formatClock(workRow.fact2, timeZone)}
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
        </div>
      </div>
      {((someone && !nobody && !checkIn) || (!someone && !nobody && checkIn)) && (
        <>
          {someone && (
            <AtWidth phone={false}>
              <Sheet open onOpenChange={sheetOnOpenChange}>
                <SheetContent side="right" size="default" showCloseButton>
                  <SheetHeader>
                    <SheetTitle>{personName}</SheetTitle>
                    <SheetDescription>{summary}</SheetDescription>
                  </SheetHeader>
                  <SheetBody>
                    {
                      <>
                        <DetailItem
                          className="self-stretch"
                          label={t("gym.door.why")}
                          value={value}
                        />
                        <DetailItem
                          className="self-stretch"
                          label={t("gym.door.membership")}
                          value={membershipName}
                        />
                        <DetailItem
                          className="self-stretch"
                          label={t("gym.door.startingNext")}
                          value={value2}
                        />
                      </>
                    }
                  </SheetBody>
                  <SheetFooter>
                    {
                      <>
                        <Button
                          className="h-9 self-stretch w-auto"
                          variant="default"
                          size="default"
                          {...bookIntoAndCheckInPress}
                        >
                          {t("gym.door.bookIntoAndCheckIn", { className })}
                        </Button>
                        <Button
                          className="h-9 self-stretch w-auto"
                          variant="outline"
                          size="default"
                          {...checkInForOpenGymPress}
                        >
                          {t("gym.door.checkInForOpenGym")}
                        </Button>
                      </>
                    }
                  </SheetFooter>
                </SheetContent>
              </Sheet>
            </AtWidth>
          )}
          {!someone && (
            <AtWidth phone={false}>
              <Sheet open onOpenChange={sheetOnOpenChange}>
                <SheetContent side="right" size="default" showCloseButton>
                  <SheetHeader>
                    <SheetTitle>{t("gym.door.checkSomeoneIn")}</SheetTitle>
                    <SheetDescription>
                      {formatDayTime(description, {
                        weekday: "short",
                        year: false,
                        zone: timeZone,
                      })}
                    </SheetDescription>
                  </SheetHeader>
                  <SheetBody>
                    {
                      <>
                        <Input
                          className="h-9 self-stretch"
                          defaultValue={search}
                          {...searchInput}
                        />
                        {workRows3.map((workRow) => (
                          <WorkRow
                            key={workRow.id}
                            className="self-stretch"
                            breakpoint="phone"
                            state={workRow.state}
                            divider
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
                      </>
                    }
                  </SheetBody>
                  <SheetFooter>
                    {
                      <Button
                        className="h-9 self-stretch w-auto"
                        variant="default"
                        size="default"
                        {...checkInNamedPress}
                      >
                        {t("gym.door.checkInNamed", { name })}
                      </Button>
                    }
                  </SheetFooter>
                </SheetContent>
              </Sheet>
            </AtWidth>
          )}
        </>
      )}
    </div>
  );
}
