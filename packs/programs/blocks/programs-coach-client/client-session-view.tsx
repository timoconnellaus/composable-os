import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { BodyDesktopGap16 } from "../programs-parts/body-desktop-gap-16.tsx";
import { BodyPhoneGap16 } from "../programs-parts/body-phone-gap-16.tsx";
import { AtWidth } from "../ui-at-width/at-width.tsx";
import { Button } from "../ui-button/button.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { DetailItem } from "../ui-record/record.tsx";
import { SetCell, SetLine } from "../ui-set-line/set-line.tsx";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "../ui-sheet/sheet.tsx";

export interface ClientSessionViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface ClientSessionViewQueueGroup {
  id: string;
  label: string;
  count: number;
  workRows: ClientSessionViewWorkRow[];
}

export interface ClientSessionViewProps {
  log?: boolean;
  markDonePress?: Partial<ComponentProps<typeof Button>>;
  clientName: string;
  summary: string;
  sessionName: string;
  queueGroups: ClientSessionViewQueueGroup[];
  reps: ComponentProps<typeof SetCell>["value"];
  repsSetCell?: Partial<ComponentProps<typeof SetCell>>;
  unit: string;
  load: ComponentProps<typeof SetCell>["value"];
  loadSetCell?: Partial<ComponentProps<typeof SetCell>>;
  rpe: ComponentProps<typeof SetCell>["value"];
  rpeSetCell?: Partial<ComponentProps<typeof SetCell>>;
  value: string;
  value2: string;
  firstName: string;
  value3: string;
  clientName2: string;
  n: number;
  logSetPress?: Partial<ComponentProps<typeof Button>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  setTitle: string;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
  sheetOnOpenChange?: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function ClientSessionView({
  log = false,
  markDonePress,
  clientName,
  summary,
  sessionName,
  queueGroups,
  reps,
  repsSetCell,
  unit,
  load,
  loadSetCell,
  rpe,
  rpeSetCell,
  value,
  value2,
  firstName,
  value3,
  clientName2,
  n,
  logSetPress,
  cancelPress,
  setTitle,
  pageHeaderHref,
  sheetOnOpenChange,
}: ClientSessionViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          title={sessionName}
          description={summary}
          count={false}
          back={
            <PageBack href={pageHeaderHref}>
              <PageBackMark />
              {clientName}
            </PageBack>
          }
          actions={
            <Button className="h-9" variant="outline" size="default" {...markDonePress}>
              {t("gym.training.markDone")}
            </Button>
          }
        />
        <PageHeader
          className="self-stretch md:hidden"
          title={sessionName}
          description={summary}
          count={false}
          back={
            <PageBack href={pageHeaderHref}>
              <PageBackMark />
              {clientName}
            </PageBack>
          }
        />
      </>
      <>
        <BodyDesktopGap16
          className="self-stretch max-md:hidden"
          content={queueGroups.map((queueGroup) => (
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
              count={queueGroup.count}
            />
          ))}
        />
        <BodyPhoneGap16
          className="self-stretch md:hidden"
          content={queueGroups.map((queueGroup) => (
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
              count={queueGroup.count}
            />
          ))}
        />
      </>
      {log && (
        <AtWidth phone={false}>
          <Sheet open onOpenChange={sheetOnOpenChange}>
            <SheetContent side="right" size="default" showCloseButton>
              <SheetHeader>
                <SheetTitle>{setTitle}</SheetTitle>
                <SheetDescription>
                  {t("gym.coach.forClient", { clientName: clientName2 })}
                </SheetDescription>
              </SheetHeader>
              <SheetBody>
                {
                  <>
                    <SetLine
                      className="self-stretch"
                      cells={
                        <>
                          <SetCell
                            className="min-w-0 flex-1"
                            state="editing"
                            hasLabel
                            hasUnit={false}
                            label={t("gym.coach.log.reps")}
                            value={reps}
                            {...repsSetCell}
                          />
                          <SetCell
                            className="min-w-0 flex-1"
                            state="rest"
                            hasLabel
                            hasUnit
                            label={t("gym.coach.log.load")}
                            unit={unit}
                            value={load}
                            {...loadSetCell}
                          />
                          <SetCell
                            className="min-w-0 flex-1"
                            state="rest"
                            hasLabel
                            hasUnit={false}
                            label={t("gym.coach.log.rpe")}
                            value={rpe}
                            {...rpeSetCell}
                          />
                        </>
                      }
                      hasSet={false}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("gym.training.planned")}
                      value={value}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("gym.training.lastTime")}
                      value={value2}
                    />
                    <DetailItem
                      className="self-stretch"
                      label={t("gym.coach.shownTo", { firstName })}
                      value={value3}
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
                      {...logSetPress}
                    >
                      {t("gym.coach.logSet", { n })}
                    </Button>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="outline"
                      size="default"
                      {...cancelPress}
                    >
                      {t("gym.programs.cancel")}
                    </Button>
                  </>
                }
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </AtWidth>
      )}
    </div>
  );
}
