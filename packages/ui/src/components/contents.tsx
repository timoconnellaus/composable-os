// The contents list down the side of a document being built: groups of places, each pressed to go
// there.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface ContentsGroupProps extends Omit<ComponentProps<"div">, "children"> {
  label: string;
  rows?: ReactNode;
  className?: string;
}

export function ContentsGroup({ label, rows, className, ...props }: ContentsGroupProps) {
  return (
    <div className={cn("flex flex-col gap-0.5 items-start", className)} {...props}>
      <div className="flex gap-1.5 px-2.5 pt-3 pb-1 items-center self-stretch">
        <span className="min-w-0 flex-1 text-xs font-medium text-muted-foreground">{label}</span>
      </div>
      <div className="flex flex-col gap-px items-start self-stretch">{rows}</div>
    </div>
  );
}

import { Pressable, type PressProps } from "@composable-os/ui/components/pressable";

interface ContentsRowLookProps {
  level?: "top" | "inner";
  state?: "rest" | "open" | "current";
  rootPress?: PressProps;
  hasDetail?: boolean;
  detail?: string;
  title: string;
  className?: string;
}

function ContentsRowLook({
  level = "top",
  state = "rest",
  rootPress,
  hasDetail = true,
  detail,
  title,
  className,
}: ContentsRowLookProps) {
  return (
    <Pressable
      className={cn(
        "flex gap-2 py-1.5 items-center rounded-sm",
        level === "top" && "px-2.5",
        state === "current" && "bg-accent",
        level === "inner" && "pl-6 pr-2.5",
        className,
      )}
      press={rootPress}
    >
      <span className="flex flex-col items-start min-w-0 flex-1">
        {hasDetail && (
          <span className="text-[11px] leading-3.5 text-muted-foreground">{detail}</span>
        )}
        <span
          className={cn(
            "self-stretch text-[13px] leading-4.5",
            level === "top" && state === "rest" && "text-muted-foreground",
            state !== "rest" && "font-medium",
            ((level === "top" && state === "open") ||
              (level === "top" && state === "current") ||
              (level === "inner" && state === "rest") ||
              (level === "inner" && state === "current")) &&
              "text-foreground",
          )}
        >
          {title}
        </span>
      </span>
    </Pressable>
  );
}

// The press.

export interface ContentsRowProps extends Omit<ContentsRowLookProps, "rootPress"> {
  /** Go to this place in the document. Left out, the row is only read. */
  onPress?: () => void;
}

/**
 * A row of the contents list down a builder's left: a place in the document, pressed to go there.
 * `state="current"` is the place the person is at, and says so to a screen reader. As the design
 * draws them, an inner row shows its detail over its title and a top row shows none, unless
 * `hasDetail` says otherwise.
 */
export function ContentsRow({ onPress, hasDetail, ...look }: ContentsRowProps) {
  return (
    <ContentsRowLook
      {...look}
      hasDetail={hasDetail ?? look.level === "inner"}
      rootPress={{
        "data-slot": "contents-row",
        onClick: onPress,
        "aria-current": look.state === "current" ? "location" : undefined,
      }}
    />
  );
}
