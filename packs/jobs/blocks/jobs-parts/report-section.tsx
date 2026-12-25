import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface ReportSectionProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function ReportSection({ content, className, ...props }: ReportSectionProps) {
  return (
    <div className={cn("flex flex-col items-start w-fit overflow-hidden", className)} {...props}>
      <div className="flex flex-col gap-1.5 items-start">{content}</div>
    </div>
  );
}
