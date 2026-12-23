import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface PageBandProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function PageBand({ content, className, ...props }: PageBandProps) {
  return (
    <div
      className={cn("flex flex-col gap-3 px-6 py-4 items-start border-b border-border", className)}
      {...props}
    >
      <div className="flex flex-col gap-3 items-start self-stretch">{content}</div>
    </div>
  );
}
