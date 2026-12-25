import { formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-memberships/messages";
import { AtWidth } from "@composable-os/ui/components/at-width";
import { Button } from "@composable-os/ui/components/button";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { DetailItem } from "@composable-os/ui/components/record";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import type { ComponentProps } from "react";

export interface FailedPaymentViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
}

export interface FailedPaymentViewWorkRow2 {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface FailedPaymentViewProps {
  signSomeoneUpPress?: Partial<ComponentProps<typeof Button>>;
  fact1: string;
  fact2: string;
  line: string;
  personName: string;
  fact12: string;
  fact22: string;
  line2: string;
  title: string;
  count: number;
  workRows: FailedPaymentViewWorkRow[];
  count2: number;
  workRows2: FailedPaymentViewWorkRow2[];
  count3: number;
  workRows3: FailedPaymentViewWorkRow[];
  count4: number;
  value: string;
  value2: string;
  value3: string;
  value4: string;
  value5: string;
  summary: string;
  name: string;
  textLinkToChangeCardPress?: Partial<ComponentProps<typeof Button>>;
  name2: string;
  endMembershipOfPress?: Partial<ComponentProps<typeof Button>>;
  personName2: string;
  title6: string;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
  sheetOnOpenChange?: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function FailedPaymentView({
  signSomeoneUpPress,
  fact1,
  fact2,
  line,
  personName,
  fact12,
  fact22,
  line2,
  title,
  count,
  workRows,
  count2,
  workRows2,
  count3,
  workRows3,
  count4,
  value,
  value2,
  value3,
  value4,
  value5,
  summary,
  name,
  textLinkToChangeCardPress,
  name2,
  endMembershipOfPress,
  personName2,
  title6,
  pageHeaderHref,
  sheetOnOpenChange,
}: FailedPaymentViewProps) {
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
        <PageHeader
          className="self-stretch md:hidden"
          title={title6}
          description={summary}
          count={false}
          back={
            <PageBack href={pageHeaderHref}>
              <PageBackMark />
              {t("gym.memberships.title")}
            </PageBack>
          }
        />
      </>
      <div className="flex flex-col items-start self-stretch overflow-hidden">
        <div className="flex flex-col gap-4 md:px-6 md:pt-4 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-3 max-md:pb-6">
          <DetailItem
            className="self-stretch md:hidden"
            label={t("gym.memberships.payment")}
            value={value}
          />
          <DetailItem
            className="self-stretch md:hidden"
            label={t("gym.memberships.nextTry")}
            value={formatDay(value2, { weekday: "short", year: false })}
          />
          <DetailItem
            className="self-stretch md:hidden"
            label={t("gym.memberships.comesInUntil")}
            value={value3}
          />
          <DetailItem
            className="self-stretch md:hidden"
            label={t("gym.memberships.card")}
            value={value4}
          />
          <DetailItem
            className="self-stretch md:hidden"
            label={t("gym.memberships.paidBeforeThis")}
            value={value5}
          />
          <Button
            className="h-11 self-stretch min-w-11 w-auto md:hidden"
            variant="default"
            size="touch"
            {...textLinkToChangeCardPress}
          >
            {t("gym.memberships.textLinkToChangeCard", { name })}
          </Button>
          <Button
            className="h-11 self-stretch min-w-11 w-auto md:hidden"
            variant="outline"
            size="touch"
            {...endMembershipOfPress}
          >
            {t("gym.memberships.endMembershipOf", { name: name2 })}
          </Button>
          <QueueGroup
            className="self-stretch max-md:hidden"
            tone="attention"
            hasNote={false}
            label={t("gym.memberships.group.paymentFailed")}
            rows={
              <>
                <WorkRow
                  className="self-stretch"
                  state="default"
                  divider={false}
                  fact1={fact1}
                  fact2={fact2}
                  hasAction={false}
                  hasAttention={false}
                  hasFact1
                  hasFact2
                  hasFact3={false}
                  hasLine
                  hasName={false}
                  line={line}
                  strongFact2={false}
                  title={personName}
                />
                <WorkRow
                  className="self-stretch"
                  state="default"
                  divider
                  fact1={fact12}
                  fact2={fact22}
                  hasAction={false}
                  hasAttention={false}
                  hasFact1
                  hasFact2
                  hasFact3={false}
                  hasLine
                  hasName={false}
                  line={line2}
                  strongFact2={false}
                  title={title}
                />
              </>
            }
            count={count}
          />
          <QueueGroup
            className="self-stretch max-md:hidden"
            tone="plain"
            hasNote={false}
            label={t("gym.memberships.group.waitingToJoin")}
            rows={workRows.map((workRow) => (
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
          <QueueGroup
            className="self-stretch max-md:hidden"
            tone="plain"
            hasNote={false}
            label={t("gym.memberships.group.leaving")}
            rows={workRows2.map((workRow) => (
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
          <QueueGroup
            className="self-stretch max-md:hidden"
            tone="plain"
            hasNote={false}
            label={t("gym.memberships.group.paused")}
            rows={workRows3.map((workRow) => (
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
        </div>
      </div>
      <AtWidth phone={false}>
        <Sheet open onOpenChange={sheetOnOpenChange}>
          <SheetContent side="right" size="default" showCloseButton>
            <SheetHeader>
              <SheetTitle>{personName2}</SheetTitle>
              <SheetDescription>{summary}</SheetDescription>
            </SheetHeader>
            <SheetBody>
              {
                <>
                  <DetailItem
                    className="self-stretch"
                    label={t("gym.memberships.payment")}
                    value={value}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={t("gym.memberships.nextTry")}
                    value={formatDay(value2, { weekday: "short", year: false })}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={t("gym.memberships.comesInUntil")}
                    value={value3}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={t("gym.memberships.card")}
                    value={value4}
                  />
                  <DetailItem
                    className="self-stretch"
                    label={t("gym.memberships.paidBeforeThis")}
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
                    {...textLinkToChangeCardPress}
                  >
                    {t("gym.memberships.textLinkToChangeCard", { name })}
                  </Button>
                  <Button
                    className="h-9 self-stretch w-auto"
                    variant="outline"
                    size="default"
                    {...endMembershipOfPress}
                  >
                    {t("gym.memberships.endMembershipOf", { name: name2 })}
                  </Button>
                </>
              }
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </AtWidth>
    </div>
  );
}
