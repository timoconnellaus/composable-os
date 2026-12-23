import { t } from "@composable-os/pack-jobs/messages";
import type { ComponentProps } from "react";
import { PaperHead } from "../ui-paper/paper.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface LetterheadProps extends Omit<ComponentProps<"div">, "children"> {
  from: string;
  fromLines: string;
  number: string;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function Letterhead({
  from,
  fromLines,
  number,
  breakpoint,
  className,
  ...props
}: LetterheadProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn("flex flex-col items-start", className)}
      {...props}
    >
      <PaperHead
        className="self-stretch"
        from={from}
        fromLines={fromLines}
        number={number}
        title={t("trade.invoice.paper.title")}
      />
    </div>
  );
}
