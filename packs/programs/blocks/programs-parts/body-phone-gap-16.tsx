import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface BodyPhoneGap16Props extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function BodyPhoneGap16({ content, className, ...props }: BodyPhoneGap16Props) {
  return (
    <div className={cn("flex flex-col items-start overflow-hidden", className)} {...props}>
      <div className="flex flex-col gap-4 px-4 pt-3 pb-6 items-start self-stretch">{content}</div>
    </div>
  );
}
