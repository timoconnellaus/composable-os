// The frame of a business whose menu is the one side menu (ADR 2700): the top bar, the menu down
// the side with its areas and their pages, the phone's row of pages and its foot bar, and the shell
// that holds them over the page. From the mock-up the owner agreed on 2026-12-26 (ADR 1770).
//
// The parts draw; the app gives them what reads the host. A SideItem, a SidePage, a SidePageTab and
// a FootBarItem are the look of a link: `asChild` puts it on the app's own. The bar, the menu and
// the foot are one colour, the top bar's. The design draws the shell at a screen's size (1280 by
// 800, 390 by 844); the app gives it the window's: className="phone:h-dvh desk:h-dvh".
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Slot } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";

/** The ring on the bar's colour: seen over the menu, the bar and the foot alike. */
const RING =
  "outline-none focus-visible:ring-2 focus-visible:ring-topbar-ring focus-visible:ring-offset-1 focus-visible:ring-offset-topbar";
/** Where you are: a bar at the left in the accent, the words bold. */
const HERE =
  "aria-[current=page]:bg-topbar-foreground/12 aria-[current=page]:font-semibold aria-[current=page]:text-topbar-foreground aria-[current=page]:shadow-[inset_3px_0_0_var(--slice-current)]";

export interface SideTopBarProps extends Omit<ComponentProps<"header">, "children"> {
  businessName: string;
  search?: ReactNode;
  /** The icon that opens search where the bar has no room for its box. */
  searchIcon?: ReactNode;
  add?: ReactNode;
  build?: ReactNode;
  askAI?: ReactNode;
  review?: ReactNode;
  notificationBell?: ReactNode;
  userMenu?: ReactNode;
  breakpoint?: "phone" | "desktop";
}

export function SideTopBar({
  businessName,
  search,
  searchIcon,
  add,
  build,
  askAI,
  review,
  notificationBell,
  userMenu,
  breakpoint,
  className,
  ...props
}: SideTopBarProps) {
  return (
    <header
      data-breakpoint={breakpoint}
      className={cn(
        "flex shrink-0 items-center bg-topbar text-topbar-foreground desk:h-14 desk:gap-2 desk:px-4 phone:h-13 phone:pr-1.5 phone:pl-4",
        className,
      )}
      {...props}
    >
      <span className="truncate text-base font-semibold tracking-tight desk:w-56 desk:shrink-0 phone:min-w-0 phone:flex-1">
        {businessName}
      </span>
      {search && <div className="grid h-9 min-w-0 flex-[0_1_27.5rem] phone:hidden">{search}</div>}
      <div className="h-px min-w-0 flex-1 phone:hidden" />
      {searchIcon && <div className="grid size-11 shrink-0 desk:hidden">{searchIcon}</div>}
      {add && <div className="grid h-9 shrink-0 phone:size-11">{add}</div>}
      {build && <div className="flex h-9 shrink-0 items-center phone:hidden">{build}</div>}
      {askAI && <div className="flex h-9 shrink-0 items-center phone:hidden">{askAI}</div>}
      {review && (
        <div className="grid shrink-0 place-items-center desk:size-9 phone:size-11">{review}</div>
      )}
      {notificationBell && (
        <div className="grid shrink-0 place-items-center desk:size-9 phone:size-11">
          {notificationBell}
        </div>
      )}
      {userMenu && <div className="grid h-9 shrink-0 phone:h-11 phone:min-w-11">{userMenu}</div>}
    </header>
  );
}

export interface SideMenuPanelProps extends ComponentProps<"nav"> {
  /** Under the areas, at the foot, over a line: Settings. */
  foot?: ReactNode;
}

/** The menu: what it lists scrolls, its foot stays. */
export function SideMenuPanel({ foot, className, children, ...props }: SideMenuPanelProps) {
  return (
    <nav
      className={cn(
        "flex min-h-0 flex-col border-t border-topbar-foreground/10 bg-topbar p-2 text-topbar-foreground",
        className,
      )}
      {...props}
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain">{children}</div>
      {foot && (
        <div className="mt-2 shrink-0 border-t border-topbar-foreground/10 pt-2">{foot}</div>
      )}
    </nav>
  );
}

export interface SideAreaProps extends Omit<ComponentProps<"li">, "children"> {
  /** The area: a SideItem. */
  item: ReactNode;
  /** The arrow that shows its pages: a SideToggle, over the item's end. */
  toggle?: ReactNode;
  /** Its pages, when they are shown: SidePages. */
  pages?: ReactNode;
  /** A line over it. */
  line?: boolean;
}

export function SideArea({
  item,
  toggle,
  pages,
  line = false,
  className,
  ...props
}: SideAreaProps) {
  return (
    <li
      className={cn(
        "relative",
        line &&
          "mt-2 pt-2 before:absolute before:inset-x-1 before:top-0 before:h-px before:bg-topbar-foreground/10",
        className,
      )}
      {...props}
    >
      <div className="relative">
        {item}
        {toggle}
      </div>
      {pages}
    </li>
  );
}

