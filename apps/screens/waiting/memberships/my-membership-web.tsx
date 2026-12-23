import { formatDay, formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-memberships/messages";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { DetailItem } from "@composable-os/ui/components/record";
import { CircleAlertIcon } from "lucide-react";
import type { ComponentProps } from "react";

export interface MyMembershipWebViewWorkRow {
  id: string;
  fact1: number;
  status: string;
  title: string;
  divider: boolean;
}

export interface MyMembershipWebViewWorkRow2 {
  id: string;
  fact1: number;
  fact2: string;
  title: string;
  divider: boolean;
}

export interface MyMembershipWebViewWorkRow3 {
  id: string;
  attention?: string;
  fact1: number;
  title: string;
  fact2?: string;
  divider: boolean;
  hasAttention: boolean;
  hasFact2: boolean;
}

export interface MyMembershipWebViewProps {
  failed?: boolean;
  pausePress?: Partial<ComponentProps<typeof Button>>;
  cancelMembershipPress?: Partial<ComponentProps<typeof Button>>;
  summary: string;
  membershipName: string;
  value: string;
  value2: string;
  value3: string;
  currency: string;
  workRows: MyMembershipWebViewWorkRow[];
  count: number;
  workRows2: MyMembershipWebViewWorkRow2[];
  amount: number;
  retryOn: string;
  until: string;
  changeMyCardPress?: Partial<ComponentProps<typeof Button>>;
  workRows3: MyMembershipWebViewWorkRow3[];
}

export function MyMembershipWebView({
  failed = false,
  pausePress,
  cancelMembershipPress,
  summary,
  membershipName,
  value,
  value2,
  value3,
  currency,
  workRows,
  count,
  workRows2,
  amount,
  retryOn,
  until,
  changeMyCardPress,
  workRows3,
}: MyMembershipWebViewProps) {
  return (
    <div className="flex flex-col md:px-40 md:pt-8 md:pb-12 items-start overflow-hidden max-md:px-4 max-md:pt-5 max-md:pb-8">
      <div className="flex flex-col gap-6 items-start self-stretch overflow-hidden">
        <>
          <PageHeader
            className="self-stretch max-md:hidden"
            title={membershipName}
            description={summary}
            count={false}
            actions={
              <>
                <Button className="h-9" variant="outline" size="default" {...pausePress}>
                  {t("gym.memberships.pause")}
                </Button>
                <Button className="h-9" variant="outline" size="default" {...cancelMembershipPress}>
                  {t("gym.memberships.cancelMembership")}
                </Button>
              </>
            }
          />
          <PageHeader
            className="self-stretch md:hidden"
            title={membershipName}
            description={summary}
            count={false}
          />
        </>
        {failed && (
          <Alert className="self-stretch md:hidden" variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>{t("gym.memberships.paymentFailed")}</AlertTitle>
            <AlertDescription>
              {t("gym.memberships.paymentDidNotGoThroughAmount", {
                amount: formatMinor(amount, currency),
                retryOn: formatDay(retryOn, { weekday: "short", year: false }),
                until: formatDay(until, { weekday: "short", year: false }),
              })}
            </AlertDescription>
          </Alert>
        )}
        {!failed && (
          <DetailItem
            className="self-stretch"
            label={t("gym.memberships.nextPayment")}
            value={value}
          />
        )}
        {!failed && (
          <DetailItem className="self-stretch" label={t("gym.memberships.covers")} value={value2} />
        )}
        {!failed && (
          <DetailItem className="self-stretch" label={t("gym.memberships.card")} value={value3} />
        )}
        <>
          <QueueGroup
            className="self-stretch max-md:hidden"
            tone="plain"
            hasNote={false}
            label={t("gym.memberships.payments")}
            rows={workRows.map((workRow) => (
              <WorkRow
                key={workRow.id}
                className="self-stretch"
                state="default"
                divider={workRow.divider}
                fact1={formatMinor(workRow.fact1, currency)}
                fact2={workRow.status}
                hasAction={false}
                hasAttention={false}
                hasFact1
                hasFact2
                hasFact3={false}
                hasLine={false}
                hasName={false}
                strongFact2={false}
                title={formatDay(workRow.title, { weekday: "short", year: false })}
              />
            ))}
            count={count}
          />
          {!failed && (
            <QueueGroup
              className="self-stretch md:hidden"
              tone="plain"
              hasNote={false}
              label={t("gym.memberships.payments")}
              rows={workRows2.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  divider={workRow.divider}
                  fact1={formatMinor(workRow.fact1, currency)}
                  fact2={workRow.fact2}
                  hasAction={false}
                  hasAttention={false}
                  hasFact1
                  hasFact2
                  hasFact3={false}
                  hasLine={false}
                  hasName={false}
                  strongFact2={false}
                  title={formatDay(workRow.title, { weekday: "short", year: false })}
                />
              ))}
              count={count}
            />
          )}
          {failed && (
            <QueueGroup
              className="self-stretch md:hidden"
              tone="plain"
              hasNote={false}
              label={t("gym.memberships.payments")}
              rows={workRows3.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  attention={workRow.attention}
                  divider={workRow.divider}
                  fact1={formatMinor(workRow.fact1, currency)}
                  fact2={workRow.fact2}
                  hasAction={false}
                  hasAttention={workRow.hasAttention}
                  hasFact1
                  hasFact2={workRow.hasFact2}
                  hasFact3={false}
                  hasLine={false}
                  hasName={false}
                  strongFact2={false}
                  title={formatDay(workRow.title, { weekday: "short", year: false })}
                />
              ))}
              count={count}
            />
          )}
        </>
        <>
          {!failed && (
            <Button
              className="h-11 self-stretch min-w-11 w-auto md:hidden md:hidden"
              variant="outline"
              size="touch"
              {...pausePress}
            >
              {t("gym.memberships.pause")}
            </Button>
          )}
          {failed && (
            <Button
              className="h-11 self-stretch min-w-11 w-auto md:hidden md:hidden"
              variant="default"
              size="touch"
              {...changeMyCardPress}
            >
              {t("gym.memberships.changeMyCard")}
            </Button>
          )}
        </>
        {!failed && (
          <Button
            className="h-11 self-stretch min-w-11 w-auto md:hidden"
            variant="outline"
            size="touch"
            {...cancelMembershipPress}
          >
            {t("gym.memberships.cancelMembership")}
          </Button>
        )}
      </div>
    </div>
  );
}
