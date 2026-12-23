import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface ListAndItemProps extends Omit<ComponentProps<"div">, "children"> {
  listWidth?: "wide" | "narrow" | "full";
  list?: ReactNode;
  item?: ReactNode;
  className?: string;
}

export function ListAndItem({
  listWidth = "wide",
  list,
  item,
  className,
  ...props
}: ListAndItemProps) {
  return (
    <div className={cn("flex gap-6 items-start", className)} {...props}>
      <div
        className={cn(
          "flex flex-col gap-5 items-start",
          listWidth === "wide" && "w-100",
          listWidth !== "full" && "shrink-0",
          listWidth === "narrow" && "w-75",
          listWidth === "full" && "min-w-0 flex-1",
        )}
      >
        {list}
      </div>
      {listWidth !== "full" && (
        <div className="flex flex-col gap-4 p-5 items-start min-w-0 flex-1 bg-card border border-border rounded-md">
          {item}
        </div>
      )}
    </div>
  );
}

export interface PaneHeadingProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  title: string;
  hasSubtitle?: boolean;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}

export function PaneHeading({
  title,
  hasSubtitle = true,
  subtitle,
  actions,
  className,
  ...props
}: PaneHeadingProps) {
  return (
    <div className={cn("flex gap-3 items-start", className)} {...props}>
      <div className="flex flex-col gap-0.5 items-start min-w-0 flex-1">
        <h4 className="self-stretch text-base font-semibold text-foreground">{title}</h4>
        {hasSubtitle && (
          <span className="self-stretch text-[13px] leading-4.5 text-muted-foreground">
            {subtitle}
          </span>
        )}
      </div>
      <div className="flex gap-2 items-start shrink-0">{actions}</div>
    </div>
  );
}

export interface PaneActionsProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  layout?: "row" | "stacked";
  content?: ReactNode;
  className?: string;
}

export function PaneActions({ layout = "row", content, className, ...props }: PaneActionsProps) {
  return (
    <div className={cn("flex flex-col items-start", className)} {...props}>
      <div
        className={cn(
          "flex gap-2 items-start self-stretch",
          layout === "row" && "justify-end",
          layout === "stacked" && "flex-col",
        )}
      >
        {content}
      </div>
    </div>
  );
}
