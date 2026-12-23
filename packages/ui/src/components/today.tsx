// The parts of a Today page: a tile for each number of the day, the row that holds them, and a
// section of the page.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface TileRowProps extends Omit<ComponentProps<"div">, "children"> {
  tilesProps?: ComponentProps<"ul"> & { [key: `data-${string}`]: string | undefined };
  tiles?: ReactNode;
  className?: string;
}

export function TileRow({ tilesProps, tiles, className, ...props }: TileRowProps) {
  return (
    <div className={cn("flex flex-col items-start", className)} {...props}>
      <ul
        {...tilesProps}
        className={cn("flex flex-wrap gap-3 items-start self-stretch", tilesProps?.className)}
      >
        {tiles}
      </ul>
    </div>
  );
}

import { Badge } from "@composable-os/ui/components/badge";

export interface TodaySectionProps
  extends Omit<ComponentProps<"section">, "children" | "title" | "content"> {
  titleProps?: ComponentProps<"h2"> & { [key: `data-${string}`]: string | undefined };
  title: string;
  hasCount?: boolean;
  countLabel?: string;
  countProps?: Partial<ComponentProps<typeof Badge>> & {
    [key: `data-${string}`]: string | undefined;
  };
  hasAction?: boolean;
  action?: ReactNode;
  content?: ReactNode;
  className?: string;
}

export function TodaySection({
  titleProps,
  title,
  hasCount = true,
  countLabel,
  countProps,
  hasAction = true,
  action,
  content,
  className,
  ...props
}: TodaySectionProps) {
  return (
    <section className={cn("flex flex-col gap-3 items-start", className)} {...props}>
      <div className="flex gap-2 items-center self-stretch min-h-11">
        <h2
          {...titleProps}
          className={cn("shrink-0 text-lg font-semibold text-foreground", titleProps?.className)}
        >
          {title}
        </h2>
        {hasCount && (
          <Badge variant="secondary" {...countProps}>
            {countLabel}
          </Badge>
        )}
        <div className="min-w-0 flex-1 h-px" />
        {hasAction && <div className="flex items-center shrink-0">{action}</div>}
      </div>
      <div className="flex flex-col gap-3 items-start self-stretch">{content}</div>
    </section>
  );
}

import { Pressable, type PressProps } from "@composable-os/ui/components/pressable";

export interface TodayTileProps {
  rootPress?: PressProps;
  label: string;
  twoLineLabel?: boolean;
  valueProps?: ComponentProps<"span"> & { [key: `data-${string}`]: string | undefined };
  value: string;
  hasDetail?: boolean;
  detail?: string;
  hasCompare?: boolean;
  compare?: string;
  attention?: boolean;
  attentionLabel?: string;
  className?: string;
}

export function TodayTile({
  rootPress,
  label,
  twoLineLabel = false,
  valueProps,
  value,
  hasDetail = true,
  detail,
  hasCompare = false,
  compare,
  attention = false,
  attentionLabel,
  className,
}: TodayTileProps) {
  return (
    <Pressable
      className={cn(
        "group flex flex-col gap-0.5 px-4 py-3 items-start bg-button-outline-bg border border-button-outline-border rounded-md shadow-xs overflow-hidden hover:bg-button-outline-hover-bg",
        className,
      )}
      press={rootPress}
    >
      <span className="flex items-start self-stretch overflow-hidden">
        <span className="min-w-0 flex-1 text-sm text-muted-foreground">{label}</span>
        {twoLineLabel && <span className="w-px shrink-0 h-10" />}
      </span>
      <span
        {...valueProps}
        className={cn(
          "self-stretch text-2xl font-semibold tracking-tight tabular-nums text-foreground group-hover:text-accent-foreground",
          valueProps?.className,
        )}
      >
        {value}
      </span>
      {hasDetail && <span className="self-stretch text-xs text-muted-foreground">{detail}</span>}
      {hasCompare && <span className="self-stretch text-xs text-muted-foreground">{compare}</span>}
      {attention && (
        <span className="flex pt-1 items-center">
          <Badge variant="destructive">{attentionLabel}</Badge>
        </span>
      )}
    </Pressable>
  );
}
