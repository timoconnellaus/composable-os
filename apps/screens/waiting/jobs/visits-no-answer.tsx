import { t } from "@composable-os/pack-jobs/messages";
import { Button } from "@composable-os/ui/components/button";
import { ListAndItem } from "@composable-os/ui/components/list-and-item";
import { MessageDraft, TextMessage } from "@composable-os/ui/components/messages";
import { PageCount } from "@composable-os/ui/components/page-header";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import { PartyCard } from "@composable-os/ui/components/party-card";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { Separator } from "@composable-os/ui/components/separator";
import { TimelineEntry } from "@composable-os/ui/components/timeline";
import type { ComponentProps } from "react";

export interface VisitsNoAnswerViewWorkRow {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface VisitsNoAnswerViewWorkRow2 {
  id: string;
  fact3: string;
  line: string;
  title: string;
}

export interface VisitsNoAnswerViewProps {
  pageCount: ComponentProps<typeof PageCount>["value"];
  callPress?: Partial<ComponentProps<typeof Button>>;
  detail: string;
  name: string;
  note: string;
  workOrderNumber: string;
  meta: string;
  text: string;
  meta2: string;
  what: string;
  name2: string;
  sendPress?: Partial<ComponentProps<typeof Button>>;
  subject: string;
  text2: string;
  name3: string;
  agency: string;
  workRows: VisitsNoAnswerViewWorkRow[];
  count: number;
  workRows2: VisitsNoAnswerViewWorkRow2[];
  count2: number;
  title6: string;
  workRows3: VisitsNoAnswerViewWorkRow2[];
  count3: number;
  workRows4: VisitsNoAnswerViewWorkRow[];
  count4: number;
  description: string;
  phone: string;
  callNumberPress?: Partial<ComponentProps<typeof Button>>;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
}

export function VisitsNoAnswerView({
  pageCount,
  callPress,
  detail,
  name,
  note,
  workOrderNumber,
  meta,
  text,
  meta2,
  what,
  name2,
  sendPress,
  subject,
  text2,
  name3,
  agency,
  workRows,
  count,
  workRows2,
  count2,
  title6,
  workRows3,
  count3,
  workRows4,
  count4,
  description,
  phone,
  callNumberPress,
  pageHeaderHref,
}: VisitsNoAnswerViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          title={t("trade.arrangeAccess.title")}
          count={<PageCount value={pageCount} />}
        />
        <PageHeader
          className="self-stretch md:hidden"
          title={title6}
          description={description}
          count={false}
          back={
            <PageBack href={pageHeaderHref}>
              <PageBackMark />
              {t("trade.arrangeAccess.back")}
            </PageBack>
          }
        />
      </>
      <div className="flex flex-col gap-4 px-4 pt-4 pb-6 items-start self-stretch md:hidden">
        <div className="flex flex-col gap-4 p-4 items-start self-stretch bg-card border border-border rounded-md">
          <Button
            className="h-11 self-stretch min-w-11 w-auto"
            variant="outline"
            size="touch"
            {...callNumberPress}
          >
            {t("trade.arrangeAccess.callNumber", { phone })}
          </Button>
          <TextMessage className="self-stretch" from="us" hasMeta meta={meta} text={text} />
          <TimelineEntry
            className="self-stretch"
            kind="default"
            hasBody={false}
            meta={meta2}
            what={what}
          />
          <MessageDraft
            className="self-stretch"
            actions={
              <Button
                className="h-11 self-stretch min-w-11 w-auto"
                variant="default"
                size="touch"
                {...sendPress}
              >
                {t("trade.arrangeAccess.passBack.send", { name: name2 })}
              </Button>
            }
            hasActions
            hasAttached={false}
            hasSubject
            subject={subject}
            text={text2}
            to={t("trade.arrangeAccess.passBack.to", { name: name3, agency })}
          />
        </div>
      </div>
      <div className="flex gap-6 px-6 pt-5 pb-8 items-start self-stretch max-md:hidden">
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
              <TimelineEntry
                className="self-stretch"
                kind="default"
                hasBody={false}
                meta={meta2}
                what={what}
              />
              <MessageDraft
                className="self-stretch"
                actions={
                  <Button className="h-9" variant="default" size="default" {...sendPress}>
                    {t("trade.arrangeAccess.passBack.send", { name: name2 })}
                  </Button>
                }
                hasActions
                hasAttached={false}
                hasSubject
                subject={subject}
                text={text2}
                to={t("trade.arrangeAccess.passBack.to", { name: name3, agency })}
              />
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
                label={t("trade.arrangeAccess.group.noAnswer")}
                rows={workRows3.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    breakpoint="phone"
                    state="open"
                    attention={t("trade.arrangeAccess.attention.clientNotAnswering")}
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
                count={count4}
              />
            </>
          }
        />
      </div>
    </div>
  );
}
