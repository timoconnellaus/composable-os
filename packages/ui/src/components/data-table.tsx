// A data table's row (DataTableRow): the tick that selects it, then its cells, one for each of the
// table's columns, which the table gives it as children. The app's DataTable (apps/app) still draws
// its own rows until it moves here (stage 95 step 8).
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface DataTableRowProps extends Omit<ComponentProps<"tr">, "children"> {
  state?: "default" | "selected" | "active";
  selectable?: boolean;
  selectProps?: ComponentProps<"td"> & { [key: `data-${string}`]: string | undefined };
  checkboxProps?: Partial<ComponentProps<typeof Checkbox>> & {
    [key: `data-${string}`]: string | undefined;
  };
  cells?: ReactNode;
  className?: string;
}

export function DataTableRow({
  state = "default",
  selectable = true,
  selectProps,
  checkboxProps,
  cells,
  className,
  ...props
}: DataTableRowProps) {
  return (
    <tr
      className={cn(
        "flex items-center min-h-10 border-b border-border",
        state === "default" && "bg-background hover:bg-muted",
        state === "selected" && "bg-muted",
        state === "active" && "bg-accent inset-ring-2 inset-ring-ring/50",
        className,
      )}
      aria-current={state === "selected" || state === "active" ? true : undefined}
      {...props}
    >
      {selectable && (
        <td
          {...selectProps}
          className={cn(
            "flex pl-4 items-center w-11 shrink-0 self-stretch",
            selectProps?.className,
          )}
        >
          {state !== "selected" ? (
            <Checkbox className="w-4 shrink-0 h-4" {...checkboxProps} />
          ) : (
            <Checkbox className="w-4 shrink-0 h-4" defaultChecked {...checkboxProps} />
          )}
        </td>
      )}
      {cells}
    </tr>
  );
}

import { Pressable, type PressProps } from "@composable-os/ui/components/pressable";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from "lucide-react";

export interface DataTableHeadProps {
  sort?: "none" | "asc" | "desc" | "off";
  rootPress?: PressProps;
  labelProps?: ComponentProps<"span"> & { [key: `data-${string}`]: string | undefined };
  label: string;
  className?: string;
}

export function DataTableHead({
  sort = "none",
  rootPress,
  labelProps,
  label,
  className,
}: DataTableHeadProps) {
  return (
    <Pressable className={cn("flex gap-1 px-3 items-center h-10", className)} press={rootPress}>
      <span
        {...labelProps}
        className={cn(
          "shrink-0 text-sm text-muted-foreground",
          sort === "off" && "font-medium",
          labelProps?.className,
        )}
      >
        {label}
      </span>
      {sort !== "off" &&
        (sort === "none" ? (
          <ArrowUpDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
        ) : sort === "asc" ? (
          <ArrowUpIcon className="size-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <ArrowDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
        ))}
    </Pressable>
  );
}

import { Input } from "@composable-os/ui/components/input";

export interface DataTableNumberCellProps extends Omit<ComponentProps<"div">, "children"> {
  value: number;
  inputPress?: Partial<ComponentProps<typeof Input>>;
  className?: string;
}

export function DataTableNumberCell({
  value,
  inputPress,
  className,
  ...props
}: DataTableNumberCellProps) {
  return (
    <div
      className={cn("flex gap-2 px-3 py-2 justify-end items-center w-fit", className)}
      {...props}
    >
      <Input className="w-16 shrink-0 h-8" defaultValue={value} {...inputPress} />
    </div>
  );
}

import { Button } from "@composable-os/ui/components/button";
import { CalendarDaysIcon, LayoutGridIcon, SquareKanbanIcon, TableIcon } from "lucide-react";

export interface ViewTypeSwitcherProps extends Omit<ComponentProps<"div">, "children"> {
  current?: "table" | "board" | "calendar" | "gallery";
  tableLabel: ReactNode;
  tableProps?: Partial<ComponentProps<typeof Button>> & {
    [key: `data-${string}`]: string | undefined;
  };
  hasBoard?: boolean;
  boardLabel?: ReactNode;
  boardProps?: Partial<ComponentProps<typeof Button>> & {
    [key: `data-${string}`]: string | undefined;
  };
  hasCalendar?: boolean;
  calendarLabel?: ReactNode;
  calendarProps?: Partial<ComponentProps<typeof Button>> & {
    [key: `data-${string}`]: string | undefined;
  };
  hasGallery?: boolean;
  galleryLabel?: ReactNode;
  galleryProps?: Partial<ComponentProps<typeof Button>> & {
    [key: `data-${string}`]: string | undefined;
  };
  className?: string;
}

