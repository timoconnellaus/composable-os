import { formatClock, formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@composable-os/ui/components/alert";
import { AtWidth } from "@composable-os/ui/components/at-width";
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { RunHead } from "@composable-os/ui/components/schedule";
import { TileRow, TodayTile } from "@composable-os/ui/components/today";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { ToldCard } from "@composable-os/ui/components/told-card";
import { cn } from "@composable-os/ui/lib/utils";
import { CircleAlertIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { RunHeads } from "../../../../packs/jobs/blocks/jobs-parts/run-heads";

export interface PlanDayViewRunHead {
  id: string;
  crew: string;
  licence: string;
  start: string;
  sum: string;
  van: string;
}

export interface PlanDayViewToggleGroupItem {
  id: string;
  person: string;
  toggleGroupItemPress?: Partial<ComponentProps<typeof ToggleGroupItem>>;
  pressed: boolean;
}

export interface PlanDayViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface PlanDayViewToldCard {
  id: string;
  how: string;
  who: string;
  words: string;
}

export interface PlanDayViewProps {
  before?: boolean;
  moved?: boolean;
  refused?: boolean;
  send?: boolean;
  sent?: boolean;
  unfitted?: boolean;
  none?: boolean;
  sendPress?: Partial<ComponentProps<typeof Button>>;
  day: string;
  detail: string;
  value: string;
  attentionLabel: string;
  value2: string;
  attentionLabel2: string;
  detail2: string;
  value3: ComponentProps<typeof TodayTile>["value"];
  attentionLabel3: string;
  detail3: string;
  value4: string;
  timeZone: string | null;
  attentionLabel4: string;
  crew: string;
  licence: string;
  start: string;
  sum: string;
  van: string;
  crew2: string;
  licence2: string;
  start2: string;
  sum2: string;
  van2: string;
  crew3: string;
  licence3: string;
  start3: string;
  sum3: string;
  van3: string;
  crew4: string;
  licence4: string;
  start4: string;
  sum4: string;
  van4: string;
  runHeads: PlanDayViewRunHead[];
  day2: ReactNode;
  toggleGroupItems: PlanDayViewToggleGroupItem[];
  run: ReactNode;
  planPress?: Partial<ComponentProps<typeof Button>>;
  day3: string;
  workRows: PlanDayViewWorkRow[];
  count: number;
  day4: ReactNode;
  day5: ReactNode;
  day6: ReactNode;
  toldCards: PlanDayViewToldCard[];
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  sendRunsPress?: Partial<ComponentProps<typeof Button>>;
  description: string;
  day7: ReactNode;
  openThisVisitPress?: Partial<ComponentProps<typeof Button>>;
  day8: ReactNode;
  actionPress?: Partial<ComponentProps<typeof Button>>;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
  dialogOnOpenChange?: ComponentProps<typeof Dialog>["onOpenChange"];
}

export function PlanDayView({
  before = false,
  moved = false,
  refused = false,
  send = false,
  sent = false,
  unfitted = false,
  none = false,
  sendPress,
  day,
  detail,
  value,
  attentionLabel,
  value2,
  attentionLabel2,
  detail2,
  value3,
  attentionLabel3,
  detail3,
  value4,
  timeZone,
  attentionLabel4,
  crew,
  licence,
  start,
  sum,
  van,
  crew2,
  licence2,
  start2,
  sum2,
  van2,
  crew3,
  licence3,
  start3,
  sum3,
  van3,
  crew4,
  licence4,
  start4,
  sum4,
  van4,
  runHeads,
  day2,
  toggleGroupItems,
  run,
  planPress,
  day3,
  workRows,
  count,
  day4,
  day5,
  day6,
  toldCards,
  cancelPress,
  sendRunsPress,
  description,
  day7,
  openThisVisitPress,
  day8,
  actionPress,
  pageHeaderHref,
  itemSheetOnOpenChange,
  dialogOnOpenChange,
}: PlanDayViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        {((!before && !moved && !refused && !send && !sent && !unfitted && !none) ||
          (!before && moved && !refused && !send && !sent && !unfitted && !none) ||
          (!before && !moved && refused && !send && !sent && !unfitted && !none) ||
          (!before && !moved && !refused && send && !sent && !unfitted && !none) ||
          (!before && !moved && !refused && !send && !sent && unfitted && !none)) && (
          <PageHeader
            className="self-stretch max-md:hidden"
            title={t("trade.planDay.title", {
              day: formatDay(day, { weekday: "long", month: "long", year: false }),
            })}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {t("trade.shell.tab.dayByPerson")}
              </PageBack>
            }
            actions={
              <Button className="h-9" variant="default" size="default" {...sendPress}>
                {t("trade.planDay.send")}
              </Button>
            }
          />
        )}
        <PageHeader
          className="self-stretch md:hidden"
          title={t("trade.planDay.title", {
            day: formatDay(day, { weekday: "short", year: false }),
          })}
          count={false}
          back={
            <PageBack href={pageHeaderHref}>
              <PageBackMark />
              {t("trade.shell.tab.dayByPerson")}
            </PageBack>
          }
        />
        {before && (
          <PageHeader
            className="self-stretch max-md:hidden"
            title={t("trade.planDay.title", {
              day: formatDay(day, { weekday: "long", month: "long", year: false }),
            })}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {t("trade.shell.tab.dayByPerson")}
              </PageBack>
            }
            actions={
              <Button className="h-9" variant="default" size="default" {...planPress}>
                {t("trade.planDay.plan")}
              </Button>
            }
          />
        )}
        {((!before && !moved && !refused && !send && sent && !unfitted && !none) ||
          (!before && !moved && !refused && !send && !sent && !unfitted && none)) && (
          <PageHeader
            className="self-stretch max-md:hidden"
            title={t("trade.planDay.title", {
              day: formatDay(day, { weekday: "long", month: "long", year: false }),
            })}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {t("trade.shell.tab.dayByPerson")}
              </PageBack>
            }
          />
        )}
      </>
      <div
        className={cn(
          "flex flex-col md:px-6 self-stretch max-md:px-4 max-md:pt-3 max-md:pb-6",
          !before && "gap-4",
          !none && "md:pt-5 md:pb-8 items-start",
          before && "md:gap-5",
          none && "md:py-12 md:items-center",
        )}
      >
        {none && (
          <EmptyState
            className="w-128 max-md:hidden"
            title={t("trade.planDay.empty.title", {
              day: formatDay(day3, { weekday: "short", year: false }),
            })}
            description={t("trade.planDay.empty.visitsToArrange", { count })}
            action={
              <Button className="h-9" variant="default" size="default" {...actionPress}>
                {t("trade.planDay.empty.action")}
              </Button>
            }
          />
        )}
        {unfitted && (
          <div className="flex flex-col gap-2.5 items-start self-stretch max-md:hidden">
            <Alert className="self-stretch" variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>{t("trade.planDay.alert.title", { count })}</AlertTitle>
              <AlertDescription>{description}</AlertDescription>
              <AlertAction>
                {
                  <Button className="h-9" variant="outline" size="default" {...openThisVisitPress}>
                    {t("trade.schedule.openThisVisit")}
                  </Button>
                }
              </AlertAction>
            </Alert>
          </div>
        )}
        {before && (
          <div className="flex flex-col gap-2.5 items-start self-stretch max-md:hidden">
            <span className="self-stretch text-sm font-semibold text-foreground">
              {t("trade.planDay.people")}
            </span>
            <div className="flex gap-3 items-start self-stretch">
              <div className="flex flex-col gap-4 p-3 items-start w-58.75 shrink-0 bg-card border border-border rounded-md">
                <RunHead
                  className="self-stretch"
                  crew={crew}
                  hasSum
                  licence={licence}
                  start={start}
                  sum={sum}
                  van={van}
                />
              </div>
              <div className="flex flex-col gap-4 p-3 items-start w-58.75 shrink-0 bg-card border border-border rounded-md">
                <RunHead
                  className="self-stretch"
                  crew={crew2}
                  hasSum
                  licence={licence2}
                  start={start2}
                  sum={sum2}
                  van={van2}
                />
              </div>
              <div className="flex flex-col gap-4 p-3 items-start w-58.75 shrink-0 bg-card border border-border rounded-md">
                <RunHead
                  className="self-stretch"
                  crew={crew3}
                  hasSum
                  licence={licence3}
                  start={start3}
                  sum={sum3}
                  van={van3}
                />
              </div>
              <div className="flex flex-col gap-4 p-3 items-start w-58.75 shrink-0 bg-card border border-border rounded-md">
                <RunHead
                  className="self-stretch"
                  crew={crew4}
                  hasSum
                  licence={licence4}
                  start={start4}
                  sum={sum4}
                  van={van4}
                />
              </div>
            </div>
          </div>
        )}
        {before && (
          <div className="flex flex-col gap-2.5 items-start self-stretch max-md:hidden">
            <QueueGroup
              className="self-stretch"
              tone="plain"
              hasNote={false}
              label={t("trade.planDay.booked", {
                day: formatDay(day3, { weekday: "short", year: false }),
              })}
              rows={workRows.map((workRow) => (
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
                />
              ))}
              count={count}
            />
          </div>
        )}
        {((!before && !moved && !refused && !send && !sent && !unfitted && !none) ||
          (!before && moved && !refused && !send && !sent && !unfitted && !none) ||
          (!before && !moved && refused && !send && !sent && !unfitted && !none) ||
          (!before && !moved && !refused && send && !sent && !unfitted && !none) ||
          (!before && !moved && !refused && !send && sent && !unfitted && !none) ||
          (!before && !moved && !refused && !send && !sent && unfitted && !none)) && (
          <>
            {!moved && (
              <TileRow
                className="self-stretch max-md:hidden"
                tiles={
                  <>
                    <TodayTile
                      className="min-w-0 flex-1 h-28.5 min-w-35"
                      label={t("trade.planDay.tile.drivingTime")}
                      value={value}
                      detail={detail}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel={false}
                      attentionLabel={attentionLabel}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 h-28.5 min-w-35"
                      label={t("trade.planDay.tile.visitsInsideTheirWindow")}
                      value={value2}
                      hasDetail={false}
                      hasCompare={false}
                      attention={false}
                      twoLineLabel={false}
                      attentionLabel={attentionLabel2}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.planDay.tile.visitsThatChangedVan")}
                      value={value3}
                      detail={detail2}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel={false}
                      attentionLabel={attentionLabel3}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 h-28.5 min-w-35"
                      label={t("trade.planDay.tile.lastVanBack")}
                      value={formatClock(value4, timeZone)}
                      detail={detail3}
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
            <TileRow
              className="self-stretch md:hidden"
              tiles={
                <>
                  <TodayTile
                    className="min-w-0 flex-1 min-w-35"
                    label={t("trade.planDay.tile.drivingTime")}
                    value={value}
                    detail={detail}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel
                    attentionLabel={attentionLabel}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 h-33.5 min-w-35"
                    label={t("trade.planDay.tile.visitsInsideTheirWindow")}
                    value={value2}
                    hasDetail={false}
                    hasCompare={false}
                    attention={false}
                    twoLineLabel
                    attentionLabel={attentionLabel2}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 min-w-35"
                    label={t("trade.planDay.tile.visitsThatChangedVan")}
                    value={value3}
                    detail={detail2}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel
                    attentionLabel={attentionLabel3}
                  />
                  <TodayTile
                    className="min-w-0 flex-1 h-33.5 min-w-35"
                    label={t("trade.planDay.tile.lastVanBack")}
                    value={formatClock(value4, timeZone)}
                    detail={detail3}
                    hasDetail
                    hasCompare={false}
                    attention={false}
                    twoLineLabel
                    attentionLabel={attentionLabel4}
                  />
                </>
              }
            />
            {moved && (
              <TileRow
                className="self-stretch max-md:hidden"
                tiles={
                  <>
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.planDay.tile.drivingTime")}
                      value={value}
                      detail={detail}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel={false}
                      attentionLabel={attentionLabel}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 h-24.5 min-w-35"
                      label={t("trade.planDay.tile.visitsInsideTheirWindow")}
                      value={value2}
                      hasDetail={false}
                      hasCompare={false}
                      attention={false}
                      twoLineLabel={false}
                      attentionLabel={attentionLabel2}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.planDay.tile.visitsThatChangedVan")}
                      value={value3}
                      detail={detail2}
                      hasDetail
                      hasCompare={false}
                      attention={false}
                      twoLineLabel={false}
                      attentionLabel={attentionLabel3}
                    />
                    <TodayTile
                      className="min-w-0 flex-1 min-w-35"
                      label={t("trade.planDay.tile.lastVanBack")}
                      value={formatClock(value4, timeZone)}
                      detail={detail3}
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
          </>
        )}
        <ToggleGroup
          className="self-stretch *:self-stretch w-auto md:hidden"
          value={toggleGroupItems.find((item) => item.pressed)?.person ?? ""}
          type="single"
          variant="outline"
          size="default"
          spacing={1}
        >
          {toggleGroupItems.map((toggleGroupItem) => (
            <ToggleGroupItem
              key={toggleGroupItem.id}
              className="h-11 min-w-11"
              value={toggleGroupItem.person}
              {...toggleGroupItem.toggleGroupItemPress}
            >
              {toggleGroupItem.person}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="flex flex-col items-start self-stretch md:hidden" data-callers>
          {run}
        </div>
        <Button
          className="h-11 self-stretch min-w-11 w-auto md:hidden"
          variant="default"
          size="touch"
          {...sendPress}
        >
          {t("trade.planDay.send")}
        </Button>
        {((!before && !moved && !refused && !send && !sent && !unfitted && !none) ||
          (!before && moved && !refused && !send && !sent && !unfitted && !none) ||
          (!before && !moved && refused && !send && !sent && !unfitted && !none) ||
          (!before && !moved && !refused && send && !sent && !unfitted && !none) ||
          (!before && !moved && !refused && !send && sent && !unfitted && !none) ||
          (!before && !moved && !refused && !send && !sent && unfitted && !none)) && (
          <div className="flex flex-col gap-3 items-start self-stretch max-md:hidden">
            <>
              {((!before && !moved && !refused && !send && !sent && !unfitted && !none) ||
                (!before && !moved && refused && !send && !sent && !unfitted && !none) ||
                (!before && !moved && !refused && send && !sent && !unfitted && !none) ||
                (!before && !moved && !refused && !send && !sent && unfitted && !none)) && (
                <RunHeads
                  className="self-stretch *:self-stretch w-auto max-md:hidden"
                  content={runHeads.map((runHead) => (
                    <RunHead
                      key={runHead.id}
                      className="w-56.25 shrink-0"
                      crew={runHead.crew}
                      hasSum
                      licence={runHead.licence}
                      start={runHead.start}
                      sum={runHead.sum}
                      van={runHead.van}
                    />
                  ))}
                />
              )}
              {((!before && moved && !refused && !send && !sent && !unfitted && !none) ||
                (!before && !moved && !refused && !send && sent && !unfitted && !none)) && (
                <div className="flex gap-2 pl-13 items-start self-stretch max-md:hidden">
                  {runHeads.map((runHead) => (
                    <RunHead
                      key={runHead.id}
                      className="w-56.25 shrink-0"
                      crew={runHead.crew}
                      hasSum
                      licence={runHead.licence}
                      start={runHead.start}
                      sum={runHead.sum}
                      van={runHead.van}
                    />
                  ))}
                </div>
              )}
            </>
            <>
              {!before && !moved && !refused && !send && !sent && !unfitted && !none && (
                <div className="h-172 shrink-0 self-stretch max-md:hidden" data-callers>
                  {day2}
                </div>
              )}
              {moved && (
                <div className="h-172 shrink-0 self-stretch max-md:hidden" data-callers>
                  {day4}
                </div>
              )}
              {refused && (
                <div className="h-172 shrink-0 self-stretch max-md:hidden" data-callers>
                  {day5}
                </div>
              )}
              {send && (
                <div className="h-172 shrink-0 self-stretch max-md:hidden" data-callers>
                  {day6}
                </div>
              )}
              {sent && (
                <div className="h-172 shrink-0 self-stretch max-md:hidden" data-callers>
                  {day7}
                </div>
              )}
              {unfitted && (
                <div className="h-172 shrink-0 self-stretch max-md:hidden" data-callers>
                  {day8}
                </div>
              )}
            </>
          </div>
        )}
      </div>
      {send && (
        <AtWidth phone>
          <ItemSheet
            open
            onOpenChange={itemSheetOnOpenChange}
            title={t("trade.planDay.sheet.title")}
            description={description}
            footer={
              <>
                <Button
                  className="h-11 self-stretch w-auto"
                  variant="default"
                  size="touch"
                  {...sendRunsPress}
                >
                  {t("trade.planDay.sendRuns", { count })}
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
              <div className="flex flex-col gap-2 px-4 items-start h-122.5 self-stretch">
                {toldCards.map((toldCard) => (
                  <ToldCard
                    key={toldCard.id}
                    className="self-stretch"
                    told
                    how={toldCard.how}
                    who={toldCard.who}
                    words={toldCard.words}
                  />
                ))}
              </div>
            }
          </ItemSheet>
        </AtWidth>
      )}
      {send && (
        <AtWidth phone={false}>
          <Dialog open onOpenChange={dialogOnOpenChange}>
            <DialogContent size="default" showCloseButton>
              <DialogHeader>
                <DialogTitle>{t("trade.planDay.dialog.title")}</DialogTitle>
                <DialogDescription>{t("trade.planDay.dialog.description")}</DialogDescription>
              </DialogHeader>
              {
                <div className="flex flex-col gap-2 self-stretch">
                  {toldCards.map((toldCard) => (
                    <ToldCard
                      key={toldCard.id}
                      className="self-stretch"
                      told
                      how={toldCard.how}
                      who={toldCard.who}
                      words={toldCard.words}
                    />
                  ))}
                </div>
              }
              <DialogFooter>
                {
                  <>
                    <Button className="h-9" variant="outline" size="default" {...cancelPress}>
                      {t("trade.common.cancel")}
                    </Button>
                    <Button className="h-9" variant="default" size="default" {...sendRunsPress}>
                      {t("trade.planDay.sendRuns", { count })}
                    </Button>
                  </>
                }
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </AtWidth>
      )}
      {((!before && moved && !refused && !send && !sent && !unfitted && !none) ||
        (!before && !moved && refused && !send && !sent && !unfitted && !none) ||
        (!before && !moved && !refused && !send && sent && !unfitted && !none)) && (
        <>
          {moved && (
            <div className="contents max-md:hidden max-md:hidden">
              {/* On the action that raises it: toast.message(t("trade.planDay.toast.moved", { address, van: van5 }), { description: t("trade.schedule.toast.drivingUp", { minutes }), action: undoAction }) */}
            </div>
          )}
          {refused && (
            <div className="contents max-md:hidden max-md:hidden">
              {/* On the action that raises it: toast.error(t("trade.planDay.toast.refused", { address, van: van5 }), { description: t("trade.schedule.toast.notLicensed", { job, names }) }) */}
            </div>
          )}
          {sent && (
            <div className="contents max-md:hidden max-md:hidden">
              {/* On the action that raises it: toast.success(t("trade.planDay.toast.sent", { names }), { description: "" }) */}
            </div>
          )}
        </>
      )}
    </div>
  );
}
