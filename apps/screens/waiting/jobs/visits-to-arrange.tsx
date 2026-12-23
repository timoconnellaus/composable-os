import { formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { ListAndItem, PaneActions, PaneHeading } from "@composable-os/ui/components/list-and-item";
import { MessageDraft, TextMessage } from "@composable-os/ui/components/messages";
import { OptionCard } from "@composable-os/ui/components/option-card";
import { PageCount } from "@composable-os/ui/components/page-header";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { PartyCard } from "@composable-os/ui/components/party-card";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { RadioGroup } from "@composable-os/ui/components/radio-group";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Separator } from "@composable-os/ui/components/separator";
import { TimelineEntry } from "@composable-os/ui/components/timeline";
import { ToldCard } from "@composable-os/ui/components/told-card";
import { cn } from "@composable-os/ui/lib/utils";
import { CircleAlertIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { History } from "../../../../packs/jobs/blocks/jobs-parts/history";

export interface VisitsToArrangeViewTextMessage {
  id: string;
  meta: string;
  text: string;
  from: NonNullable<ComponentProps<typeof TextMessage>["from"]>;
}

export interface VisitsToArrangeViewWorkRow {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface VisitsToArrangeViewWorkRow2 {
  id: string;
  fact3: string;
  line: string;
  title: string;
}

export interface VisitsToArrangeViewWorkRow3 {
  id: string;
  fact3: string;
  line: string;
  title: string;
  state: NonNullable<ComponentProps<typeof WorkRow>["state"]>;
  divider: boolean;
}

export interface VisitsToArrangeViewWorkRow4 {
  id: string;
  attention: string;
  fact3: string;
  line: string;
  title: string;
}

export interface VisitsToArrangeViewOptionCard {
  id: string;
  line: string;
  title: string;
  value: string;
  kind: NonNullable<ComponentProps<typeof OptionCard>["kind"]>;
}

export interface VisitsToArrangeViewToldCard {
  id: string;
  how: string;
  who: string;
  words?: string;
  told: boolean;
}

export interface VisitsToArrangeViewProps {
  noneOpen?: boolean;
  notSent?: boolean;
  nobody?: boolean;
  booked?: boolean;
  crewSick?: boolean;
  offSick?: boolean;
  offSickNoneOpen?: boolean;
  pageCount: ComponentProps<typeof PageCount>["value"];
  callPress?: Partial<ComponentProps<typeof Button>>;
  detail: string;
  name: string;
  note: string;
  workOrderNumber: string;
  meta: string;
  text: string;
  timeZone: string | null;
  text2: string;
  offerAnotherPress?: Partial<ComponentProps<typeof Button>>;
  label: string;
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  textMessages: VisitsToArrangeViewTextMessage[];
  title: string;
  workRows: VisitsToArrangeViewWorkRow[];
  count: number;
  workRows2: VisitsToArrangeViewWorkRow2[];
  count2: number;
  workRows3: VisitsToArrangeViewWorkRow2[];
  count3: number;
  workRows4: VisitsToArrangeViewWorkRow3[];
  count4: number;
  workRows5: VisitsToArrangeViewWorkRow[];
  phone: string;
  name2: string;
  mobile: string;
  mobileInput?: Partial<ComponentProps<typeof Input>>;
  name3: string;
  sendToPress?: Partial<ComponentProps<typeof Button>>;
  to: string;
  role: string;
  what: string;
  workRows6: VisitsToArrangeViewWorkRow2[];
  names: string;
  crew: string;
  workRows7: VisitsToArrangeViewWorkRow4[];
  job: string;
  customer: string;
  day: string;
  window: string;
  reason: string;
  reasonSelect?: Partial<ComponentProps<typeof Select>>;
  optionCards: VisitsToArrangeViewOptionCard[];
  radioGroupRadioGroup?: Partial<ComponentProps<typeof RadioGroup>>;
  toldCards: VisitsToArrangeViewToldCard[];
  movePress?: Partial<ComponentProps<typeof Button>>;
  count5: number;
  address: string;
  reasonOptions?: ReactNode;
  radioGroupOnValueChange?: ComponentProps<typeof RadioGroup>["onValueChange"];
  radioGroupValue?: ComponentProps<typeof RadioGroup>["value"];
}

export function VisitsToArrangeView({
  noneOpen = false,
  notSent = false,
  nobody = false,
  booked = false,
  crewSick = false,
  offSick = false,
  offSickNoneOpen = false,
  pageCount,
  callPress,
  detail,
  name,
  note,
  workOrderNumber,
  meta,
  text,
  timeZone,
  text2,
  offerAnotherPress,
  label,
  buttonPress,
  textMessages,
  title,
  workRows,
  count,
  workRows2,
  count2,
  workRows3,
  count3,
  workRows4,
  count4,
  workRows5,
  phone,
  name2,
  mobile,
  mobileInput,
  name3,
  sendToPress,
  to,
  role,
  what,
  workRows6,
  names,
  crew,
  workRows7,
  job,
  customer,
  day,
  window,
  reason,
  reasonSelect,
  optionCards,
  radioGroupRadioGroup,
  toldCards,
  movePress,
  count5,
  address,
  reasonOptions,
  radioGroupOnValueChange,
  radioGroupValue,
}: VisitsToArrangeViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        {!nobody && (
          <PageHeader
            className="self-stretch"
            title={t("trade.arrangeAccess.title")}
            count={<PageCount value={pageCount} />}
          />
        )}
        {nobody && (
          <PageHeader
            className="self-stretch"
            title={t("trade.arrangeAccess.title")}
            count={false}
          />
        )}
      </>
      {(nobody || booked || crewSick || offSick || offSickNoneOpen) && (
        <div
          className={cn(
            "flex flex-col md:gap-4 md:px-6 self-stretch max-md:px-4",
            nobody && "max-md:gap-4 md:py-12 items-center max-md:py-8",
            !nobody && "md:pt-5 md:pb-8 items-start max-md:gap-5 max-md:pt-4 max-md:pb-6",
          )}
        >
          {!nobody && (
            <>
              {booked && (
                <QueueGroup
                  className="self-stretch md:hidden md:hidden"
                  tone="plain"
                  hasNote={false}
                  label={t("trade.arrangeAccess.group.notContacted")}
                  rows={workRows.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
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
              )}
              {!booked && (
                <QueueGroup
                  className="self-stretch md:hidden md:hidden"
                  tone="attention"
                  hasNote
                  label={t("trade.arrangeAccess.group.toMove")}
                  note={note}
                  rows={workRows5.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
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
              )}
            </>
          )}
          {!nobody && (
            <>
              {booked && (
                <QueueGroup
                  className="self-stretch md:hidden md:hidden"
                  tone="plain"
                  hasNote={false}
                  label={t("trade.arrangeAccess.group.texted")}
                  rows={workRows2.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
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
              )}
              {!booked && (
                <QueueGroup
                  className="self-stretch md:hidden md:hidden"
                  tone="plain"
                  hasNote={false}
                  label={t("trade.arrangeAccess.group.notContacted")}
                  rows={workRows.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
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
                  count={count2}
                />
              )}
            </>
          )}
          {booked && (
            <QueueGroup
              className="self-stretch md:hidden"
              tone="plain"
              hasNote={false}
              label={t("trade.arrangeAccess.group.noAnswer")}
              rows={workRows7.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  attention={workRow.attention}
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
          )}
          {booked && (
            <QueueGroup
              className="self-stretch md:hidden"
              tone="plain"
              hasNote={false}
              label={t("trade.arrangeAccess.group.agreed")}
              rows={workRows6.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  divider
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
          )}
          {!nobody && (
            <>
              {booked && (
                <ListAndItem
                  className="self-stretch max-md:hidden max-md:hidden"
                  listWidth="wide"
                  item={
                    <div className="flex flex-col gap-4 self-stretch">
                      <PartyCard
                        className="self-stretch"
                        frame="plain"
                        actions={
                          <Button className="h-8" variant="outline" size="sm" {...callPress}>
                            {t("trade.common.call")}
                          </Button>
                        }
                        detail={detail}
                        hasActions
                        hasDetail
                        hasNote
                        name={name}
                        note={note}
                        partyRole={role}
                      />
                      <Separator className="h-px self-stretch" orientation="horizontal" />
                      <History
                        className="desk:h-auto self-stretch *:self-stretch w-auto"
                        content={
                          <TimelineEntry
                            className="self-stretch"
                            kind="default"
                            hasBody={false}
                            meta={meta}
                            what={what}
                          />
                        }
                      />
                      <PaneActions
                        className="desk:h-auto self-stretch"
                        layout="row"
                        content={
                          <Button className="h-9" variant="default" size="default" {...buttonPress}>
                            {label}
                          </Button>
                        }
                      />
                    </div>
                  }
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
                        rows={workRows6.map((workRow) => (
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
              )}
              {crewSick && (
                <ListAndItem
                  className="self-stretch max-md:hidden max-md:hidden"
                  listWidth="wide"
                  item={
                    <div className="flex flex-col gap-4 self-stretch">
                      <PaneHeading
                        className="self-stretch w-auto"
                        hasSubtitle
                        subtitle={t("trade.arrangeAccess.pane.visitBooked", {
                          job,
                          customer,
                          day: formatDay(day, { weekday: "short", year: false }),
                          window,
                          crew,
                        })}
                        title={title}
                      />
                      <Field className="self-stretch gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.moveVisit.reason")}</FieldLabel>
                            <Select defaultValue={reason} {...reasonSelect}>
                              <SelectTrigger className="h-9 self-stretch px-3" size="default">
                                <SelectValue>
                                  {reasonSelect?.value === undefined ? reason : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{reasonOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                      <div className="flex flex-col gap-2 items-start self-stretch">
                        <span className="self-stretch text-sm font-semibold text-foreground">
                          {t("trade.moveVisit.newTime")}
                        </span>
                        <RadioGroup
                          className="self-stretch w-auto"
                          value={radioGroupValue}
                          onValueChange={radioGroupOnValueChange}
                          {...radioGroupRadioGroup}
                        >
                          {optionCards.map((optionCard) => (
                            <OptionCard
                              key={optionCard.id}
                              className="self-stretch"
                              control="radio"
                              kind={optionCard.kind}
                              line={optionCard.line}
                              title={optionCard.title}
                              value={optionCard.value}
                            />
                          ))}
                        </RadioGroup>
                      </div>
                      <div className="flex flex-col gap-2 items-start self-stretch">
                        <span className="self-stretch text-sm font-semibold text-foreground">
                          {t("trade.moveVisit.told")}
                        </span>
                        {toldCards.map((toldCard) => (
                          <ToldCard
                            key={toldCard.id}
                            className="self-stretch"
                            told={toldCard.told}
                            how={toldCard.how}
                            who={toldCard.who}
                            words={toldCard.words}
                          />
                        ))}
                      </div>
                      <PaneActions
                        className="desk:h-auto self-stretch"
                        layout="row"
                        content={
                          <Button className="h-9" variant="default" size="default" {...movePress}>
                            {t("trade.moveVisit.move", { names })}
                          </Button>
                        }
                      />
                    </div>
                  }
                  list={
                    <div className="flex flex-col gap-5 self-stretch">
                      <QueueGroup
                        className="self-stretch"
                        tone="attention"
                        hasNote
                        label={t("trade.arrangeAccess.group.toMove")}
                        note={note}
                        rows={workRows4.map((workRow) => (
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
                        count={count2}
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
                        count={count3}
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
                        count={count4}
                      />
                      <QueueGroup
                        className="self-stretch"
                        tone="plain"
                        hasNote={false}
                        label={t("trade.arrangeAccess.group.agreed")}
                        rows={workRows6.map((workRow) => (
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
                        count={count5}
                      />
                    </div>
                  }
                />
              )}
              {offSick && (
                <ListAndItem
                  className="self-stretch max-md:hidden max-md:hidden"
                  listWidth="wide"
                  item={
                    <div className="flex flex-col gap-4 self-stretch">
                      <PaneHeading
                        className="self-stretch w-auto"
                        hasSubtitle
                        subtitle={t("trade.arrangeAccess.pane.visitBooked", {
                          job,
                          customer,
                          day: formatDay(day, { weekday: "short", year: false }),
                          window,
                          crew,
                        })}
                        title={t("trade.moveVisit.title", { address })}
                      />
                      <Field className="self-stretch gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.moveVisit.reason")}</FieldLabel>
                            <Select defaultValue={reason} {...reasonSelect}>
                              <SelectTrigger className="h-9 self-stretch px-3" size="default">
                                <SelectValue>
                                  {reasonSelect?.value === undefined ? reason : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{reasonOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                      <div className="flex flex-col gap-2 items-start self-stretch">
                        <span className="self-stretch text-sm font-semibold text-foreground">
                          {t("trade.moveVisit.newTime")}
                        </span>
                        <RadioGroup
                          className="self-stretch w-auto"
                          value={radioGroupValue}
                          onValueChange={radioGroupOnValueChange}
                          {...radioGroupRadioGroup}
                        >
                          {optionCards.map((optionCard) => (
                            <OptionCard
                              key={optionCard.id}
                              className="self-stretch"
                              control="radio"
                              kind={optionCard.kind}
                              line={optionCard.line}
                              title={optionCard.title}
                              value={optionCard.value}
                            />
                          ))}
                        </RadioGroup>
                      </div>
                      <div className="flex flex-col gap-2 items-start self-stretch">
                        <span className="self-stretch text-sm font-semibold text-foreground">
                          {t("trade.moveVisit.told")}
                        </span>
                        {toldCards.map((toldCard) => (
                          <ToldCard
                            key={toldCard.id}
                            className="self-stretch"
                            told={toldCard.told}
                            how={toldCard.how}
                            who={toldCard.who}
                            words={toldCard.words}
                          />
                        ))}
                      </div>
                      <PaneActions
                        className="desk:h-auto self-stretch"
                        layout="row"
                        content={
                          <Button className="h-9" variant="default" size="default" {...movePress}>
                            {t("trade.moveVisit.move", { names })}
                          </Button>
                        }
                      />
                    </div>
                  }
                  list={
                    <div className="flex flex-col gap-5 self-stretch">
                      <QueueGroup
                        className="self-stretch"
                        tone="attention"
                        hasNote
                        label={t("trade.arrangeAccess.group.toMove")}
                        note={note}
                        rows={workRows4.map((workRow) => (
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
                        count={count2}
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
                        count={count3}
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
                        count={count4}
                      />
                      <QueueGroup
                        className="self-stretch"
                        tone="plain"
                        hasNote={false}
                        label={t("trade.arrangeAccess.group.agreed")}
                        rows={workRows6.map((workRow) => (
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
                        count={count5}
                      />
                    </div>
                  }
                />
              )}
              {offSickNoneOpen && (
                <ListAndItem
                  className="self-stretch max-md:hidden max-md:hidden"
                  listWidth="full"
                  list={
                    <div className="flex flex-col gap-5 self-stretch">
                      <QueueGroup
                        className="self-stretch"
                        tone="attention"
                        hasNote
                        label={t("trade.arrangeAccess.group.toMove")}
                        note={note}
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
                        label={t("trade.arrangeAccess.group.notContacted")}
                        rows={workRows5.map((workRow) => (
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
                        count={count2}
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
                        count={count3}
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
                        count={count4}
                      />
                      <QueueGroup
                        className="self-stretch"
                        tone="plain"
                        hasNote={false}
                        label={t("trade.arrangeAccess.group.agreed")}
                        rows={workRows6.map((workRow) => (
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
                        count={count5}
                      />
                    </div>
                  }
                />
              )}
            </>
          )}
          {nobody && (
            <>
              <EmptyState
                className="w-128 max-md:hidden"
                title={t("trade.arrangeAccess.empty.title")}
              />
              <EmptyState
                className="self-stretch md:hidden"
                title={t("trade.arrangeAccess.empty.title")}
              />
            </>
          )}
        </div>
      )}
      {/* When booked: On the action that raises it: toast.message(t("trade.bookVisit.toast.title", { when: formatDay(when, { weekday: "short", year: false }), crew }), { description: t("trade.arrangeAccess.toast.joined", { workOrder, otherWorkOrder, names }), action: undoAction }) */}
      {!noneOpen && !notSent && !nobody && !booked && !crewSick && !offSick && !offSickNoneOpen && (
        <div className="flex flex-col gap-5 px-4 pt-4 pb-6 items-start self-stretch md:hidden">
          <QueueGroup
            className="self-stretch"
            tone="plain"
            hasNote={false}
            label={t("trade.arrangeAccess.group.notContacted")}
            rows={workRows.map((workRow) => (
              <WorkRow
                key={workRow.id}
                className="self-stretch"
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
            rows={workRows5.map((workRow) => (
              <WorkRow
                key={workRow.id}
                className="self-stretch"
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
        </div>
      )}
      {((!noneOpen &&
        !notSent &&
        !nobody &&
        !booked &&
        !crewSick &&
        !offSick &&
        !offSickNoneOpen) ||
        (noneOpen && !notSent && !nobody && !booked && !crewSick && !offSick && !offSickNoneOpen) ||
        (!noneOpen &&
          notSent &&
          !nobody &&
          !booked &&
          !crewSick &&
          !offSick &&
          !offSickNoneOpen)) && (
        <div className="flex gap-6 px-6 pt-5 pb-8 items-start self-stretch max-md:hidden">
          <>
            {!noneOpen &&
              !notSent &&
              !nobody &&
              !booked &&
              !crewSick &&
              !offSick &&
              !offSickNoneOpen && (
                <ListAndItem
                  className="min-w-0 flex-1 max-md:hidden"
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
                      {textMessages.map((textMessage) => (
                        <TextMessage
                          key={textMessage.id}
                          className="self-stretch"
                          from={textMessage.from}
                          hasMeta
                          meta={textMessage.meta}
                          text={textMessage.text}
                        />
                      ))}
                      <PaneActions
                        className="desk:h-auto self-stretch"
                        layout="row"
                        content={
                          <>
                            <Button
                              className="h-9"
                              variant="outline"
                              size="default"
                              {...offerAnotherPress}
                            >
                              {t("trade.arrangeAccess.reply.offerAnother")}
                            </Button>
                            <Button
                              className="h-9"
                              variant="default"
                              size="default"
                              {...buttonPress}
                            >
                              {label}
                            </Button>
                          </>
                        }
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
                        count={count4}
                      />
                    </>
                  }
                />
              )}
            {noneOpen && (
              <ListAndItem
                className="min-w-0 flex-1 max-md:hidden"
                listWidth="full"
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
                      rows={workRows5.map((workRow) => (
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
            )}
            {notSent && (
              <ListAndItem
                className="min-w-0 flex-1 max-md:hidden"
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
                      partyRole={t("trade.arrangeAccess.role.customer")}
                    />
                    <Separator className="h-px self-stretch" orientation="horizontal" />
                    <TextMessage
                      className="self-stretch"
                      from="us"
                      hasMeta
                      meta={meta}
                      text={text}
                    />
                    <Alert className="self-stretch" variant="destructive">
                      <CircleAlertIcon />
                      <AlertTitle>
                        {t("trade.arrangeAccess.alert.textNotSent", { name: name2 })}
                      </AlertTitle>
                      <AlertDescription>
                        {t("trade.arrangeAccess.alert.textNotSent.description", { phone })}
                      </AlertDescription>
                    </Alert>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.arrangeAccess.text.mobile")}</FieldLabel>
                          <Input
                            className="h-9 self-stretch"
                            defaultValue={mobile}
                            {...mobileInput}
                          />
                        </>
                      }
                    </Field>
                    <MessageDraft
                      className="self-stretch"
                      actions={
                        <Button
                          className="h-9"
                          variant="default"
                          size="default"
                          disabled
                          {...sendToPress}
                        >
                          {t("trade.arrangeAccess.text.sendTo", { name: name3 })}
                        </Button>
                      }
                      hasActions
                      hasAttached={false}
                      hasSubject={false}
                      text={text2}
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
                      rows={workRows4.map((workRow) => (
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
                      count={count4}
                    />
                  </>
                }
              />
            )}
          </>
        </div>
      )}
    </div>
  );
}
