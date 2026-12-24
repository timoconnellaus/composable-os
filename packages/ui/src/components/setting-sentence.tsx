// A setting written as a sentence, with the choice or the switch inside it.
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Switch } from "@composable-os/ui/components/switch";
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface SettingSentenceProps extends Omit<ComponentProps<"div">, "children"> {
  control?: "pick" | "switch";
  before: string;
  value?: string;
  selectTriggerProps?: Partial<ComponentProps<typeof Select>> & {
    [key: `data-${string}`]: string | undefined;
  } & { "aria-label"?: string; "aria-labelledby"?: string };
  hasAfter?: boolean;
  after?: string;
  hasSays?: boolean;
  says?: string;
  checked?: boolean;
  switchProps?: Partial<ComponentProps<typeof Switch>> & {
    [key: `data-${string}`]: string | undefined;
  };
  selectTriggerChildren?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function SettingSentence({
  control = "pick",
  before,
  value,
  selectTriggerProps,
  hasAfter = true,
  after,
  hasSays = false,
  says,
  checked = true,
  switchProps,
  selectTriggerChildren,
  breakpoint,
  className,
  ...props
}: SettingSentenceProps) {
  // The control is named by the sentence it stands in, unless the screen names it.
  const sentence = control === "pick" && hasAfter && after ? `${before} ${after}` : before;
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn("flex flex-col gap-1 py-1 items-start", className)}
      {...props}
    >
      <div
        className={cn(
          "flex items-center self-stretch",
          control === "pick" && "flex-wrap gap-x-2 gap-y-1.5",
          control === "switch" && "gap-3 py-2",
        )}
      >
        {control === "switch" && (
          <>
            <Switch
              className="w-8 shrink-0 h-[18.4px] phone:hidden"
              aria-label={sentence}
              defaultChecked={checked}
              {...switchProps}
            />
            <Switch
              className="w-11 shrink-0 h-11 desk:hidden"
              size="touch"
              aria-label={sentence}
              defaultChecked={checked}
              {...switchProps}
            />
          </>
        )}
        <span
          className={cn(
            "text-sm text-foreground",
            control === "pick" && "shrink-0 max-w-full",
            control === "switch" && "min-w-0 flex-1",
          )}
        >
          {before}
        </span>
        {control === "pick" && (
          <>
            <div className="contents phone:hidden">
              <Select defaultValue={value} {...selectTriggerProps}>
                <SelectTrigger
                  className="min-w-30 w-auto shrink-0 h-8"
                  size="sm"
                  aria-label={selectTriggerProps?.["aria-label"] ?? sentence}
                  aria-labelledby={selectTriggerProps?.["aria-labelledby"]}
                >
                  <SelectValue>{value}</SelectValue>
                </SelectTrigger>
                <SelectContent>{selectTriggerChildren}</SelectContent>
              </Select>
            </div>
            <div className="contents desk:hidden">
              <Select defaultValue={value} {...selectTriggerProps}>
                <SelectTrigger
                  className="max-w-full h-11"
                  size="touch"
                  aria-label={selectTriggerProps?.["aria-label"] ?? sentence}
                  aria-labelledby={selectTriggerProps?.["aria-labelledby"]}
                >
                  <SelectValue>{value}</SelectValue>
                </SelectTrigger>
                <SelectContent>{selectTriggerChildren}</SelectContent>
              </Select>
            </div>
          </>
        )}
        {control === "pick" && hasAfter && (
          <span className="shrink-0 max-w-full text-sm text-foreground">{after}</span>
        )}
      </div>
      {hasSays && (
        <span className="self-stretch text-[13px] leading-4.5 text-muted-foreground">{says}</span>
      )}
    </div>
  );
}
