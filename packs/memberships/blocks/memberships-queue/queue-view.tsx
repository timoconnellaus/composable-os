// The memberships that need someone, for the staff who look after them: failed payments, first
// payments not made, memberships set to end and paused ones.
import { formatDay, formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-memberships/messages";
import { PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { AtWidth } from "../ui-at-width/at-width.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { OptionCard } from "../ui-option-card/option-card.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { MoneyLine } from "../ui-paper/paper.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { RadioGroup } from "../ui-radio-group/radio-group.tsx";
import { DetailItem } from "../ui-record/record.tsx";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "../ui-sheet/sheet.tsx";
import { PanelGroup } from "../ui-side-panel/side-panel.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";

export interface MembershipsQueueViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface MembershipsQueueViewWorkRow2 {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
}

export interface MembershipsQueueViewOptionCard {
  id: string;
  line: string;
  title: string;
  value: string;
  kind: NonNullable<ComponentProps<typeof OptionCard>["kind"]>;
}

export interface MembershipsQueueViewProps {
  empty?: boolean;
  /** Drawn above every group: the members waiting for a yes to leave or to pause. */
  requests?: ReactNode;
  pause?: boolean;
  pauseTooLong?: boolean;
  signUp?: boolean;
  end?: boolean;
  signSomeoneUpPress?: Partial<ComponentProps<typeof Button>>;
  workRows: MembershipsQueueViewWorkRow[];
  count: number;
  workRows2: MembershipsQueueViewWorkRow2[];
  count2: number;
  workRows3: MembershipsQueueViewWorkRow[];
  count3: number;
  workRows4: MembershipsQueueViewWorkRow2[];
  count4: number;
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  value: string;
  inputInput?: Partial<ComponentProps<typeof Input>>;
  value2: string;
  inputInput2?: Partial<ComponentProps<typeof Input>>;
  reason: string;
  reasonTextarea?: Partial<ComponentProps<typeof Textarea>>;
  value3: string;
  value4: string;
  value5: string;
  summary: string;
  weeks: number;
  pauseForPress?: Partial<ComponentProps<typeof Button>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  name: string;
  day: string;
  pausePress?: Partial<ComponentProps<typeof Button>>;
  person: string;
  personInput?: Partial<ComponentProps<typeof Input>>;
  line7: string;
  optionCards: MembershipsQueueViewOptionCard[];
  radioGroupRadioGroup?: Partial<ComponentProps<typeof RadioGroup>>;
  amount: number;
  currency: string;
  amount2: number;
  weekday: string;
  email: string;
  sendLinkToPress?: Partial<ComponentProps<typeof Button>>;
  count5: number;
  title11: string;
  name2: string;
  endOnPress?: Partial<ComponentProps<typeof Button>>;
  name3: string;
  name4: string;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
  radioGroupOnValueChange?: ComponentProps<typeof RadioGroup>["onValueChange"];
  radioGroupValue?: ComponentProps<typeof RadioGroup>["value"];
  sheetOnOpenChange?: ComponentProps<typeof Sheet>["onOpenChange"];
  radioGroupValue2?: ComponentProps<typeof RadioGroup>["value"];
}

export function MembershipsQueueView({
  empty = false,
  requests,
  pause = false,
  pauseTooLong = false,
  signUp = false,
  end = false,
  signSomeoneUpPress,
  workRows,
  count,
  workRows2,
  count2,
  workRows3,
  count3,
  workRows4,
  count4,
  buttonPress,
  value,
  inputInput,
  value2,
  inputInput2,
  reason,
  reasonTextarea,
  value3,
  value4,
  value5,
  summary,
  weeks,
  pauseForPress,
  cancelPress,
  name,
  day,
  pausePress,
  person,
  personInput,
  line7,
  optionCards,
  radioGroupRadioGroup,
  amount,
  currency,
  amount2,
  weekday,
  email,
  sendLinkToPress,
  count5,
  title11,
  name2,
  endOnPress,
  name3,
  name4,
  pageHeaderHref,
  radioGroupOnValueChange,
  radioGroupValue,
  sheetOnOpenChange,
  radioGroupValue2,
}: MembershipsQueueViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          title={t("gym.memberships.title")}
          count={false}
          actions={
            <Button className="h-9" variant="default" size="default" {...signSomeoneUpPress}>
              {t("gym.memberships.signSomeoneUp")}
            </Button>
          }
        />
        {!end && (
          <PageHeader
            className="self-stretch md:hidden"
            title={t("gym.memberships.title")}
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
        )}
        {end && (
          <PageHeader
            className="self-stretch md:hidden"
            title={t("gym.memberships.endMembershipOf", { name: name4 })}
            description={summary}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {name3}
              </PageBack>
            }
          />
        )}
      </>
      <div className="flex flex-col items-start self-stretch overflow-hidden">
        <div className="flex flex-col gap-4 md:px-6 md:pt-4 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-3 max-md:pb-6">
          {end && (
            <RadioGroup
              className="self-stretch w-auto md:hidden"
              value={radioGroupValue}
              onValueChange={radioGroupOnValueChange}
              {...radioGroupRadioGroup}
            >
              {
                <>
                  <OptionCard
                    className="self-stretch"
                    control="radio"
                    kind="chosen"
                    line={line7}
                    title={t("gym.memberships.afterNotice", { weeks })}
                    value={value3}
                  />
                  <OptionCard
                    className="self-stretch"
                    control="radio"
                    kind="open"
                    line={t("gym.memberships.endBookingsCancelled", { name, count })}
                    title={title11}
                    value={value}
                  />
                </>
              }
            </RadioGroup>
          )}
          {end && (
            <DetailItem
              className="self-stretch md:hidden"
              label={t("gym.memberships.noticeGiven")}
              value={value4}
            />
          )}
          {end && (
            <DetailItem
              className="self-stretch md:hidden"
              label={t("gym.memberships.canChangeMindUntil", { name: name2 })}
              value={formatDay(value2, { weekday: "short", year: false })}
            />
          )}
          {end && (
            <Button
              className="h-11 self-stretch min-w-11 w-auto md:hidden"
              variant="destructive"
              size="touch"
              {...endOnPress}
            >
              {t("gym.memberships.endOn", {
                day: formatDay(day, { weekday: "short", year: false }),
              })}
            </Button>
          )}
          {end && (
            <Button
              className="h-11 self-stretch min-w-11 w-auto md:hidden"
              variant="outline"
              size="touch"
              {...cancelPress}
            >
              {t("gym.memberships.cancel")}
            </Button>
          )}
          {requests}
          {empty && (
            <EmptyState
              className="self-stretch max-md:hidden"
              title={t("gym.memberships.allPaid")}
            />
          )}
          <>
            {!empty && (
              <QueueGroup
                className="self-stretch max-md:hidden"
                tone="attention"
                hasNote={false}
                label={t("gym.memberships.group.paymentFailed")}
                rows={workRows.map((workRow) => (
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
                count={count}
              />
            )}
            {!end && (
              <QueueGroup
                className="self-stretch md:hidden"
                tone="attention"
                hasNote={false}
                label={t("gym.memberships.group.paymentFailed")}
                rows={workRows.map((workRow) => (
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
                count={count}
              />
            )}
          </>
          <>
            {!empty && (
              <QueueGroup
                className="self-stretch max-md:hidden"
                tone="plain"
                hasNote={false}
                label={t("gym.memberships.group.waitingToJoin")}
                rows={workRows2.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    state="default"
                    divider={false}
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
                count={count2}
              />
            )}
            {!end && (
              <QueueGroup
                className="self-stretch md:hidden"
                tone="plain"
                hasNote={false}
                label={t("gym.memberships.group.waitingToJoin")}
                rows={workRows2.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    state="default"
                    divider={false}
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
                count={count2}
              />
            )}
          </>
          <>
            {!empty && (
              <QueueGroup
                className="self-stretch max-md:hidden"
                tone="plain"
                hasNote={false}
                label={t("gym.memberships.group.leaving")}
                rows={workRows3.map((workRow) => (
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
                count={count3}
              />
            )}
            {!end && (
              <QueueGroup
                className="self-stretch md:hidden"
                tone="plain"
                hasNote={false}
                label={t("gym.memberships.group.leaving")}
                rows={workRows3.map((workRow) => (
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
                count={count3}
              />
            )}
          </>
          <>
            {!empty && (
              <QueueGroup
                className="self-stretch max-md:hidden"
                tone="plain"
                hasNote={false}
                label={t("gym.memberships.group.paused")}
                rows={workRows4.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    state="default"
                    divider={false}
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
                count={count4}
              />
            )}
            {!end && (
              <QueueGroup
                className="self-stretch md:hidden"
                tone="plain"
                hasNote={false}
                label={t("gym.memberships.group.paused")}
                rows={workRows4.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    state="default"
                    divider={false}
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
                count={count4}
              />
            )}
          </>
        </div>
      </div>
      {((!empty && pause && !pauseTooLong && !signUp && !end) ||
        (!empty && !pause && pauseTooLong && !signUp && !end) ||
        (!empty && !pause && !pauseTooLong && signUp && !end) ||
        (!empty && !pause && !pauseTooLong && !signUp && end)) && (
        <>
          {pause && (
            <AtWidth phone={false}>
              <Sheet open onOpenChange={sheetOnOpenChange}>
                <SheetContent side="right" size="default" showCloseButton>
                  <SheetHeader>
                    <SheetTitle>{t("gym.memberships.pauseMember", { name })}</SheetTitle>
                    <SheetDescription>{summary}</SheetDescription>
                  </SheetHeader>
                  <SheetBody>
                    {
                      <>
                        <PanelGroup
                          className="self-stretch"
                          content={
                            <Input
                              className="h-9 self-stretch"
                              defaultValue={formatDay(value, { weekday: "short", year: false })}
                              {...inputInput}
                            />
                          }
                          label={t("gym.memberships.from")}
                        />
                        <PanelGroup
                          className="self-stretch"
                          content={
                            <Input
                              className="h-9 self-stretch"
                              defaultValue={formatDay(value2, { weekday: "short", year: false })}
                              {...inputInput2}
                            />
                          }
                          label={t("gym.memberships.back")}
                        />
                        <PanelGroup
                          className="self-stretch"
                          content={
                            <Textarea
                              className="h-16 self-stretch"
                              defaultValue={reason}
                              {...reasonTextarea}
                            />
                          }
                          label={t("gym.memberships.reason")}
                        />
                        <DetailItem
                          className="self-stretch"
                          label={t("gym.memberships.paymentsWhilePaused")}
                          value={value3}
                        />
                        <DetailItem
                          className="self-stretch"
                          label={t("gym.memberships.nextPayment")}
                          value={value4}
                        />
                        <DetailItem
                          className="self-stretch"
                          label={t("gym.memberships.bookingsInThatTime")}
                          value={value5}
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
                          {...pauseForPress}
                        >
                          {t("gym.memberships.pauseFor", { weeks })}
                        </Button>
                        <Button
                          className="h-9 self-stretch w-auto"
                          variant="outline"
                          size="default"
                          {...cancelPress}
                        >
                          {t("gym.memberships.cancel")}
                        </Button>
                      </>
                    }
                  </SheetFooter>
                </SheetContent>
              </Sheet>
            </AtWidth>
          )}
          {pauseTooLong && (
            <AtWidth phone={false}>
              <Sheet open onOpenChange={sheetOnOpenChange}>
                <SheetContent side="right" size="default" showCloseButton>
                  <SheetHeader>
                    <SheetTitle>{t("gym.memberships.pauseMember", { name })}</SheetTitle>
                    <SheetDescription>{summary}</SheetDescription>
                  </SheetHeader>
                  <SheetBody>
                    {
                      <>
                        <PanelGroup
                          className="self-stretch"
                          content={
                            <Input
                              className="h-9 self-stretch"
                              defaultValue={formatDay(value, { weekday: "short", year: false })}
                              {...inputInput}
                            />
                          }
                          label={t("gym.memberships.from")}
                        />
                        <PanelGroup
                          className="self-stretch"
                          content={
                            <Input
                              className="h-9 self-stretch"
                              defaultValue={formatDay(value2, { weekday: "short", year: false })}
                              aria-invalid
                              {...inputInput2}
                            />
                          }
                          label={t("gym.memberships.back")}
                        />
                        <FieldError className="self-stretch">
                          {t("gym.memberships.pauseTooLong", {
                            weeks,
                            day: formatDay(day, { weekday: "short", year: false }),
                          })}
                        </FieldError>
                        <PanelGroup
                          className="self-stretch"
                          content={
                            <Textarea
                              className="h-16 self-stretch"
                              defaultValue={reason}
                              {...reasonTextarea}
                            />
                          }
                          label={t("gym.memberships.reason")}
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
                          disabled
                          {...pausePress}
                        >
                          {t("gym.memberships.pause")}
                        </Button>
                        <Button
                          className="h-9 self-stretch w-auto"
                          variant="outline"
                          size="default"
                          {...cancelPress}
                        >
                          {t("gym.memberships.cancel")}
                        </Button>
                      </>
                    }
                  </SheetFooter>
                </SheetContent>
              </Sheet>
            </AtWidth>
          )}
          {signUp && (
            <AtWidth phone={false}>
              <Sheet open onOpenChange={sheetOnOpenChange}>
                <SheetContent side="right" size="default" showCloseButton>
                  <SheetHeader>
                    <SheetTitle>{t("gym.memberships.signSomeoneUp")}</SheetTitle>
                    <SheetDescription></SheetDescription>
                  </SheetHeader>
                  <SheetBody>
                    {
                      <>
                        <Input
                          className="h-9 self-stretch"
                          defaultValue={person}
                          {...personInput}
                        />
                        <RadioGroup
                          className="self-stretch w-auto"
                          value={radioGroupValue2}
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
                        <MoneyLine
                          className="self-stretch"
                          kind="line"
                          amount={formatMinor(amount, currency)}
                          hasDetail={false}
                          what={t("gym.memberships.firstPayment")}
                        />
                        <MoneyLine
                          className="self-stretch"
                          kind="line"
                          amount={formatMinor(amount2, currency)}
                          hasDetail={false}
                          what={t("gym.memberships.thenEvery", { weekday })}
                        />
                      </>
                    }
                  </SheetBody>
                  <SheetFooter>
                    {
                      <Button
                        className="h-9 self-stretch w-auto"
                        variant="default"
                        size="default"
                        {...sendLinkToPress}
                      >
                        {t("gym.memberships.sendLinkTo", { email })}
                      </Button>
                    }
                  </SheetFooter>
                </SheetContent>
              </Sheet>
            </AtWidth>
          )}
          {end && (
            <AtWidth phone={false}>
              <Sheet open onOpenChange={sheetOnOpenChange}>
                <SheetContent side="right" size="default" showCloseButton>
                  <SheetHeader>
                    <SheetTitle>{t("gym.memberships.endMembershipOf", { name: name3 })}</SheetTitle>
                    <SheetDescription>{summary}</SheetDescription>
                  </SheetHeader>
                  <SheetBody>
                    {
                      <>
                        <RadioGroup
                          className="self-stretch w-auto"
                          value={radioGroupValue2}
                          onValueChange={radioGroupOnValueChange}
                          {...radioGroupRadioGroup}
                        >
                          {
                            <>
                              <OptionCard
                                className="self-stretch"
                                control="radio"
                                kind="chosen"
                                line={line7}
                                title={t("gym.memberships.afterNotice", { weeks })}
                                value={value3}
                              />
                              <OptionCard
                                className="self-stretch"
                                control="radio"
                                kind="open"
                                line={t("gym.memberships.endBookingsCancelled", {
                                  name,
                                  count: count5,
                                })}
                                title={title11}
                                value={value}
                              />
                            </>
                          }
                        </RadioGroup>
                        <DetailItem
                          className="self-stretch"
                          label={t("gym.memberships.noticeGiven")}
                          value={value4}
                        />
                        <DetailItem
                          className="self-stretch"
                          label={t("gym.memberships.canChangeMindUntil", { name: name2 })}
                          value={formatDay(value2, { weekday: "short", year: false })}
                        />
                      </>
                    }
                  </SheetBody>
                  <SheetFooter>
                    {
                      <>
                        <Button
                          className="h-9 self-stretch w-auto"
                          variant="destructive"
                          size="default"
                          {...endOnPress}
                        >
                          {t("gym.memberships.endOn", {
                            day: formatDay(day, { weekday: "short", year: false }),
                          })}
                        </Button>
                        <Button
                          className="h-9 self-stretch w-auto"
                          variant="outline"
                          size="default"
                          {...cancelPress}
                        >
                          {t("gym.memberships.cancel")}
                        </Button>
                      </>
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

// The queue (stage 96 step 9), for the staff who look after them. A payment failing or waiting for
// the member's bank, a first payment not made, a membership set to end, one paused: the host's
// subscriptions, grouped, under the members who asked to leave (stage 161) or to pause (stage 162)
// and wait for an answer. The opened item (a failed payment's sheet) and signing someone up wait
// for their design fixes (the spec's Status); the pause sheet is the view's, opened from the item.
import type { MembershipsHooks } from "@composable-os/pack-memberships/client";
import { LeaveRequests } from "./leave-requests.tsx";
import { PauseRequests } from "./pause-requests.tsx";
import { queueGroups } from "./queue-rows.ts";

/** The queue, from the subscriptions that need someone and their holders' names. */
export function MembershipsQueue({
  memberships,
}: {
  memberships: Pick<
    MembershipsHooks,
    | "useMembershipsQueue"
    | "usePeopleNames"
    | "useLeavingRequests"
    | "useLeavingAnswer"
    | "useProofs"
    | "usePauseAsks"
    | "usePauseAnswer"
    | "usePausing"
  >;
}) {
  const list = memberships.useMembershipsQueue();
  const subs = list.data?.items ?? [];
  const people = memberships.usePeopleNames(
    subs.flatMap((s) => s.holderPersonId ?? s.payerPersonId ?? []),
  );
  // Refused to staff who do not manage subscriptions: they see the rest of the queue.
  const asked = memberships.useLeavingRequests();
  const requests = asked.data?.items ?? [];
  const askedToPause = memberships.usePauseAsks();
  const pauses = askedToPause.data?.items ?? [];
  if (list.isPending) return null;
  if (list.error || !list.data)
    return <FieldError>{t("gym.memberships.queue.notLoaded")}</FieldError>;
  const names = new Map((people.data?.items ?? []).map((p) => [p.id, p.displayName ?? ""]));
  const groups = queueGroups(subs, names);
  const empty =
    !requests.length && !pauses.length && !Object.values(groups).some((rows) => rows.length);
  return (
    <MembershipsQueueView
      empty={empty}
      requests={
        <>
          <LeaveRequests
            memberships={memberships}
            requests={requests}
            onAnswered={() => {
              void asked.refetch?.();
              void list.refetch?.();
            }}
          />
          <PauseRequests
            memberships={memberships}
            requests={pauses}
            onAnswered={() => {
              void askedToPause.refetch?.();
              void list.refetch?.();
            }}
          />
        </>
      }
      // Signing someone up opens its sheet once the plan cards can be chosen (the Status).
      signSomeoneUpPress={{ disabled: true }}
      buttonPress={{ disabled: true, "aria-label": t("gym.memberships.signSomeoneUp") }}
      workRows={groups.failed}
      count={groups.failed.length}
      workRows2={groups.waiting}
      count2={groups.waiting.length}
      workRows3={groups.leaving}
      count3={groups.leaving.length}
      workRows4={groups.paused}
      count4={groups.paused.length}
      value=""
      value2=""
      value3=""
      value4=""
      value5=""
      summary=""
      reason=""
      weeks={0}
      name=""
      day=""
      // Not built yet: signing someone up and ending a membership, each a sheet of its own (the
      // Status); their states are drawn by the frames only.
      person=""
      line7=""
      optionCards={[]}
      amount={0}
      currency=""
      amount2={0}
      weekday=""
      email=""
      count5={0}
      title11=""
      name2=""
      name3=""
      name4=""
    />
  );
}
