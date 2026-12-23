import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface VisitPhotosProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function VisitPhotos({ content, className, ...props }: VisitPhotosProps) {
  return (
    <div className={cn("flex flex-col items-start w-fit overflow-hidden", className)} {...props}>
      <div className="flex flex-wrap gap-3 items-start">{content}</div>
    </div>
  );
}
