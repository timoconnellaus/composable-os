import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface PhotoRowProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function PhotoRow({ content, className, ...props }: PhotoRowProps) {
  return (
    <div className={cn("flex gap-4 items-start overflow-hidden", className)} {...props}>
      <div className="flex gap-4 items-start min-w-0 flex-1 overflow-hidden">{content}</div>
    </div>
  );
}