export function ViewTypeSwitcher({
  current = "table",
  tableLabel,
  tableProps,
  hasBoard = true,
  boardLabel,
  boardProps,
  hasCalendar = true,
  calendarLabel,
  calendarProps,
  hasGallery = false,
  galleryLabel,
  galleryProps,
  className,
  ...props
}: ViewTypeSwitcherProps) {
  return (
    <div
      role="radiogroup"
      className={cn("flex p-0.5 items-center w-fit border border-border rounded-md", className)}
      {...props}
    >
      {current === "table" ? (
        <Button className="h-7 px-2.5" variant="secondary" size="sm" {...tableProps}>
          <TableIcon />
          {tableLabel}
        </Button>
      ) : (
        <Button className="h-7 px-2.5" variant="ghost" size="sm" {...tableProps}>
          <TableIcon />
          {tableLabel}
        </Button>
      )}
      {hasBoard &&
        (current !== "board" ? (
          <Button className="h-7 px-2.5" variant="ghost" size="sm" {...boardProps}>
            <SquareKanbanIcon />
            {boardLabel}
          </Button>
        ) : (
          <Button className="h-7 px-2.5" variant="secondary" size="sm" {...boardProps}>
            <SquareKanbanIcon />
            {boardLabel}
          </Button>
        ))}
      {hasCalendar &&
        (current !== "calendar" ? (
          <Button className="h-7 px-2.5" variant="ghost" size="sm" {...calendarProps}>
            <CalendarDaysIcon />
            {calendarLabel}
          </Button>
        ) : (
          <Button className="h-7 px-2.5" variant="secondary" size="sm" {...calendarProps}>
            <CalendarDaysIcon />
            {calendarLabel}
          </Button>
        ))}
      {hasGallery &&
        (current !== "gallery" ? (
          <Button className="h-7 px-2.5" variant="ghost" size="sm" {...galleryProps}>
            <LayoutGridIcon />
            {galleryLabel}
          </Button>
        ) : (
          <Button className="h-7 px-2.5" variant="secondary" size="sm" {...galleryProps}>
            <LayoutGridIcon />
            {galleryLabel}
          </Button>
        ))}
    </div>
  );
}

export interface SelectionBarProps extends Omit<ComponentProps<"div">, "children"> {
  countProps?: ComponentProps<"span"> & { [key: `data-${string}`]: string | undefined };
  count: string;
  selectAll?: boolean;
  selectAllLabel?: string;
  selectAllProps?: Partial<ComponentProps<typeof Button>> & {
    [key: `data-${string}`]: string | undefined;
  };
  actions?: ReactNode;
  clearLabel: string;
  clearProps?: Partial<ComponentProps<typeof Button>> & {
    [key: `data-${string}`]: string | undefined;
  };
  className?: string;
}

export function SelectionBar({
  countProps,
  count,
  selectAll = true,
  selectAllLabel,
  selectAllProps,
  actions,
  clearLabel,
  clearProps,
  className,
  ...props
}: SelectionBarProps) {
  return (
    <div
      role="toolbar"
      className={cn(
        "flex gap-2 px-6 py-2 items-center bg-muted/60 border-b border-border",
        className,
      )}
      {...props}
    >
      <span
        {...countProps}
        className={cn("shrink-0 text-sm font-medium text-foreground", countProps?.className)}
      >
        {count}
      </span>
      {selectAll && (
        <Button className="h-5 px-1" variant="link" size="default" {...selectAllProps}>
          {selectAllLabel}
        </Button>
      )}
      <div className="min-w-0 flex-1 h-px" />
      <div className="flex gap-2 items-center shrink-0">{actions}</div>
      <Button className="h-8" variant="ghost" size="sm" {...clearProps}>
        {clearLabel}
      </Button>
    </div>
  );
}

import { Avatar, AvatarFallback } from "@composable-os/ui/components/avatar";
import { Badge } from "@composable-os/ui/components/badge";

export interface DataTableCellProps extends Omit<ComponentProps<"td">, "children" | "content"> {
  content?: "text" | "strong" | "destructive" | "empty" | "person" | "tags";
  lines?: "one" | "two";
  value?: ReactNode;
  firstTag?: string;
  secondTag?: string;
  avatarChildren?: ReactNode;
  className?: string;
}

export function DataTableCell({
  content = "text",
  lines = "one",
  value,
  firstTag,
  secondTag,
  avatarChildren,
  className,
  ...props
}: DataTableCellProps) {
  return (
    <td
      className={cn(
        "flex px-3 py-2 items-center min-h-10",
        content !== "tags" && "gap-2",
        content === "tags" && "gap-1",
        className,
      )}
      {...props}
    >
      {content === "tags" && <Badge variant="secondary">{firstTag}</Badge>}
      {content === "tags" && <Badge variant="secondary">{secondTag}</Badge>}
      {content === "person" && (
        <Avatar size="sm">
          <AvatarFallback>{avatarChildren}</AvatarFallback>
        </Avatar>
      )}
      {content === "empty" && <span className="shrink-0 text-sm text-muted-foreground">—</span>}
      {(content === "text" ||
        content === "strong" ||
        content === "destructive" ||
        content === "person") && (
        <span
          className={cn(
            "min-w-0 flex-1 text-sm",
            content !== "destructive" && "text-foreground",
            lines === "one" && "truncate",
            (content === "strong" || content === "person") && "font-medium",
            content === "destructive" && "text-destructive",
            lines === "two" && "line-clamp-2",
          )}
        >
          {value}
        </span>
      )}
    </td>
  );
}

export interface DataTableProps extends Omit<ComponentProps<"div">, "children"> {
  selectionBar?: ReactNode;
  selectable?: boolean;
  checkboxProps?: Partial<ComponentProps<typeof Checkbox>> & {
    [key: `data-${string}`]: string | undefined;
  };
  heads?: ReactNode;
  rows?: ReactNode;
  className?: string;
}

export function DataTable({
  selectionBar,
  selectable = true,
  checkboxProps,
  heads,
  rows,
  className,
  ...props
}: DataTableProps) {
  return (
    <div className={cn("flex flex-col items-start bg-background", className)} {...props}>
      {selectionBar && <div className="grid self-stretch">{selectionBar}</div>}
      <div className="flex items-center h-10.25 shrink-0 self-stretch border-b border-border">
        {selectable && (
          <div className="flex pl-4 items-center w-11 shrink-0 h-10">
            <Checkbox className="w-4 shrink-0 h-4" {...checkboxProps} />
          </div>
        )}
        <div className="flex items-center min-w-0 flex-1">{heads}</div>
      </div>
      <div className="flex flex-col items-start self-stretch">{rows}</div>
    </div>
  );
}
