// A row of numbered steps, such as the levels of an exercise, each done, planned or the current
// one.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface StepTrackProps extends Omit<ComponentProps<"div">, "children"> {
  steps?: ReactNode;
  className?: string;
}

export function StepTrack({ steps, className, ...props }: StepTrackProps) {
  return (
    <div className={cn("flex items-start", className)} {...props}>
      <div className="flex gap-1 items-start min-w-0 flex-1">{steps}</div>
    </div>
  );
}

import { Pressable, type PressProps } from "@composable-os/ui/components/pressable";
import { CheckIcon } from "lucide-react";

interface StepLookProps {
  state?: "covered" | "planned" | "current" | "done";
  rootPress?: PressProps;
  number: string;
  name: string;
  className?: string;
}

function StepLook({ state = "covered", rootPress, number, name, className }: StepLookProps) {
  return (
    <Pressable
      className={cn(
        "flex gap-1.5 px-2 py-1 items-center rounded-sm",
        state === "covered" && "bg-background border-muted-foreground",
        (state === "covered" || state === "planned") && "border",
        state === "planned" && "border-border",
        state === "current" && "bg-primary",
        state === "done" && "bg-muted",
        className,
      )}
      press={rootPress}
    >
      <span
        className={cn(
          "shrink-0 text-[11px] leading-3.5",
          state !== "current" && "text-muted-foreground",
          state === "current" && "text-primary-foreground",
        )}
      >
        {number}
      </span>
      <span
        className={cn(
          "min-w-0 flex-1 text-xs font-medium",
          state === "covered" && "text-foreground",
          (state === "planned" || state === "done") && "text-muted-foreground",
          state === "current" && "text-primary-foreground",
        )}
      >
        {name}
      </span>
      {state === "done" && <CheckIcon className="size-3 shrink-0" />}
    </Pressable>
  );
}

// The step a person is on says so to a screen reader.

export type StepProps = Omit<StepLookProps, "rootPress">;

/** One step of a ladder: covered, planned, the current one, or done. */
export function Step(props: StepProps) {
  return (
    <StepLook
      {...props}
      rootPress={{
        "data-slot": "step",
        "aria-current": props.state === "current" ? "step" : undefined,
      }}
    />
  );
}
