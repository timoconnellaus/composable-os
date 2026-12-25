import { formatClock } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
import { ListAndItem } from "@composable-os/ui/components/list-and-item";
import { PageCount } from "@composable-os/ui/components/page-header";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { ToldCard } from "@composable-os/ui/components/told-card";
import { CircleAlertIcon } from "lucide-react";
import type { ComponentProps } from "react";

export interface TextNotSentViewWorkRow {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface TextNotSentViewWorkRow2 {
  id: string;
  fact3: string;
  line: string;
  title: string;
}

export interface TextNotSentViewProps {
  pageCount: ComponentProps<typeof PageCount>["value"];
  workRows: TextNotSentViewWorkRow[];
  count: number;
  workRows2: TextNotSentViewWorkRow2[];
  count2: number;
  workRows3: TextNotSentViewWorkRow2[];
  count3: number;
  workRows4: TextNotSentViewWorkRow2[];
  count4: number;
  title8: string;
  description: string;
  textAgainPress?: Partial<ComponentProps<typeof Button>>;
  callPress?: Partial<ComponentProps<typeof Button>>;
  phone: string;
  time: string;
  timeZone: string | null;
  person: string;
  name: string;
  how: string;
  who: string;
  words: string;
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
}

export function TextNotSentView({
  pageCount,
  workRows,
  count,
  workRows2,
  count2,
  workRows3,
  count3,
  workRows4,
  count4,
  title8,
  description,
  textAgainPress,
  callPress,
  phone,
  time,
  timeZone,
  person,
  name,
  how,
  who,
  words,
  itemSheetOnOpenChange,
}: TextNotSentViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={t("trade.arrangeAccess.title")}
        count={<PageCount value={pageCount} />}
      />
      <div className="flex flex-col gap-4 px-6 pt-5 pb-8 items-start self-stretch">
        <ListAndItem
          className="self-stretch"
          listWidth="wide"
          list={
            <div className="flex flex-col gap-5 self-stretch">
              <QueueGroup
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={t("trade.arrangeAccess.group.notContacted")}
                rows={workRows.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    breakpoint="phone"
                    state="default"
                    divider={workRow.divider}
                    fact3={workRow.fact3}
                    hasAction={false}
                    hasAttention={false}
                    hasFact1={false}
                    hasFact2={false}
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
              <QueueGroup
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={t("trade.arrangeAccess.group.texted")}
                rows={workRows2.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    breakpoint="phone"
                    state="default"
                    divider={false}
                    fact3={workRow.fact3}
                    hasAction={false}
                    hasAttention={false}
                    hasFact1={false}
                    hasFact2={false}
                    hasFact3
                    hasLine
                    hasName={false}
                    line={workRow.line}
                    strongFact2={false}
                    title={workRow.title}
                  />
                ))}
                count={count2}
              />
              <QueueGroup
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={t("trade.arrangeAccess.group.noAnswer")}
                rows={workRows3.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    breakpoint="phone"
                    state="default"
                    attention={t("trade.arrangeAccess.row.notAnswering")}
                    divider={false}
                    fact3={workRow.fact3}
                    hasAction={false}
                    hasAttention
                    hasFact1={false}
                    hasFact2={false}
                    hasFact3
                    hasLine
                    hasName={false}
                    line={workRow.line}
                    strongFact2={false}
                    title={workRow.title}
                  />
                ))}
                count={count3}
              />
              <QueueGroup
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={t("trade.arrangeAccess.group.agreed")}
                rows={workRows4.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    breakpoint="phone"
                    state="open"
                    divider={false}
                    fact3={workRow.fact3}
                    hasAction={false}
                    hasAttention={false}
                    hasFact1={false}
                    hasFact2={false}
                    hasFact3
                    hasLine
                    hasName={false}
                    line={workRow.line}
                    strongFact2={false}
                    title={workRow.title}
                  />
                ))}
                count={count4}
              />
            </div>
          }
        />
      </div>
      <ItemSheet
        open
        onOpenChange={itemSheetOnOpenChange}
        title={title8}
        description={description}
        footer={
          <>
            <Button
              className="h-9 self-stretch w-auto"
              variant="default"
              size="default"
              {...textAgainPress}
            >
              {t("trade.bookVisit.textAgain")}
            </Button>
            <Button
              className="h-9 self-stretch w-auto"
              variant="outline"
              size="default"
              {...callPress}
            >
              {t("trade.bookVisit.call")}
            </Button>
          </>
        }
      >
        {
          <div className="flex flex-col gap-4 self-stretch">
            <Alert className="self-stretch" variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>{t("trade.bookVisit.alert.textNotSent", { name })}</AlertTitle>
              <AlertDescription>
                {t("trade.arrangeAccess.alert.notReached", {
                  phone,
                  time: formatClock(time, timeZone),
                  person,
                })}
              </AlertDescription>
            </Alert>
            <ToldCard className="self-stretch" told how={how} who={who} words={words} />
          </div>
        }
      </ItemSheet>
    </div>
  );
}
