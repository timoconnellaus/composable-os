import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface SheetFootProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function SheetFoot({ content, className, ...props }: SheetFootProps) {
  return (
    <div className={cn("flex flex-col items-start w-fit overflow-hidden", className)} {...props}>
      <div className="flex flex-col gap-4 px-4 pb-6 items-start">{content}</div>
    </div>
  );
}
