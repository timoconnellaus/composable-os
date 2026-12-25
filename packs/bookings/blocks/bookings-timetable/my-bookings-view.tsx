import { formatDayTime } from "@composable-os/client";
import { t } from "@composable-os/pack-bookings/messages";
import type { ComponentProps } from "react";
import { AtWidth } from "../ui-at-width/at-width.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { QueueGroup, RowAction, WorkRow } from "../ui-queue/queue.tsx";

export interface MyBookingsViewWorkRow {
  id: string;
  label: string;
  rowActionPress?: Partial<ComponentProps<typeof RowAction>>;
  lengthAndCoach: string;
  status: string;
  title: string;
}

export interface MyBookingsViewWorkRow2 {
  id: string;
  label: string;
  rowActionPress?: Partial<ComponentProps<typeof RowAction>>;
  lengthAndCoach: string;
  status: string;
  title: string;
  divider: boolean;
  /** A second press beside it: "Change booking". */
  more?: { label: string; rowActionPress?: Partial<ComponentProps<typeof RowAction>> };
}

export interface MyBookingsViewQueueGroup {
  id: string;
  day: string;
  count: number;
  workRows: MyBookingsViewWorkRow2[];
}

export interface MyBookingsViewRowAction {
  id: string;
  label: string;
  rowActionPress?: Partial<ComponentProps<typeof RowAction>>;
}

export interface MyBookingsViewWorkRow3 {
  id: string;
  reason?: string;
  lengthAndCoach: string;
  status: string;
  title: string;
  divider: boolean;
  hasAction: boolean;
  hasAttention: boolean;
  hasFact2: boolean;
  strongFact2: boolean;
  rowActions: MyBookingsViewRowAction[];
}

export interface MyBookingsViewWorkRow4 {
  id: string;
  lengthAndCoach: string;
  status: string;
  title: string;
  reason?: string;
  rowActions: MyBookingsViewRowAction[];
  divider: boolean;
  hasAction: boolean;
  hasAttention: boolean;
  hasFact2: boolean;
  strongFact2: boolean;
}

export interface MyBookingsViewQueueGroup2 {
  id: string;
  day: string;
  count: number;
  workRows: MyBookingsViewWorkRow4[];
}

export interface MyBookingsViewProps {
  leave?: boolean;
  late?: boolean;
  cancelledByGym?: boolean;
  inTime?: boolean;
  summary: string;
  queueGroups: MyBookingsViewQueueGroup[];
  summary2: string;
  stayOnWaitlistPress?: Partial<ComponentProps<typeof Button>>;
  leaveWaitlistPress?: Partial<ComponentProps<typeof Button>>;
  className: string;
  keepBookingPress?: Partial<ComponentProps<typeof Button>>;
  cancelLatePress?: Partial<ComponentProps<typeof Button>>;
  when: string;
  queueGroups2: MyBookingsViewQueueGroup2[];
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  when2: string;
  timeZone: string | null;
  dialogOnOpenChange?: ComponentProps<typeof Dialog>["onOpenChange"];
}

