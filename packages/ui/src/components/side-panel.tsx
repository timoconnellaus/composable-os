// The panel beside a document about what is chosen in it: a title, its buttons and groups of
// rows, text and notes.
import { Button } from "@composable-os/ui/components/button";
import { cn } from "@composable-os/ui/lib/utils";
import { EllipsisIcon, XIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

interface SidePanelLookProps extends Omit<ComponentProps<"div">, "children" | "title" | "content"> {
  title: string;
  hasMore?: boolean;
  morePress?: Partial<ComponentProps<typeof Button>>;
  hasClose?: boolean;
  closePress?: Partial<ComponentProps<typeof Button>>;
  content?: ReactNode;
  className?: string;
}

function SidePanelLook({
  title,
  hasMore = true,
  morePress,
  hasClose = true,
  closePress,
  content,
  className,
  ...props
}: SidePanelLookProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-5 px-5 pt-5 pb-6 items-start h-120 bg-background border-l border-border overflow-hidden",
        className,
      )}
      {...props}
    >
      <div className="flex gap-2 items-center self-stretch">
        <h4 className="min-w-0 flex-1 text-base font-semibold text-foreground">{title}</h4>
        {hasMore && (
          <Button
            className="size-8 shrink-0 max-sm:size-11 pointer-coarse:size-11"
            variant="ghost"
            size="icon-sm"
            {...morePress}
          >
            <EllipsisIcon />
          </Button>
        )}
        {hasClose && (
          <Button
            className="size-8 shrink-0 max-sm:size-11 pointer-coarse:size-11"
            variant="ghost"
            size="icon-sm"
            {...closePress}
          >
            <XIcon />
          </Button>
        )}
      </div>
      <div className="flex flex-col gap-6 items-start self-stretch">{content}</div>
    </div>
  );
}

export interface PanelGroupProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  label: string;
  content?: ReactNode;
  className?: string;
}

export function PanelGroup({ label, content, className, ...props }: PanelGroupProps) {
  return (
    <div className={cn("flex flex-col gap-2 items-start", className)} {...props}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex flex-col gap-2 items-start self-stretch">{content}</div>
    </div>
  );
}

export interface PanelRowProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function PanelRow({ content, className, ...props }: PanelRowProps) {
  return (
    <div className={cn("flex gap-2 items-center", className)} {...props}>
      <div className="flex gap-2 items-center min-w-0 flex-1">{content}</div>
    </div>
  );
}

export interface PanelStackProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function PanelStack({ content, className, ...props }: PanelStackProps) {
  return (
    <div className={cn("flex flex-col gap-2 items-start", className)} {...props}>
      <div className="flex flex-col gap-2 items-start self-stretch">{content}</div>
    </div>
  );
}

export interface PanelTextProps extends Omit<ComponentProps<"div">, "children"> {
  text: string;
  className?: string;
}

export function PanelText({ text, className, ...props }: PanelTextProps) {
  return (
    <div className={cn("flex items-start", className)} {...props}>
      <span className="min-w-0 flex-1 text-[13px] leading-4.5 text-muted-foreground">{text}</span>
    </div>
  );
}

export interface PanelNoteProps extends Omit<ComponentProps<"div">, "children"> {
  text: string;
  className?: string;
}

export function PanelNote({ text, className, ...props }: PanelNoteProps) {
  return (
    <div className={cn("flex items-start", className)} {...props}>
      <span className="min-w-0 flex-1 text-[13px] leading-4.5 text-foreground">{text}</span>
    </div>
  );
}

// The presses on the panel's two buttons.

export interface SidePanelProps extends Omit<SidePanelLookProps, "morePress" | "closePress"> {
  /** What the more button does: open the menu for what the panel shows. */
  onMore?: () => void;
  /** The more button's name for a screen reader ("More for Back squat"): needed with `hasMore`. */
  moreLabel?: string;
  /** Close the panel. */
  onClose?: () => void;
  /** The close button's name for a screen reader ("Close"): needed with `hasClose`. */
  closeLabel?: string;
}

/**
 * The panel that opens beside a document on what is chosen in it: a title, its more and close
 * buttons, and the groups under them. It is as tall as its design; give it its place's height
 * (`className="h-full"`).
 */
export function SidePanel({ onMore, moreLabel, onClose, closeLabel, ...look }: SidePanelProps) {
  return (
    <SidePanelLook
      {...look}
      morePress={{ onClick: onMore, "aria-label": moreLabel }}
      closePress={{ onClick: onClose, "aria-label": closeLabel }}
    />
  );
}