type LinkLook = ComponentProps<"a"> & { asChild?: boolean };

/** An area's row, or a line of Settings: an icon, its words, a count. Current by `aria-current`. */
export function SideItem({
  asChild = false,
  open = false,
  className,
  ...props
}: LinkLook & {
  /** You are on one of its pages: bold. */
  open?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "a";
  return (
    <Comp
      data-slot="side-item"
      className={cn(
        "flex w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium text-topbar-foreground hover:bg-topbar-foreground/6 desk:min-h-8.5 phone:min-h-11.5 phone:text-base [&>svg]:size-4 [&>svg]:shrink-0",
        open && "font-semibold",
        HERE,
        RING,
        className,
      )}
      {...props}
    />
  );
}

/** What waits in an area: how many, over the same number of rows on its page. */
export function SideCount({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="side-count"
      className={cn(
        "min-w-5 shrink-0 rounded-full bg-side-count px-1.5 text-center text-xs font-semibold text-side-count-foreground tabular-nums",
        className,
      )}
      {...props}
    />
  );
}

/** The arrow at an area's end: shows its pages, going nowhere. */
export function SideToggle({
  open,
  className,
  ...props
}: Omit<ComponentProps<"button">, "children"> & { open: boolean }) {
  return (
    <button
      type="button"
      data-slot="side-toggle"
      aria-expanded={open}
      className={cn(
        "absolute top-0.5 right-0.5 flex size-7.5 items-center justify-center rounded-md text-topbar-muted-foreground hover:bg-topbar-foreground/6 hover:text-topbar-foreground pointer-coarse:after:absolute pointer-coarse:after:-inset-y-0.5 pointer-coarse:after:-inset-x-1.5",
        RING,
        className,
      )}
      {...props}
    >
      {open ? (
        <ChevronDownIcon className="size-4" aria-hidden />
      ) : (
        <ChevronRightIcon className="size-4" aria-hidden />
      )}
    </button>
  );
}

/** An area's pages, under it: in two columns in a phone's Menu. */
export function SidePages({ className, ...props }: ComponentProps<"ul">) {
  return (
    <ul
      className={cn(
        "desk:mt-0.5 desk:mb-1.5 desk:ml-4.25 desk:border-l desk:border-topbar-foreground/18 desk:pl-2 phone:flex phone:flex-wrap phone:pl-6.5 phone:[&>li]:w-1/2",
        className,
      )}
      {...props}
    />
  );
}

export function SidePage({ asChild = false, className, ...props }: LinkLook) {
  const Comp = asChild ? Slot.Root : "a";
  return (
    <Comp
      data-slot="side-page"
      className={cn(
        "flex w-full items-center rounded-lg px-2.5 text-left text-sm text-topbar-muted-foreground hover:bg-topbar-foreground/6 desk:min-h-7.5 desk:py-1.25 phone:min-h-11 phone:py-2 phone:text-[0.9375rem]",
        HERE,
        RING,
        className,
      )}
      {...props}
    />
  );
}

/** Over a group: of the settings, or an area of a phone's Menu with its icon (`size="area"`). */
export function SideHeading({
  size = "group",
  className,
  ...props
}: ComponentProps<"h2"> & { size?: "group" | "area" }) {
  return (
    <h2
      className={cn(
        "font-medium",
        size === "group" && "mx-2.5 mt-3.5 mb-1 text-xs text-topbar-muted-foreground",
        size === "area" &&
          "mx-2.5 mt-2.5 flex items-center gap-2.5 text-base text-topbar-foreground [&>svg]:size-4 [&>svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

/** The way back out of the settings menu, over it. */
export function SideBack({ asChild = false, className, children, ...props }: LinkLook) {
  const Comp = asChild ? Slot.Root : "a";
  return (
    <Comp
      data-slot="side-back"
      className={cn(
        "mt-0.5 mb-1 inline-flex min-h-9 items-center gap-0.5 rounded-lg py-2 pr-2.5 pl-1.5 text-sm font-medium text-topbar-foreground hover:bg-topbar-foreground/6 phone:min-h-11",
        RING,
        className,
      )}
      {...props}
    >
      {children}
    </Comp>
  );
}

/** The mark a way back starts with. */
export function SideBackMark() {
  return <ChevronLeftIcon className="size-4 shrink-0" aria-hidden />;
}

/** On a phone, the open area's pages in a row under the bar, scrolling sideways. */
export function SidePageRow({ className, ...props }: ComponentProps<"nav">) {
  return (
    <nav
      className={cn(
        "flex shrink-0 gap-4.5 overflow-x-auto border-t border-topbar-foreground/10 bg-topbar px-4 [scrollbar-width:none] desk:hidden",
        className,
      )}
      {...props}
    />
  );
}

/** One of the row's: a link, or without an address a button. */
export function SidePageTab({ asChild = false, className, children, ...props }: LinkLook) {
  return (
    <Slot.Root
      data-slot="side-page-tab"
      className={cn(
        "flex h-11 shrink-0 items-center border-b-2 border-transparent text-sm font-medium whitespace-nowrap text-topbar-muted-foreground aria-[current=page]:border-slice-current aria-[current=page]:text-topbar-foreground",
        RING,
        "focus-visible:ring-inset focus-visible:ring-offset-0",
        className,
      )}
      {...props}
    >
      {asChild ? (
        children
      ) : props.href ? (
        <a href={props.href}>{children}</a>
      ) : (
        <button type="button">{children}</button>
      )}
    </Slot.Root>
  );
}

/** Under a page's title, the other ways of seeing it: a button for each, in one row that scrolls. */
export function PageViews({ className, ...props }: ComponentProps<"nav">) {
  return (
    <nav
      data-slot="page-views"
      className={cn("-mx-1 flex max-w-full overflow-x-auto px-1 [scrollbar-width:none]", className)}
      {...props}
    />
  );
}

/** The buttons of `PageViews`, on one ground. */
export function PageViewGroup({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("inline-flex shrink-0 gap-0.5 rounded-lg bg-muted p-0.75", className)}
      {...props}
    />
  );
}

/** One of them: a link, current by `aria-current`. */
export function PageView({ asChild = false, className, ...props }: LinkLook) {
  const Comp = asChild ? Slot.Root : "a";
  return (
    <Comp
      data-slot="page-view"
      className={cn(
        "inline-flex h-7.5 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-xs phone:h-11",
        className,
      )}
      {...props}
    />
  );
}

/** How many a view has, after its words. */
export function PageViewCount({ className, ...props }: ComponentProps<"span">) {
  return <span className={cn("tabular-nums opacity-75", className)} {...props} />;
}

/** The bar along the foot of a phone: at most five, each with its words in full (U46). */
export function FootBar({ className, ...props }: ComponentProps<"nav">) {
  return (
    <nav
      className={cn(
        "flex shrink-0 border-t border-topbar-foreground/10 bg-topbar px-1 pt-1 pb-[max(0.625rem,env(safe-area-inset-bottom))] desk:hidden",
        className,
      )}
      {...props}
    />
  );
}

export interface FootBarItemProps extends Omit<LinkLook, "children"> {
  icon: ReactNode;
  label: string;
  /** You are in it. */
  current?: boolean;
  /** Something waits in it: a dot. */
  waiting?: boolean;
  /** The app's link, which the look goes on; without one, a button. */
  children?: ReactNode;
}

export function FootBarItem({
  icon,
  label,
  current = false,
  waiting = false,
  className,
  children,
  ...props
}: Omit<FootBarItemProps, "asChild">) {
  return (
    <Slot.Root
      data-slot="foot-bar-item"
      className={cn(
        "group flex h-12.5 min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-0.75 rounded-lg text-center text-[0.6875rem] leading-3.5 whitespace-nowrap",
        current ? "font-semibold text-topbar-foreground" : "text-topbar-muted-foreground",
        RING,
        className,
      )}
      {...props}
    >
      <Slot.Slottable>{children ?? <button type="button" />}</Slot.Slottable>
      <span className={cn("relative [&>svg]:size-5.25", current && "text-slice-current")}>
        {icon}
        {waiting && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-1.25 size-1.75 rounded-full bg-attention"
          />
        )}
      </span>
      <span>{label}</span>
    </Slot.Root>
  );
}

export interface SideShellProps extends Omit<ComponentProps<"div">, "children"> {
  topBar: ReactNode;
  /** The menu down the side, on a desk. */
  menu: ReactNode;
  /** The phone's row of pages. */
  pageRow?: ReactNode;
  /** The phone's Menu, when it is open: over the page, between the bar and the foot. */
  phoneMenu?: ReactNode;
  placeTabs?: ReactNode;
  page: ReactNode;
  footBar?: ReactNode;
  breakpoint?: "phone" | "desktop";
}

export function SideShell({
  topBar,
  menu,
  pageRow,
  phoneMenu,
  placeTabs,
  page,
  footBar,
  breakpoint,
  className,
  ...props
}: SideShellProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex flex-col overflow-hidden bg-background desk:h-200 phone:h-211",
        className,
      )}
      {...props}
    >
      {topBar}
      {!phoneMenu && pageRow}
      <div className="flex min-h-0 flex-1">
        <div className="grid min-h-0 w-60 shrink-0 phone:hidden">{menu}</div>
        {phoneMenu && <div className="grid min-h-0 min-w-0 flex-1 desk:hidden">{phoneMenu}</div>}
        {/* Kept while the phone's Menu is open, so what is being typed on the page stays. */}
        <div className={cn("flex min-w-0 flex-1 flex-col", phoneMenu && "phone:hidden")}>
          {placeTabs && <div className="grid shrink-0 desk:h-9.25 phone:h-11.25">{placeTabs}</div>}
          <div className="flex min-h-0 flex-1 flex-col">{page}</div>
        </div>
      </div>
      {footBar}
    </div>
  );
}
