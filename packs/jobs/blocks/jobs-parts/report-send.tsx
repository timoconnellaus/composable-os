import { t } from "@composable-os/pack-jobs/messages";
import type { ComponentProps } from "react";
import { Button } from "../ui-button/button.tsx";
import { DetailItem } from "../ui-record/record.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface ReportSendProps extends Omit<ComponentProps<"div">, "children"> {
  emailTo: string;
  name: string;
  className?: string;
}

export function ReportSend({ emailTo, name, className, ...props }: ReportSendProps) {
  return (
    <div className={cn("flex flex-col gap-3 items-start", className)} {...props}>
      <DetailItem
        className="self-stretch"
        label={t("trade.jobReport.detail.emailTo")}
        value={emailTo}
      />
      <Button className="h-11 self-stretch" variant="default" size="default">
        {t("trade.jobReport.send", { name })}
      </Button>
    </div>
  );
}
