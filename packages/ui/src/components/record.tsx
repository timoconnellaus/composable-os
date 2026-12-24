// The page of one record: its header, tabs, sections and details, and the layout that holds them.
import { cn } from "@composable-os/ui/lib/utils";
import { type ComponentProps, createContext, type ReactNode, useContext } from "react";

export interface RecordSectionProps
  extends Omit<ComponentProps<"section">, "children" | "content"> {
  label: string;
  content?: ReactNode;
  className?: string;
}

export function RecordSection({ label, content, className, ...props }: RecordSectionProps) {
  return (
    <section className={cn("flex flex-col gap-2 items-start", className)} {...props}>
      <h2 className="text-sm font-medium text-foreground">{label}</h2>
      <div className="flex flex-col items-start self-stretch min-h-10">{content}</div>
    </section>
  );
}

export interface DetailItemProps extends Omit<ComponentProps<"div">, "children"> {
  label: string;
  value: ReactNode;
  className?: string;
}

/** Whether a DetailItem stands in a DetailList. */
const InDetailList = createContext(false);

/**
 * A run of DetailItems, read by a screen reader as one list of terms and their values. It lays
 * nothing out: its `className` says how its items stand.
 */
export function DetailList(props: ComponentProps<"dl">) {
  return (
    <InDetailList.Provider value={true}>
      <dl {...props} />
    </InDetailList.Provider>
  );
}

/** A term and its value: in a DetailList, one of its entries; on its own, a list of one. */
export function DetailItem({ label, value, className, ...props }: DetailItemProps) {
  // A dt and a dd are read as a pair only inside a dl. Typed as the div, whose props both take.
  const Root = (useContext(InDetailList) ? "div" : "dl") as "div";
  return (
    <Root className={cn("flex flex-col gap-0.5 items-start", className)} {...props}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="self-stretch text-sm text-foreground whitespace-pre-line">{value}</dd>
    </Root>
  );
}

export interface RecordTabsBarProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  tabsProps?: ComponentProps<"div"> & { [key: `data-${string}`]: string | undefined };
  tabs?: ReactNode;
  hasTitle?: boolean;
  titleProps?: ComponentProps<"span"> & { [key: `data-${string}`]: string | undefined };
  title?: string;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function RecordTabsBar({
  tabsProps,
  tabs,
  hasTitle = false,
  titleProps,
  title,
  breakpoint,
  className,
  ...props
}: RecordTabsBarProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex desk:px-6 desk:items-center bg-background border-b border-border overflow-hidden phone:flex-col phone:px-4 phone:items-start",
        className,
      )}
      {...props}
    >
      {hasTitle && (
        <div className="flex pt-2 items-start self-stretch desk:hidden">
          <span
            {...titleProps}
            className={cn(
              "min-w-0 flex-1 h-5 text-sm font-semibold text-foreground truncate",
              titleProps?.className,
            )}
          >
            {title}
          </span>
        </div>
      )}
      <div
        {...tabsProps}
        className={cn("flex gap-4 items-center desk:shrink-0", tabsProps?.className)}
      >
        {tabs}
      </div>
    </div>
  );
}

import { Avatar, AvatarFallback } from "@composable-os/ui/components/avatar";
import { ChevronLeftIcon } from "lucide-react";
import type { ElementType } from "react";

