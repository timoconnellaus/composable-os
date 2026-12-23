import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface BodyDesktopEmptyGap16Props
  extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function BodyDesktopEmptyGap16({
  content,
  className,
  ...props
}: BodyDesktopEmptyGap16Props) {
  return (
    <div className={cn("flex flex-col items-start overflow-hidden", className)} {...props}>
      <div className="flex flex-col gap-4 px-6 py-12 items-center self-stretch">{content}</div>
    </div>
  );
}