export function MyBookingsView({
  leave = false,
  late = false,
  cancelledByGym = false,
  inTime = false,
  summary,
  queueGroups,
  summary2,
  stayOnWaitlistPress,
  leaveWaitlistPress,
  className,
  keepBookingPress,
  cancelLatePress,
  when,
  queueGroups2,
  cancelPress,
  when2,
  timeZone,
  dialogOnOpenChange,
}: MyBookingsViewProps) {
  return (
    <div className="flex flex-col gap-6 md:px-40 md:pt-8 md:pb-12 items-start overflow-hidden max-md:px-4 max-md:pt-5 max-md:pb-8">
      <PageHeader
        className="self-stretch"
        title={t("gym.website.myBookings")}
        description={summary}
        count={false}
      />
      <>
        {!cancelledByGym && (
          <div className="contents max-md:hidden">
            {queueGroups.map((queueGroup) => (
              <QueueGroup
                key={queueGroup.id}
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={queueGroup.day}
                rows={queueGroup.workRows.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    state="default"
                    action={
                      <>
                        {workRow.more ? (
                          <RowAction
                            touch={false}
                            state="ready"
                            label={workRow.more.label}
                            {...workRow.more.rowActionPress}
                          />
                        ) : null}
                        <RowAction
                          touch={false}
                          state="ready"
                          label={workRow.label}
                          {...workRow.rowActionPress}
                        />
                      </>
                    }
                    divider={workRow.divider}
                    fact1={workRow.lengthAndCoach}
                    fact2={workRow.status}
                    hasAction
                    hasAttention={false}
                    hasFact1
                    hasFact2={false}
                    hasFact3={false}
                    hasLine={false}
                    hasName={false}
                    strongFact2
                    title={workRow.title}
                  />
                ))}
                count={queueGroup.count}
              />
            ))}
          </div>
        )}
        <div className="contents md:hidden">
          {queueGroups.map((queueGroup) => (
            <QueueGroup
              key={queueGroup.id}
              className="self-stretch"
              tone="plain"
              hasNote={false}
              label={queueGroup.day}
              rows={queueGroup.workRows.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  action={
                    <>
                      {workRow.more ? (
                        <RowAction
                          className="self-stretch"
                          touch
                          state="ready"
                          label={workRow.more.label}
                          {...workRow.more.rowActionPress}
                        />
                      ) : null}
                      <RowAction
                        className="self-stretch"
                        touch
                        state="ready"
                        label={workRow.label}
                        {...workRow.rowActionPress}
                      />
                    </>
                  }
                  divider={workRow.divider}
                  fact1={workRow.lengthAndCoach}
                  fact2={workRow.status}
                  hasAction
                  hasAttention={false}
                  hasFact1
                  hasFact2={false}
                  hasFact3={false}
                  hasLine={false}
                  hasName={false}
                  strongFact2
                  title={workRow.title}
                />
              ))}
              count={queueGroup.count}
            />
          ))}
        </div>
        {cancelledByGym && (
          <div className="contents max-md:hidden">
            {queueGroups2.map((queueGroup) => (
              <QueueGroup
                key={queueGroup.id}
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={queueGroup.day}
                rows={queueGroup.workRows.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    state="default"
                    action={workRow.rowActions.map((rowAction) => (
                      <RowAction
                        key={rowAction.id}
                        touch={false}
                        state="ready"
                        label={rowAction.label}
                        {...rowAction.rowActionPress}
                      />
                    ))}
                    attention={
                      workRow.reason
                        ? t("gym.app.class.cancelledByGym", { reason: workRow.reason })
                        : undefined
                    }
                    divider={workRow.divider}
                    fact1={workRow.lengthAndCoach}
                    fact2={workRow.status}
                    hasAction={workRow.hasAction}
                    hasAttention={workRow.hasAttention}
                    hasFact1
                    hasFact2={workRow.hasFact2}
                    hasFact3={false}
                    hasLine={false}
                    hasName={false}
                    strongFact2={workRow.strongFact2}
                    title={workRow.title}
                  />
                ))}
                count={queueGroup.count}
              />
            ))}
          </div>
        )}
      </>
      {(leave || late || inTime) && (
        <>
          {leave && (
            <AtWidth phone={false}>
              <Dialog open onOpenChange={dialogOnOpenChange}>
                <DialogContent showCloseButton>
                  <DialogHeader>
                    <DialogTitle>{t("gym.bookings.leaveWaitlist", { className })}</DialogTitle>
                    <DialogDescription>{summary2}</DialogDescription>
                  </DialogHeader>

                  <DialogFooter>
                    {
                      <>
                        <Button
                          className="h-9"
                          variant="outline"
                          size="default"
                          {...stayOnWaitlistPress}
                        >
                          {t("gym.bookings.stayOnWaitlist")}
                        </Button>
                        <Button
                          className="h-9"
                          variant="destructive"
                          size="default"
                          {...leaveWaitlistPress}
                        >
                          {t("gym.app.class.leaveWaitlist")}
                        </Button>
                      </>
                    }
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </AtWidth>
          )}
          {late && (
            <AtWidth phone={false}>
              <Dialog open onOpenChange={dialogOnOpenChange}>
                <DialogContent showCloseButton>
                  <DialogHeader>
                    <DialogTitle>{t("gym.bookings.cancelNamed", { className, when })}</DialogTitle>
                    <DialogDescription>{summary2}</DialogDescription>
                  </DialogHeader>

                  <DialogFooter>
                    {
                      <>
                        <Button
                          className="h-9"
                          variant="outline"
                          size="default"
                          {...keepBookingPress}
                        >
                          {t("gym.bookings.keepBooking")}
                        </Button>
                        <Button
                          className="h-9"
                          variant="destructive"
                          size="default"
                          {...cancelLatePress}
                        >
                          {t("gym.app.booking.cancelLate")}
                        </Button>
                      </>
                    }
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </AtWidth>
          )}
          <AtWidth phone>
            <Dialog open onOpenChange={dialogOnOpenChange}>
              <DialogContent showCloseButton>
                <DialogHeader>
                  <DialogTitle>{t("gym.bookings.cancelNamed", { className, when })}</DialogTitle>
                  <DialogDescription>{summary2}</DialogDescription>
                </DialogHeader>

                <DialogFooter>
                  {
                    <>
                      <Button className="h-11" variant="outline" size="touch" {...keepBookingPress}>
                        {t("gym.bookings.keepBooking")}
                      </Button>
                      <Button
                        className="h-11"
                        variant="destructive"
                        size="touch"
                        {...cancelLatePress}
                      >
                        {t("gym.app.booking.cancelLate")}
                      </Button>
                    </>
                  }
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </AtWidth>
          {inTime && (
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
                    <DialogDescription>{summary2}</DialogDescription>
                  </DialogHeader>

                  <DialogFooter>
                    {
                      <>
                        <Button
                          className="h-9"
                          variant="outline"
                          size="default"
                          {...keepBookingPress}
                        >
                          {t("gym.bookings.keepBooking")}
                        </Button>
                        <Button
                          className="h-9"
                          variant="destructive"
                          size="default"
                          {...cancelPress}
                        >
                          {t("gym.app.booking.cancel")}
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