export interface RecordHeaderProps extends Omit<ComponentProps<"header">, "children" | "title"> {
  avatar?: "round" | "square";
  back?: boolean;
  backHref?: string;
  link?: ElementType<ComponentProps<"a">>;
  backLabel?: string;
  hasAvatar?: boolean;
  avatarProps?: Partial<ComponentProps<typeof Avatar>> & {
    [key: `data-${string}`]: string | undefined;
  };
  titleProps?: ComponentProps<"h1"> & { [key: `data-${string}`]: string | undefined };
  title: string;
  hasBadge?: boolean;
  badge?: ReactNode;
  hasSubtitle?: boolean;
  subtitle?: ReactNode;
  actionsProps?: ComponentProps<"div"> & { [key: `data-${string}`]: string | undefined };
  actions?: ReactNode;
  hasBanner?: boolean;
  banner?: ReactNode;
  avatarChildren?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function RecordHeader({
  avatar = "round",
  back = true,
  backHref,
  link: Link = "a",
  backLabel,
  hasAvatar = true,
  avatarProps,
  titleProps,
  title,
  hasBadge = false,
  badge,
  hasSubtitle = true,
  subtitle,
  actionsProps,
  actions,
  hasBanner = false,
  banner,
  avatarChildren,
  breakpoint,
  className,
  ...props
}: RecordHeaderProps) {
  return (
    <header
      data-breakpoint={breakpoint}
      className={cn(
        "flex flex-col gap-2 desk:px-6 py-3 items-start bg-background phone:px-4",
        className,
      )}
      {...props}
    >
      {back && (
        <Link href={backHref} className="flex gap-1 items-center">
          <ChevronLeftIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="shrink-0 text-sm text-muted-foreground">{backLabel}</span>
        </Link>
      )}
      <div className="flex gap-3 items-center self-stretch phone:flex-wrap">
        {hasAvatar &&
          (avatar === "round" ? (
            <Avatar size="lg" {...avatarProps}>
              <AvatarFallback>{avatarChildren}</AvatarFallback>
            </Avatar>
          ) : (
            <Avatar className="rounded-md" size="lg" {...avatarProps}>
              <AvatarFallback>{avatarChildren}</AvatarFallback>
            </Avatar>
          ))}
        <div className="flex flex-col gap-0.5 items-start min-w-0 flex-1">
          <div className="flex gap-2 items-center self-stretch">
            <h1
              {...titleProps}
              className={cn(
                "shrink-0 desk:font-heading desk:text-xl tracking-tight text-foreground phone:text-lg phone:font-semibold",
                titleProps?.className,
              )}
            >
              {title}
            </h1>
            {hasBadge && <div className="flex items-center shrink-0">{badge}</div>}
          </div>
          {hasSubtitle && (
            <span className="self-stretch text-sm text-muted-foreground">{subtitle}</span>
          )}
        </div>
        <div
          {...actionsProps}
          className={cn("flex gap-2 items-center shrink-0 phone:w-89.5", actionsProps?.className)}
        >
          {actions}
        </div>
      </div>
      {hasBanner && <div className="flex flex-col items-start self-stretch">{banner}</div>}
    </header>
  );
}

import { TabsTrigger } from "@composable-os/ui/components/tabs";

export interface RecordTabProps extends Omit<ComponentProps<"div">, "children"> {
  active?: boolean;
  size?: "default" | "touch";
  label: string;
  tabsTriggerProps?: Partial<ComponentProps<typeof TabsTrigger>> & {
    [key: `data-${string}`]: string | undefined;
  };
  hasCount?: boolean;
  count?: string;
  tabsTriggerValue: ComponentProps<typeof TabsTrigger>["value"];
  className?: string;
}

export function RecordTab({
  active = true,
  size = "default",
  label,
  tabsTriggerProps,
  hasCount = false,
  count,
  tabsTriggerValue,
  className,
  ...props
}: RecordTabProps) {
  return (
    <div
      data-active={active}
      className={cn(
        "flex gap-1.5 items-center w-fit",
        size === "default" && "h-9",
        size === "touch" && "justify-center min-w-11 h-11",
        className,
      )}
      {...props}
    >
      {size === "default" ? (
        <TabsTrigger className="p-0" value={tabsTriggerValue} size="default" {...tabsTriggerProps}>
          {label}
        </TabsTrigger>
      ) : (
        <TabsTrigger
          className="min-w-11 p-0"
          value={tabsTriggerValue}
          size="touch"
          {...tabsTriggerProps}
        >
          {label}
        </TabsTrigger>
      )}
      {hasCount && (
        <div className="flex px-1.5 items-center shrink-0 bg-muted rounded-full">
          <span className="shrink-0 text-xs text-muted-foreground">{count}</span>
        </div>
      )}
    </div>
  );
}

export interface RecordLayoutProps extends Omit<ComponentProps<"div">, "children"> {
  recordHeader?: ReactNode;
  recordTabsBar?: ReactNode;
  recordTabsBarProps?: ComponentProps<"div"> & { [key: `data-${string}`]: string | undefined };
  columnsProps?: ComponentProps<"div"> & { [key: `data-${string}`]: string | undefined };
  mainProps?: ComponentProps<"div"> & { [key: `data-${string}`]: string | undefined };
  main?: ReactNode;
  sideProps?: ComponentProps<"aside"> & { [key: `data-${string}`]: string | undefined };
  side?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function RecordLayout({
  recordHeader,
  recordTabsBar,
  recordTabsBarProps,
  columnsProps,
  mainProps,
  main,
  sideProps,
  side,
  breakpoint,
  className,
  ...props
}: RecordLayoutProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex flex-col items-start desk:h-160 bg-background overflow-hidden",
        className,
      )}
      {...props}
    >
      {recordHeader && <div className="grid self-stretch">{recordHeader}</div>}
      {recordTabsBar && (
        <div
          {...recordTabsBarProps}
          className={cn("grid self-stretch", recordTabsBarProps?.className)}
        >
          {recordTabsBar}
        </div>
      )}
      <div
        {...columnsProps}
        className={cn(
          "flex items-start desk:min-h-0 desk:flex-1 self-stretch phone:flex-col",
          columnsProps?.className,
        )}
      >
        <div
          {...mainProps}
          className={cn(
            "flex flex-col gap-4 desk:px-6 pt-4 pb-6 items-start desk:min-w-0 desk:flex-1 self-stretch phone:px-4",
            mainProps?.className,
          )}
        >
          {main}
        </div>
        <aside
          {...sideProps}
          className={cn(
            "flex flex-col gap-4 desk:pl-4 desk:pr-6 pt-4 desk:pb-6 items-start desk:w-88 desk:shrink-0 self-stretch desk:border-l desk:border-border phone:px-4 phone:order-first",
            sideProps?.className,
          )}
        >
          {side}
        </aside>
      </div>
    </div>
  );
}
