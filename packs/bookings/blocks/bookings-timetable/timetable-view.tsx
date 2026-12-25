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

export interface TimetableViewRowAction {
  id: string;
  label: string;
  rowActionPress?: Partial<ComponentProps<typeof RowAction>>;
}

export interface TimetableViewWorkRow {
  id: string;
  lengthAndCoach: string;
  status: string;
  title: string;
  workRowPress?: Partial<ComponentProps<typeof WorkRow>>;
  divider: boolean;
  hasAction: boolean;
  hasFact2: boolean;
  strongFact2: boolean;
  rowActions: TimetableViewRowAction[];
}

export interface TimetableViewWorkRow2 {
  id: string;
  lengthAndCoach: string;
  status: string;
  title: string;
  workRowPress?: Partial<ComponentProps<typeof WorkRow>>;
  rowActions: TimetableViewRowAction[];
  divider: boolean;
  hasAction: boolean;
  hasFact2: boolean;
  strongFact2: boolean;
}

export interface TimetableViewQueueGroup {
  id: string;
  day: string;
  count: number;
  workRows: TimetableViewWorkRow[];
}

export interface TimetableViewWorkRow3 {
  id: string;
  lengthAndCoach: string;
  status: string;
  title: string;
  workRowPress?: Partial<ComponentProps<typeof WorkRow>>;
  divider: boolean;
  hasFact2: boolean;
  strongFact2: boolean;
}

export interface TimetableViewProps {
  open?: boolean;
  join?: boolean;
  undo?: boolean;
  summary: string;
  queueGroups: TimetableViewQueueGroup[];
  summary2: string;
  closePress?: Partial<ComponentProps<typeof Button>>;
  bookPress?: Partial<ComponentProps<typeof Button>>;
  /** False when booking is not open for them yet: the class is shown with no Book. */
  canBook?: boolean;
  className: string;
  joinWaitlistPress?: Partial<ComponentProps<typeof Button>>;
  dialogOnOpenChange?: ComponentProps<typeof Dialog>["onOpenChange"];
}

export function TimetableView({
  open = false,
  join = false,
  undo = false,
  summary,
  queueGroups,
  summary2,
  closePress,
  bookPress,
  canBook = true,
  className,
  joinWaitlistPress,
  dialogOnOpenChange,
}: TimetableViewProps) {
  return (
    <div className="flex flex-col gap-6 md:px-40 md:pt-8 md:pb-12 items-start overflow-hidden max-md:px-4 max-md:pt-5 max-md:pb-8">
      <PageHeader
        className="self-stretch"
        title={t("gym.website.timetable")}
        description={summary}
        count={false}
      />
      <>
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
                  action={workRow.rowActions.map((rowAction) => (
                    <RowAction
                      key={rowAction.id}
                      touch={false}
                      state="ready"
                      label={rowAction.label}
                      {...rowAction.rowActionPress}
                    />
                  ))}
                  divider={workRow.divider}
                  fact1={workRow.lengthAndCoach}
                  fact2={workRow.status}
                  hasAction={workRow.hasAction}
                  hasAttention={false}
                  hasFact1
                  hasFact2={workRow.hasFact2}
                  hasFact3={false}
                  hasLine={false}
                  hasName={false}
                  strongFact2={workRow.strongFact2}
                  title={workRow.title}
                  {...workRow.workRowPress}
                />
              ))}
              count={queueGroup.count}
            />
          ))}
        </div>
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
                  action={workRow.rowActions.map((rowAction) => (
                    <RowAction
                      key={rowAction.id}
                      className="self-stretch"
                      touch
                      state="ready"
                      label={rowAction.label}
                      {...rowAction.rowActionPress}
                    />
                  ))}
                  divider={workRow.divider}
                  fact1={workRow.lengthAndCoach}
                  fact2={workRow.status}
                  hasAction={workRow.hasAction}
                  hasAttention={false}
                  hasFact1
                  hasFact2={workRow.hasFact2}
                  hasFact3={false}
                  hasLine={false}
                  hasName={false}
                  strongFact2={workRow.strongFact2}
                  title={workRow.title}
                  {...workRow.workRowPress}
                />
              ))}
              count={queueGroup.count}
            />
          ))}
        </div>
      </>
      {/* When undo: On the action that raises it: toast.success(t("gym.bookings.bookedNamed", { className, when }), { description: t("gym.bookings.cancelFreeUntil", { time }), action: undoAction }) */}
      {((open && !join && !undo) || (!open && join && !undo)) && (
        <>
          {open && (
            <AtWidth phone={false}>
              <Dialog open onOpenChange={dialogOnOpenChange}>
                <DialogContent showCloseButton>
                  <DialogHeader>
                    <DialogTitle>{className}</DialogTitle>
                    <DialogDescription>{summary2}</DialogDescription>
                  </DialogHeader>

                  <DialogFooter>
                    {
                      <>
                        <Button className="h-9" variant="outline" size="default" {...closePress}>
                          {t("gym.timetable.close")}
                        </Button>
                        {canBook && (
                          <Button className="h-9" variant="default" size="default" {...bookPress}>
                            {t("gym.app.class.book")}
                          </Button>
                        )}
                      </>
                    }
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </AtWidth>
          )}
          {!open && (
            <AtWidth phone={false}>
              <Dialog open onOpenChange={dialogOnOpenChange}>
                <DialogContent showCloseButton>
                  <DialogHeader>
                    <DialogTitle>{t("gym.bookings.classIsFull", { className })}</DialogTitle>
                    <DialogDescription>{summary2}</DialogDescription>
                  </DialogHeader>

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
                          {...joinWaitlistPress}
                        >
                          {t("gym.app.class.joinWaitlist")}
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
