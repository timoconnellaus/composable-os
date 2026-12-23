import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface BodyPhoneGap12Props extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function BodyPhoneGap12({ content, className, ...props }: BodyPhoneGap12Props) {
  return (
    <div className={cn("flex flex-col items-start overflow-hidden", className)} {...props}>
      <div className="flex flex-col gap-3 px-4 pt-3 pb-6 items-start self-stretch">{content}</div>
    </div>
  );
}
