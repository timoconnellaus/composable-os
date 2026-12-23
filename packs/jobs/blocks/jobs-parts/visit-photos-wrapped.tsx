import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface VisitPhotosWrappedProps
  extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function VisitPhotosWrapped({ content, className, ...props }: VisitPhotosWrappedProps) {
  return (
    <div className={cn("flex flex-col items-start w-fit overflow-hidden", className)} {...props}>
      <div className="flex flex-wrap gap-4 items-start">{content}</div>
    </div>
  );
}
