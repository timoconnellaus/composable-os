import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface ReportPhotosProps extends Omit<ComponentProps<"div">, "children"> {
  photos?: ReactNode;
  className?: string;
}

export function ReportPhotos({ photos, className, ...props }: ReportPhotosProps) {
  return (
    <div className={cn("flex flex-col gap-3 items-start", className)} {...props}>
      <div className="flex gap-3 items-start self-stretch">{photos}</div>
    </div>
  );
}
