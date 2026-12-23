import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface ReportFactsPhoneProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function ReportFactsPhone({ content, className, ...props }: ReportFactsPhoneProps) {
  return (
    <div className={cn("flex flex-col items-start w-fit overflow-hidden", className)} {...props}>
      <div className="flex flex-col gap-3 items-start">{content}</div>
    </div>
  );
}
