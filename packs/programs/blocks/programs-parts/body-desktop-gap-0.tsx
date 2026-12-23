import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface BodyDesktopGap0Props extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function BodyDesktopGap0({ content, className, ...props }: BodyDesktopGap0Props) {
  return (
    <div className={cn("flex flex-col items-start overflow-hidden", className)} {...props}>
      <div className="flex flex-col px-6 pt-4 pb-8 items-start self-stretch">{content}</div>
    </div>
  );
}
