import { t } from "@composable-os/pack-jobs/messages";
import { Button } from "@composable-os/ui/components/button";
import { ListAndItem } from "@composable-os/ui/components/list-and-item";
import { TextMessage } from "@composable-os/ui/components/messages";
import { PageCount } from "@composable-os/ui/components/page-header";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { PartyCard } from "@composable-os/ui/components/party-card";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { Separator } from "@composable-os/ui/components/separator";
import { TimelineEntry } from "@composable-os/ui/components/timeline";
import type { ComponentProps } from "react";

export interface VisitsEmailedViewTimelineEntry {
  id: string;
  meta: string;
  what: string;
  body?: string;
  hasBody: boolean;
}

export interface VisitsEmailedViewWorkRow {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface VisitsEmailedViewWorkRow2 {
  id: string;
  fact3: string;
  line: string;
  title: string;
}

export interface VisitsEmailedViewProps {
  pageCount: ComponentProps<typeof PageCount>["value"];
  callPress?: Partial<ComponentProps<typeof Button>>;
  detail: string;
  name: string;
  note: string;
  workOrderNumber: string;
  meta: string;
  text: string;
  timelineEntries: VisitsEmailedViewTimelineEntry[];
  workRows: VisitsEmailedViewWorkRow[];
  count: number;
  workRows2: VisitsEmailedViewWorkRow2[];
  count2: number;
  workRows3: VisitsEmailedViewWorkRow[];
  count3: number;
  workRows4: VisitsEmailedViewWorkRow2[];
  count4: number;
}

export function VisitsEmailedView({
  pageCount,
  callPress,
  detail,
  name,
  note,
  workOrderNumber,
  meta,
  text,
  timelineEntries,
  workRows,
  count,
  workRows2,
  count2,
  workRows3,
  count3,
  workRows4,
  count4,
}: VisitsEmailedViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={t("trade.arrangeAccess.title")}
        count={<PageCount value={pageCount} />}
      />
      <div className="flex gap-6 px-6 pt-5 pb-8 items-start self-stretch">
        <ListAndItem
          className="min-w-0 flex-1"
          listWidth="wide"
          item={
            <>
              <PartyCard
                className="self-stretch"
                frame="plain"
                actions={
                  <Button className="h-8" variant="outline" size="sm" {...callPress}>
                    {t("trade.arrangeAccess.call")}
                  </Button>
                }
                detail={detail}
                hasActions
                hasDetail
                hasNote
                name={name}
                note={note}
                partyRole={t("trade.arrangeAccess.role.tenantFor", { workOrderNumber })}
              />
              <Separator className="h-px self-stretch" orientation="horizontal" />
              <TextMessage className="self-stretch" from="us" hasMeta meta={meta} text={text} />
              {timelineEntries.map((timelineEntry) => (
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
            </>
          }
          list={
            <>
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
                label={t("trade.arrangeAccess.group.agreed")}
                rows={workRows3.map((workRow) => (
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
                count={count3}
              />
              <QueueGroup
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={t("trade.arrangeAccess.group.passedBack")}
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
            </>
          }
        />
      </div>
      {/* On the action that raises it: toast.success(t("trade.arrangeAccess.toast.emailSent", { name: name2 }), { description: "", action: undoAction }) */}
    </div>
  );
}
