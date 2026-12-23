import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface WebsitePageProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function WebsitePage({ content, breakpoint, className, ...props }: WebsitePageProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex flex-col desk:px-40 desk:pt-8 desk:pb-12 items-start overflow-hidden phone:px-4 phone:pt-5 phone:pb-8",
        className,
      )}
      {...props}
    >
      <div className="flex flex-col gap-6 items-start self-stretch overflow-hidden">{content}</div>
    </div>
  );
}
