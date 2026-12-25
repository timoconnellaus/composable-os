// A setting written as a sentence, with the choice or the switch inside it. A sentence of more
// than one choice ("Booking opens [7 days] before, at [8:00 am]") is a SettingLine holding its
// words and a SettingChoice for each, as the gym app's Class settings draws it (stage 153).
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Switch } from "@composable-os/ui/components/switch";
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface SettingChoiceProps extends ComponentProps<typeof Select> {
  /** The words of the choice made; left out, the chosen item's own. */
  shown?: ReactNode;
  /** What a screen reader calls it: the sentence it stands in. */
  "aria-label"?: string;
  "aria-labelledby"?: string;
  /** What is chosen can't be saved: the screen's message is under it. */
  "aria-invalid"?: boolean;
}

/** A choice inside a sentence: 32 high at a desk, 44 on a phone. */
export function SettingChoice({
  shown,
  "aria-label": label,
  "aria-labelledby": labelledBy,
  "aria-invalid": invalid,
  children,
  ...props
}: SettingChoiceProps) {
  return (
    <>
      <div className="contents phone:hidden">
        <Select {...props}>
          <SelectTrigger
            className="min-w-30 w-auto shrink-0 h-8"
            size="sm"
            aria-label={label}
            aria-labelledby={labelledBy}
            aria-invalid={invalid}
          >
            <SelectValue>{shown}</SelectValue>
          </SelectTrigger>
          <SelectContent>{children}</SelectContent>
        </Select>
      </div>
      <div className="contents desk:hidden">
        <Select {...props}>
          <SelectTrigger
            className="max-w-full h-11"
            size="touch"
            aria-label={label}
            aria-labelledby={labelledBy}
            aria-invalid={invalid}
          >
            <SelectValue>{shown}</SelectValue>
          </SelectTrigger>
          <SelectContent>{children}</SelectContent>
        </Select>
      </div>
    </>
  );
}

/** A setting's sentence of any words and choices, wrapping between them. */
export function SettingLine({
  className,
  says,
  children,
  ...props
}: ComponentProps<"div"> & { says?: ReactNode }) {
  return (
    <div className={cn("flex flex-col gap-1 py-1 items-start", className)} {...props}>
      <div className="flex flex-wrap items-center self-stretch gap-x-2 gap-y-1.5 text-sm text-foreground">
        {children}
      </div>
      {says && (
        <span className="self-stretch text-[13px] leading-4.5 text-muted-foreground">{says}</span>
      )}
    </div>
  );
}

export interface SettingSentenceProps extends Omit<ComponentProps<"div">, "children"> {
  control?: "pick" | "switch";
  before: string;
  value?: string;
  selectTriggerProps?: Partial<ComponentProps<typeof Select>> & {
    [key: `data-${string}`]: string | undefined;
  } & { "aria-label"?: string; "aria-labelledby"?: string; "aria-invalid"?: boolean };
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
          <SettingChoice
            defaultValue={value}
            {...selectTriggerProps}
            aria-label={selectTriggerProps?.["aria-label"] ?? sentence}
            shown={value}
          >
            {selectTriggerChildren}
          </SettingChoice>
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
