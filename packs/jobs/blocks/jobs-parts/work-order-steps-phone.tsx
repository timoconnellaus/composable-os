import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface WorkOrderStepsPhoneProps
  extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function WorkOrderStepsPhone({ content, className, ...props }: WorkOrderStepsPhoneProps) {
  return (
    <div className={cn("flex flex-col items-start w-fit overflow-hidden", className)} {...props}>
      <div className="flex gap-1.5 items-start">{content}</div>
    </div>
  );
}
