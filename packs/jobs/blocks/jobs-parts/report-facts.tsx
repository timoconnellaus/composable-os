import { t } from "@composable-os/pack-jobs/messages";
import type { ComponentProps } from "react";
import { DetailItem } from "../ui-record/record.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface ReportFactsProps extends Omit<ComponentProps<"div">, "children" | "property"> {
  property: string;
  yourWorkOrder: string;
  visit: string;
  className?: string;
}

export function ReportFacts({
  property,
  yourWorkOrder,
  visit,
  className,
  ...props
}: ReportFactsProps) {
  return (
    <div className={cn("flex gap-6 items-start", className)} {...props}>
      <DetailItem
        className="min-w-0 flex-1"
        label={t("trade.jobReport.paper.property")}
        value={property}
      />
      <DetailItem
        className="min-w-0 flex-1"
        label={t("trade.jobReport.paper.yourWorkOrder")}
        value={yourWorkOrder}
      />
      <DetailItem
        className="min-w-0 flex-1"
        label={t("trade.jobReport.paper.visit")}
        value={visit}
      />
    </div>
  );
}
