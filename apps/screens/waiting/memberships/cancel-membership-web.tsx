import { formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-memberships/messages";
import { Button } from "@composable-os/ui/components/button";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import { DetailItem } from "@composable-os/ui/components/record";
import type { ComponentProps } from "react";

export interface CancelMembershipWebViewProps {
  membershipName: string;
  weeks: number;
  value: string;
  value2: string;
  value3: string;
  day: string;
  value4: string;
  value5: string;
  cancelMembershipPress?: Partial<ComponentProps<typeof Button>>;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
}

export function CancelMembershipWebView({
  membershipName,
  weeks,
  value,
  value2,
  value3,
  day,
  value4,
  value5,
  cancelMembershipPress,
  pageHeaderHref,
}: CancelMembershipWebViewProps) {
  return (
    <div className="flex flex-col md:px-40 md:pt-8 md:pb-12 items-start overflow-hidden max-md:px-4 max-md:pt-5 max-md:pb-8">
      <div className="flex flex-col gap-6 items-start self-stretch overflow-hidden">
        <PageHeader
          className="self-stretch"
          title={t("gym.memberships.cancelMembership")}
          description={t("gym.memberships.notice", { weeks })}
          count={false}
          back={
            <PageBack href={pageHeaderHref}>
              <PageBackMark />
              {membershipName}
            </PageBack>
          }
        />
        <DetailItem
          className="self-stretch"
          label={t("gym.memberships.noticeStarts")}
          value={value}
        />
        <DetailItem
          className="self-stretch"
          label={t("gym.memberships.lastDay")}
          value={formatDay(value2, { weekday: "short", year: false })}
        />
        <DetailItem
          className="self-stretch"
          label={t("gym.memberships.paymentsUntilThen")}
          value={value3}
        />
        <DetailItem
          className="self-stretch"
          label={t("gym.memberships.bookingsAfter", {
            day: formatDay(day, { weekday: "short", year: false }),
          })}
          value={value4}
        />
        <DetailItem
          className="self-stretch"
          label={t("gym.memberships.youCanChangeMindUntil")}
          value={formatDay(value5, { weekday: "short", year: false })}
        />
        <>
          <Button
            className="h-9 max-md:hidden"
            variant="destructive"
            size="default"
            {...cancelMembershipPress}
          >
            {t("gym.memberships.cancelMembership")}
          </Button>
          <Button
            className="h-11 self-stretch min-w-11 w-auto md:hidden"
            variant="destructive"
            size="touch"
            {...cancelMembershipPress}
          >
            {t("gym.memberships.cancelMembership")}
          </Button>
        </>
      </div>
    </div>
  );
}
