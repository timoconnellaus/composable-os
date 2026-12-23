import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface FormRowProps extends Omit<ComponentProps<"div">, "children"> {
  label: string;
  control?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function FormRow({ label, control, breakpoint, className, ...props }: FormRowProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex desk:gap-4.5 desk:py-4 items-start border-t border-border phone:flex-col phone:gap-2 phone:py-3",
        className,
      )}
      {...props}
    >
      <span className="self-stretch text-[13px] leading-4.5 font-medium text-foreground desk:hidden">
        {label}
      </span>
      <div className="flex items-center w-40 shrink-0 h-9 phone:hidden">
        <span className="min-w-0 flex-1 text-[13px] leading-4.5 font-medium text-foreground">
          {label}
        </span>
      </div>
      <div className="flex flex-col gap-2.5 items-start desk:min-w-0 desk:flex-1 phone:self-stretch">
        {control}
      </div>
    </div>
  );
}
