import { t } from "@composable-os/pack-jobs/messages";
import type { ComponentProps } from "react";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface VisitsToArrangePhoneProps
  extends Omit<ComponentProps<"div">, "children" | "title"> {
  fact3?: string;
  line?: string;
  title: string;
  count: number;
  className?: string;
}

export function VisitsToArrangePhone({
  fact3,
  line,
  title,
  count,
  className,
  ...props
}: VisitsToArrangePhoneProps) {
  return (
    <div className={cn("flex flex-col gap-5 px-4 pt-4 pb-6 items-start", className)} {...props}>
      <QueueGroup
        className="self-stretch"
        tone="plain"
        hasNote={false}
        label={t("trade.arrangeAccess.group.notContacted")}
        rows={
          <>
            <WorkRow
              className="self-stretch"
              state="default"
              divider={false}
              fact3={fact3}
              hasAction={false}
              hasAttention={false}
              hasFact1={false}
              hasFact2={false}
              hasFact3
              hasLine
              hasName={false}
              line={line}
              strongFact2={false}
              title={title}
            />
            <WorkRow
              className="self-stretch"
              state="default"
              divider
              fact3={fact3}
              hasAction={false}
              hasAttention={false}
              hasFact1={false}
              hasFact2={false}
              hasFact3
              hasLine
              hasName={false}
              line={line}
              strongFact2={false}
              title={title}
            />
            <WorkRow
              className="self-stretch"
              state="default"
              divider
              fact3={fact3}
              hasAction={false}
              hasAttention={false}
              hasFact1={false}
              hasFact2={false}
              hasFact3
              hasLine
              hasName={false}
              line={line}
              strongFact2={false}
              title={title}
            />
            <WorkRow
              className="self-stretch"
              state="default"
              divider
              fact3={fact3}
              hasAction={false}
              hasAttention={false}
              hasFact1={false}
              hasFact2={false}
              hasFact3
              hasLine
              hasName={false}
              line={line}
              strongFact2={false}
              title={title}
            />
          </>
        }
        count={count}
      />
    </div>
  );
}
