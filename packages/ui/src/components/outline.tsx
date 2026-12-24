// The document a person builds, as rows that open: a label, a name, facts and a note, with
// sub-rows and text under them.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface OutlineGroupProps extends Omit<ComponentProps<"div">, "children"> {
  label: string;
  hasNote?: boolean;
  note?: string;
  rows?: ReactNode;
  className?: string;
}

export function OutlineGroup({
  label,
  hasNote = false,
  note,
  rows,
  className,
  ...props
}: OutlineGroupProps) {
  return (
    <div className={cn("flex flex-col items-start", className)} {...props}>
      <div className="flex gap-2.5 px-3 pt-5 pb-2 items-center self-stretch border-b border-border">
        <h4 className="shrink-0 text-base font-semibold text-foreground">{label}</h4>
        {hasNote && (
          <span className="shrink-0 text-[13px] leading-4.5 text-muted-foreground">{note}</span>
        )}
      </div>
      <div className="flex flex-col items-start self-stretch">{rows}</div>
    </div>
  );
}

import { Button } from "@composable-os/ui/components/button";
import { Pressable, type PressProps } from "@composable-os/ui/components/pressable";
import { EllipsisIcon } from "lucide-react";

interface OutlineRowLookProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  state?: "rest" | "selected";
  tone?: "plain" | "check";
  label: string;
  linePress?: PressProps;
  title: string;
  hasTag?: boolean;
  tag?: string;
  hasFacts?: boolean;
  facts?: string;
  hasUnder?: boolean;
  under?: ReactNode;
  hasNote?: boolean;
  note?: string;
  hasNoteFor?: boolean;
  noteFor?: string;
  hasMore?: boolean;
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  className?: string;
}

function OutlineRowLook({
  state = "rest",
  tone = "plain",
  label,
  linePress,
  title,
  hasTag = false,
  tag,
  hasFacts = true,
  facts,
  hasUnder = false,
  under,
  hasNote = false,
  note,
  hasNoteFor = false,
  noteFor,
  hasMore = false,
  buttonPress,
  className,
  ...props
}: OutlineRowLookProps) {
  return (
    <div
      className={cn(
        "flex px-3 py-2.5 items-start border-b border-border",
        state === "selected" && "bg-muted",
        linePress?.onClick && "max-sm:min-h-11 pointer-coarse:min-h-11",
        className,
      )}
      aria-current={state === "selected" ? true : undefined}
      {...props}
    >
      <span className="w-11 shrink-0 text-[13px] leading-4.5 font-medium text-muted-foreground">
        {label}
      </span>
      <div className="flex flex-col gap-1 items-start min-w-0 flex-1">
        <Pressable
          className={cn(
            "flex gap-2 items-start self-stretch",
            // Pressed by a finger: 44 high, over the row's own padding.
            linePress?.onClick &&
              "relative max-sm:after:absolute max-sm:after:inset-x-0 max-sm:after:-inset-y-3 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-3",
          )}
          press={linePress}
        >
          <span className="flex gap-2 items-center min-w-0 flex-1">
            <span className="shrink-0 max-w-80 text-sm font-medium text-foreground">{title}</span>
            {hasTag && (
              <span className="flex px-1.5 py-px items-start shrink-0 bg-muted rounded-sm">
                <span className="shrink-0 text-[11px] leading-3.5 font-medium text-muted-foreground">
                  {tag}
                </span>
              </span>
            )}
          </span>
          {hasFacts && (
            <span
              className={cn(
                "shrink-0 text-[13px] leading-4.5 text-right",
                tone === "plain" && "text-muted-foreground",
                tone === "check" && "text-destructive",
              )}
            >
              {facts}
            </span>
          )}
        </Pressable>
        {hasUnder && <div className="flex flex-col gap-0.5 items-start self-stretch">{under}</div>}
        {hasNote && (
          <div className="flex gap-2 items-center self-stretch">
            <span className="shrink-0 max-w-110 text-[13px] leading-4.5 text-muted-foreground">
              {note}
            </span>
            {hasNoteFor && (
              <div className="flex px-1.5 py-px items-start shrink-0 bg-muted rounded-sm">
                <span className="shrink-0 text-[11px] leading-3.5 font-medium text-muted-foreground">
                  {noteFor}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
      {hasMore && (
        <div className="flex pl-2 items-start shrink-0">
          <Button className="w-8 shrink-0 h-8" variant="ghost" size="icon-sm" {...buttonPress}>
            <EllipsisIcon />
          </Button>
        </div>
      )}
    </div>
  );
}

export interface OutlineSubRowProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  label: string;
  title: string;
  facts: string;
  className?: string;
}

export function OutlineSubRow({ label, title, facts, className, ...props }: OutlineSubRowProps) {
  return (
    <div className={cn("flex gap-2 py-0.5 items-center", className)} {...props}>
      <span className="w-7 shrink-0 text-[11px] leading-3.5 font-medium text-muted-foreground">
        {label}
      </span>
      <span className="min-w-0 flex-1 text-[13px] leading-4.5 text-foreground">{title}</span>
      <span className="shrink-0 text-[13px] leading-4.5 text-muted-foreground">{facts}</span>
    </div>
  );
}

export interface OutlineTextProps extends Omit<ComponentProps<"div">, "children"> {
  text: string;
  className?: string;
}

export function OutlineText({ text, className, ...props }: OutlineTextProps) {
  return (
    <div
      className={cn("flex px-3 py-2.5 items-start border-b border-border", className)}
      {...props}
    >
      <div className="w-11 shrink-0 h-1" />
      <span className="min-w-0 flex-1 text-sm text-foreground">{text}</span>
    </div>
  );
}

export interface OutlineBodyProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function OutlineBody({ content, className, ...props }: OutlineBodyProps) {
  return (
    <div className={cn("flex flex-col gap-2 p-3 items-start", className)} {...props}>
      <div className="flex flex-col gap-2 items-start self-stretch">{content}</div>
    </div>
  );
}

// The presses.

export interface OutlineRowProps extends Omit<OutlineRowLookProps, "linePress" | "buttonPress"> {
  /** Choose this row (the panel beside the document then shows it). Left out, the row is only read. */
  onPress?: () => void;
  /** What the row's more button does: open its menu. */
  onMore?: () => void;
  /** The more button's name for a screen reader ("More for Back squat"): needed with `hasMore`. */
  moreLabel?: string;
}

/**
 * A row of the document a person builds: its label, name, tag and facts, a note, and anything
 * under it. Its first line is pressed to choose it; `state="selected"` is the row the panel shows.
 */
export function OutlineRow({ onPress, onMore, moreLabel, ...look }: OutlineRowProps) {
  return (
    <OutlineRowLook
      {...look}
      // The row the panel shows, said whether or not the row is pressed.
      data-active={look.state === "selected" ? "true" : undefined}
      linePress={{
        onClick: onPress,
        "aria-pressed": onPress ? look.state === "selected" : undefined,
      }}
      buttonPress={{ onClick: onMore, "aria-label": moreLabel }}
    />
  );
}
