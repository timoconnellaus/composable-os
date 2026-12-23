import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface InvoiceLinesProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function InvoiceLines({ content, className, ...props }: InvoiceLinesProps) {
  return (
    <div className={cn("flex flex-col items-start w-fit overflow-hidden", className)} {...props}>
      <div className="flex flex-col items-start">{content}</div>
    </div>
  );
}
