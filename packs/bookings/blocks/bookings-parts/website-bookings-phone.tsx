import { t } from "@composable-os/pack-bookings/messages";
import type { ComponentProps } from "react";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { QueueGroup, RowAction, WorkRow } from "../ui-queue/queue.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface WebsiteBookingsPhoneProps
  extends Omit<ComponentProps<"div">, "children" | "title"> {
  summary?: string;
  day: string;
  label: string;
  lengthAndCoach?: string;
  status?: string;
  title: string;
  count: number;
  className?: string;
}

export function WebsiteBookingsPhone({
  summary,
  day,
  label,
  lengthAndCoach,
  status,
  title,
  count,
  className,
  ...props
}: WebsiteBookingsPhoneProps) {
  return (
    <div
      className={cn("flex flex-col gap-6 px-4 pt-5 pb-8 items-start overflow-hidden", className)}
      {...props}
    >
      <PageHeader
        className="self-stretch"
        title={t("gym.website.myBookings")}
        description={summary}
        count={false}
      />
      <QueueGroup
        className="self-stretch"
        tone="plain"
        hasNote={false}
        label={day}
        rows={
          <WorkRow
            className="self-stretch"
            state="default"
            action={<RowAction className="self-stretch" touch state="ready" label={label} />}
            divider={false}
            fact1={lengthAndCoach}
            fact2={status}
            hasAction
            hasAttention={false}
            hasFact1
            hasFact2={false}
            hasFact3={false}
            hasLine={false}
            hasName={false}
            strongFact2
            title={title}
          />
        }
        count={count}
      />
      <QueueGroup
        className="self-stretch"
        tone="plain"
        hasNote={false}
        label={day}
        rows={
          <>
            <WorkRow
              className="self-stretch"
              state="default"
              action={<RowAction className="self-stretch" touch state="ready" label={label} />}
              divider={false}
              fact1={lengthAndCoach}
              fact2={status}
              hasAction
              hasAttention={false}
              hasFact1
              hasFact2={false}
              hasFact3={false}
              hasLine={false}
              hasName={false}
              strongFact2
              title={title}
            />
            <WorkRow
              className="self-stretch"
              state="default"
              action={<RowAction className="self-stretch" touch state="ready" label={label} />}
              divider
              fact1={lengthAndCoach}
              fact2={status}
              hasAction
              hasAttention={false}
              hasFact1
              hasFact2={false}
              hasFact3={false}
              hasLine={false}
              hasName={false}
              strongFact2
              title={title}
            />
          </>
        }
        count={count}
      />
    </div>
  );
}
