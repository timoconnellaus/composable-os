import { Pressable, type PressProps } from "../ui-pressable/pressable.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface ProgramLinePhoneProps {
  tone?: "plain" | "strong";
  rootPress?: PressProps;
  title: string;
  who: string;
  state: string;
  className?: string;
}

export function ProgramLinePhone({
  tone = "plain",
  rootPress,
  title,
  who,
  state,
  className,
}: ProgramLinePhoneProps) {
  return (
    <Pressable
      className={cn("flex flex-col gap-0.5 py-3 items-start border-b border-border", className)}
      press={rootPress}
    >
      <span className="self-stretch text-sm font-medium text-foreground">{title}</span>
      <span className="self-stretch text-[13px] leading-4.5 text-muted-foreground">{who}</span>
      <span
        className={cn(
          "self-stretch text-[13px] leading-4.5",
          tone === "plain" && "text-muted-foreground",
          tone === "strong" && "font-medium text-foreground",
        )}
      >
        {state}
      </span>
    </Pressable>
  );
}
