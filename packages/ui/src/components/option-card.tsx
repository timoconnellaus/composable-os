// A choice drawn as a card with a title and a line about it, for one choice of several (a radio
// button) or any number (a tick box).
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { RadioGroupItem } from "@composable-os/ui/components/radio-group";
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps } from "react";

export interface OptionCardProps extends Omit<ComponentProps<"label">, "children" | "title"> {
  control?: "radio" | "check";
  kind?: "open" | "chosen" | "blocked";
  value: string;
  title: string;
  line: string;
  className?: string;
}

export function OptionCard({
  control = "radio",
  kind = "open",
  value,
  title,
  line,
  className,
  ...props
}: OptionCardProps) {
  return (
    <label
      className={cn(
        "flex gap-2.5 px-3 py-2.5 items-start rounded-md",
        kind === "open" && "bg-card",
        kind !== "chosen" && "border border-border",
        kind === "chosen" && "bg-accent border-2 border-foreground",
        kind === "blocked" && "bg-muted/50",
        className,
      )}
      {...props}
    >
      {kind !== "blocked" && (
        <div className="flex flex-col pt-0.5 items-start shrink-0">
          {control === "check" &&
            (kind === "open" ? (
              <Checkbox className="h-4 shrink-0 w-4" />
            ) : (
              <Checkbox className="h-4 shrink-0 w-4" defaultChecked />
            ))}
          {control === "radio" && <RadioGroupItem className="h-4 shrink-0 w-4" value={value} />}
        </div>
      )}
      <div className="flex flex-col gap-px items-start min-w-0 flex-1">
        <span
          className={cn(
            "self-stretch text-sm font-medium",
            kind !== "blocked" && "text-foreground",
            kind === "blocked" && "text-muted-foreground",
          )}
        >
          {title}
        </span>
        <span className="self-stretch text-xs text-muted-foreground">{line}</span>
      </div>
    </label>
  );
}
