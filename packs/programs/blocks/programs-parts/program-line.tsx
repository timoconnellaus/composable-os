import { Pressable, type PressProps } from "../ui-pressable/pressable.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface ProgramLineProps {
  tone?: "plain" | "strong";
  rootPress?: PressProps;
  title: string;
  types?: string;
  length?: string;
  who: string;
  state: string;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function ProgramLine({
  tone = "plain",
  rootPress,
  title,
  types,
  length,
  who,
  state,
  breakpoint,
  className,
}: ProgramLineProps) {
  return (
    <Pressable
      data-breakpoint={breakpoint}
      className={cn(
        "flex desk:gap-4 desk:px-3 desk:py-3.5 desk:items-center border-b border-border phone:flex-col phone:gap-0.5 phone:py-3 phone:items-start",
        className,
      )}
      press={rootPress}
    >
      <span className="self-stretch text-sm font-medium text-foreground desk:hidden">{title}</span>
      <span className="flex flex-col gap-0.5 items-start w-95 shrink-0 phone:hidden">
        <span className="self-stretch text-sm font-medium text-foreground">{title}</span>
        <span className="self-stretch text-[13px] leading-4.5 text-muted-foreground">{types}</span>
      </span>
      <span className="w-57.5 shrink-0 text-[13px] leading-4.5 text-muted-foreground phone:hidden">
        {length}
      </span>
      <span className="desk:min-w-0 desk:flex-1 text-[13px] leading-4.5 desk:text-foreground phone:self-stretch phone:text-muted-foreground">
        {who}
      </span>
      <span
        className={cn(
          "desk:shrink-0 text-[13px] leading-4.5 desk:text-right phone:self-stretch",
          tone === "plain" && "text-muted-foreground",
          tone === "strong" && "font-medium text-foreground",
        )}
      >
        {state}
      </span>
    </Pressable>
  );
}
