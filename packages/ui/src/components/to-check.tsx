// What a draft still needs before it can go out: a list of items, each with where it is and an
// action.
import { PageCount } from "@composable-os/ui/components/page-header";
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface ToCheckProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  title: string;
  value: number;
  items?: ReactNode;
  className?: string;
}

export function ToCheck({ title, value, items, className, ...props }: ToCheckProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1 px-4 pt-3 pb-1 items-start bg-card border border-border rounded-lg",
        className,
      )}
      {...props}
    >
      <div className="flex gap-2 pb-1.5 items-center self-stretch">
        <span className="shrink-0 text-sm font-medium text-foreground">{title}</span>
        <PageCount value={value} />
      </div>
      <div className="flex flex-col items-start self-stretch">{items}</div>
    </div>
  );
}

import { Pressable, type PressProps } from "@composable-os/ui/components/pressable";

interface ToCheckItemLookProps extends Omit<ComponentProps<"div">, "children"> {
  where: string;
  what: string;
  hasAction?: boolean;
  action?: string;
  actionPress?: PressProps;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

function ToCheckItemLook({
  where,
  what,
  hasAction = true,
  action,
  actionPress,
  breakpoint,
  className,
  ...props
}: ToCheckItemLookProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex desk:gap-3 desk:py-2 items-start border-t border-border phone:flex-col phone:gap-0.5 phone:py-2.5",
        className,
      )}
      {...props}
    >
      <span className="desk:w-32 desk:shrink-0 desk:text-[13px] desk:leading-4.5 font-medium desk:text-foreground phone:self-stretch phone:text-xs phone:text-muted-foreground">
        {where}
      </span>
      <span className="desk:min-w-0 desk:flex-1 text-[13px] leading-4.5 text-foreground phone:self-stretch">
        {what}
      </span>
      {hasAction && (
        <Pressable
          className="desk:shrink-0 text-[13px] leading-4.5 font-medium underline text-primary-ink"
          press={actionPress}
          inline
        >
          {action}
        </Pressable>
      )}
    </div>
  );
}

// The press on an item's action.

export interface ToCheckItemProps extends Omit<ToCheckItemLookProps, "actionPress"> {
  /** Do what the item's action says ("Open", "Choose a coach"). Left out, the action is only words. */
  onAction?: () => void;
}

/**
 * One thing a draft still needs: where, what, and the action that deals with it. On a phone the
 * three stack (the library's ToCheckItem / phone); the part is one, drawn by the window's width.
 */
export function ToCheckItem({ onAction, ...look }: ToCheckItemProps) {
  return <ToCheckItemLook {...look} actionPress={{ onClick: onAction }} />;
}
