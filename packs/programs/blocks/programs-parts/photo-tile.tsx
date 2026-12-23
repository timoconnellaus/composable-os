import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface PhotoTileProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function PhotoTile({ content, className, ...props }: PhotoTileProps) {
  return (
    <div className={cn("flex flex-col gap-2 items-start overflow-hidden", className)} {...props}>
      <div className="flex flex-col gap-2 items-start self-stretch overflow-hidden">{content}</div>
    </div>
  );
}
