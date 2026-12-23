import type { ComponentProps } from "react";
import { Input } from "../ui-input/input.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface AddingRowProps extends Omit<ComponentProps<"div">, "children"> {
  code: string;
  query: string;
  inputPress?: Partial<ComponentProps<typeof Input>>;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function AddingRow({
  code,
  query,
  inputPress,
  breakpoint,
  className,
  ...props
}: AddingRowProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn("flex desk:gap-3 py-2 items-center phone:gap-2", className)}
      {...props}
    >
      <span className="desk:w-8.5 shrink-0 text-[13px] leading-4.5 font-medium tabular-nums text-muted-foreground phone:w-6.5">
        {code}
      </span>
      <>
        <Input className="w-105 shrink-0 h-9 phone:hidden" defaultValue={query} {...inputPress} />
        <Input className="min-w-0 flex-1 h-11 desk:hidden" defaultValue={query} {...inputPress} />
      </>
    </div>
  );
}
