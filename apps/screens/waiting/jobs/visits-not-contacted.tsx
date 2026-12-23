import { t } from "@composable-os/pack-jobs/messages";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@composable-os/ui/components/field";
import { ListAndItem } from "@composable-os/ui/components/list-and-item";
import { MessageDraft } from "@composable-os/ui/components/messages";
import { PageCount } from "@composable-os/ui/components/page-header";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import { PartyCard } from "@composable-os/ui/components/party-card";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Separator } from "@composable-os/ui/components/separator";
import type { ComponentProps, ReactNode } from "react";

export interface VisitsNotContactedViewWorkRow {
  id: string;
  fact3: string;
  line: string;
  title: string;
  state: NonNullable<ComponentProps<typeof WorkRow>["state"]>;
  divider: boolean;
}

export interface VisitsNotContactedViewWorkRow2 {
  id: string;
  fact3: string;
  line: string;
  title: string;
}

export interface VisitsNotContactedViewWorkRow3 {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface VisitsNotContactedViewProps {
  pageCount: ComponentProps<typeof PageCount>["value"];
  callPress?: Partial<ComponentProps<typeof Button>>;
  detail: string;
  name: string;
  note: string;
  workOrderNumber: string;
  timeToOffer: string;
  offerSelect?: Partial<ComponentProps<typeof Select>>;
  person: string;
  suburb: string;
  secondTimeToOffer: string;
  offerSecondSelect?: Partial<ComponentProps<typeof Select>>;
  person2: string;
  suburb2: string;
  time: number;
  name2: string;
  sendToPress?: Partial<ComponentProps<typeof Button>>;
  text: string;
  to: string;
  title2: string;
  workRows: VisitsNotContactedViewWorkRow[];
  count: number;
  workRows2: VisitsNotContactedViewWorkRow2[];
  count2: number;
  workRows3: VisitsNotContactedViewWorkRow2[];
  count3: number;
  workRows4: VisitsNotContactedViewWorkRow3[];
  count4: number;
  description: string;
  phone: string;
  callNumberPress?: Partial<ComponentProps<typeof Button>>;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
  offerOptions?: ReactNode;
  offerSecondOptions?: ReactNode;
}

export function VisitsNotContactedView({
  pageCount,
  callPress,
  detail,
  name,
  note,
  workOrderNumber,
  timeToOffer,
  offerSelect,
  person,
  suburb,
  secondTimeToOffer,
  offerSecondSelect,
  person2,
  suburb2,
  time,
  name2,
  sendToPress,
  text,
  to,
  title2,
  workRows,
  count,
  workRows2,
  count2,
  workRows3,
  count3,
  workRows4,
  count4,
  description,
  phone,
  callNumberPress,
  pageHeaderHref,
  offerOptions,
  offerSecondOptions,
}: VisitsNotContactedViewProps) {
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
          title={title2}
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
          <div className="flex flex-col gap-3 items-start self-stretch">
            <Field className="self-stretch gap-1.5" orientation="vertical">
              {
                <>
                  <FieldLabel>{t("trade.arrangeAccess.text.offer")}</FieldLabel>
                  <Select defaultValue={timeToOffer} {...offerSelect}>
                    <SelectTrigger className="h-11 self-stretch px-3" size="touch">
                      <SelectValue>
                        {offerSelect?.value === undefined ? timeToOffer : undefined}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>{offerOptions}</SelectContent>
                  </Select>
                  <FieldDescription className="self-stretch">
                    {t("trade.arrangeAccess.crewNearby", { person, suburb })}
                  </FieldDescription>
                </>
              }
            </Field>
            <Field className="self-stretch gap-1.5" orientation="vertical">
              {
                <>
                  <FieldLabel>{t("trade.arrangeAccess.text.offerSecond")}</FieldLabel>
                  <Select defaultValue={secondTimeToOffer} {...offerSecondSelect}>
                    <SelectTrigger className="h-11 self-stretch px-3" size="touch">
                      <SelectValue>
                        {offerSecondSelect?.value === undefined ? secondTimeToOffer : undefined}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>{offerSecondOptions}</SelectContent>
                  </Select>
                  <FieldDescription className="self-stretch">
                    {t("trade.arrangeAccess.crewUntil", { person: person2, suburb: suburb2, time })}
                  </FieldDescription>
                </>
              }
            </Field>
          </div>
          <MessageDraft
            className="self-stretch"
            actions={
              <Button
                className="h-11 self-stretch min-w-11 w-auto"
                variant="default"
                size="touch"
                {...sendToPress}
              >
                {t("trade.arrangeAccess.text.sendTo", { name })}
              </Button>
            }
            hasActions
            hasAttached={false}
            hasSubject={false}
            text={text}
            to={t("trade.arrangeAccess.text.to", { to })}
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
              <div className="flex gap-3 items-start self-stretch">
                <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                  {
                    <>
                      <FieldLabel>{t("trade.arrangeAccess.text.offer")}</FieldLabel>
                      <Select defaultValue={timeToOffer} {...offerSelect}>
                        <SelectTrigger className="h-9 self-stretch px-3" size="default">
                          <SelectValue>
                            {offerSelect?.value === undefined ? timeToOffer : undefined}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>{offerOptions}</SelectContent>
                      </Select>
                      <FieldDescription className="self-stretch">
                        {t("trade.arrangeAccess.crewNearby", { person, suburb })}
                      </FieldDescription>
                    </>
                  }
                </Field>
                <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                  {
                    <>
                      <FieldLabel>{t("trade.arrangeAccess.text.offerSecond")}</FieldLabel>
                      <Select defaultValue={secondTimeToOffer} {...offerSecondSelect}>
                        <SelectTrigger className="h-9 self-stretch px-3" size="default">
                          <SelectValue>
                            {offerSecondSelect?.value === undefined ? secondTimeToOffer : undefined}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>{offerSecondOptions}</SelectContent>
                      </Select>
                      <FieldDescription className="self-stretch">
                        {t("trade.arrangeAccess.crewUntil", {
                          person: person2,
                          suburb: suburb2,
                          time,
                        })}
                      </FieldDescription>
                    </>
                  }
                </Field>
              </div>
              <MessageDraft
                className="self-stretch"
                actions={
                  <Button className="h-9" variant="default" size="default" {...sendToPress}>
                    {t("trade.arrangeAccess.text.sendTo", { name: name2 })}
                  </Button>
                }
                hasActions
                hasAttached={false}
                hasSubject={false}
                text={text}
                to={t("trade.arrangeAccess.text.to", { to })}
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
                    state={workRow.state}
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
