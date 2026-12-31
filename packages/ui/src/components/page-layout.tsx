// The frame of every signed-in page: a fixed header region (back link, title, live count,
// actions, then optional tabs and toolbar rows) that never scrolls away, and a body that is the
// page's only scroll region. The app shell is viewport-high (h-dvh) and the window itself never
// scrolls, so there is exactly one vertical scroller per page and no nested-scroll trap on phones.
//
//   <PageLayout title="People" width="wide" count={<PageCount value={6000} />} actions={…}>
//     …scrolling content…
//   </PageLayout>
//
// `width` is the page's width, one of three by the page's kind (PAGE_WIDTHS): the header, the body
// and the save bar all read it.
//
// `scroll="none"` hands the body's height to a child that scrolls itself (DataTable, the record
// page's two panels). `footer` pins a bar under the body (a dirty form's save bar).
//
// The part knows no router: `back` is the caller's own link (a `PageBack`, `asChild` over the
// router's Link), and `bodyRef` is the scrolling body's element, for the caller's scroll memory.
// It moved here from the app in stage 95, so a block's page can use it.
import { cn } from "@composable-os/ui/lib/utils";
// (Named so the blocks' check for a capacity sum does not read "…Left…" after a "<" as one.)
import { ChevronLeftIcon as BackIcon } from "lucide-react";
import { Slot } from "radix-ui";
import {
  type ComponentProps,
  type CSSProperties,
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useRef,
} from "react";

/**
 * The three page widths (docs/screen-standards.md, "Page widths"; ADR 1316). A page's kind decides
 * which, never the person building it:
 * - `wide` fills the window, with no cap on any screen: tables and lists, boards, timetables,
 *   rosters, builders and editors.
 * - `standard` is centred, at most 1280 px: record pages, dashboards, Today, detail pages and the
 *   settings pages that hold a table.
 * - `narrow` is centred, at most 768 px: other settings and set-up pages, forms, wizards, feeds
 *   and the public pages.
 * On a phone all three are the full width with 16 px of padding.
 */
export const PAGE_WIDTHS = ["wide", "standard", "narrow"] as const;
export type PageWidth = (typeof PAGE_WIDTHS)[number];

const WIDTHS = {
  wide: "",
  standard: "max-w-7xl",
  narrow: "max-w-3xl",
} as const satisfies Record<PageWidth, string>;
/**
 * The same widths as a length: the page's `--page-max`, which the header and the save bar centre
 * their rows in, so neither can disagree with the body.
 */
export const PAGE_MAX = {
  wide: "100%",
  standard: "80rem",
  narrow: "48rem",
} as const satisfies Record<PageWidth, string>;

/** Whether a value names one of the three widths (a pack's manifest, a route's own data). */
export function isPageWidth(value: unknown): value is PageWidth {
  return typeof value === "string" && (PAGE_WIDTHS as readonly string[]).includes(value);
}

/**
 * The width for a page that is not drawn in PageLayout (a record page, the assistant, a public
 * page): the classes that centre its column, to put beside the page's own padding. Never a
 * hand-written `mx-auto max-w-*` (`pnpm lint` refuses one, scripts/check-page-widths.mjs).
 */
export function pageWidthClass(width: PageWidth): string {
  return cn("mx-auto w-full", WIDTHS[width]);
}

/** The page's `--page-max`, for a page outside PageLayout whose PageHeader or SaveBar reads it. */
export function pageWidthStyle(width: PageWidth): CSSProperties {
  return { "--page-max": PAGE_MAX[width] } as CSSProperties;
}

/** The element a page's content scrolls in (for virtual lists inside a scrolling body). */
const ScrollElementContext = createContext<RefObject<HTMLElement | null> | null>(null);

export function useScrollElement(): RefObject<HTMLElement | null> | null {
  return useContext(ScrollElementContext);
}

/**
 * What the app's frame adds to the head of the page inside it (ADR 2700). A page draws its own
 * head, and a pack's screen its own too, so the frame hands these down rather than each page asking
 * for them. Nothing given, nothing drawn: a head is then exactly what its page gives.
 */
export interface PageFrame {
  /** Beside the page's own actions, before them: the link to its area's settings. */
  settings?: ReactNode;
  /** Where the person came from: stands in for a page's own link back (`PageBack` with `href`). */
  back?: ReactNode;
  /** Under the title: the other ways the menu has of seeing the open page (`PageViews`). */
  views?: ReactNode;
  /** What the menu calls the open page. */
  name?: {
    label: string;
    /** Its earlier names, in lower case: a title that is one of them says the menu's instead. */
    was: readonly string[];
  };
}
export const PageFrameContext = createContext<PageFrame>({});

export interface PageLayoutProps {
  title: ReactNode;
  /** A live total next to the title (see PageCount). */
  count?: ReactNode;
  /** A line under the title. */
  description?: ReactNode;
  /** Elements right after the title, e.g. the saved views menu. */
  titleAddon?: ReactNode;
  /** A back link above the title: a PageBack. */
  back?: ReactNode;
  /** Right-aligned header actions. */
  actions?: ReactNode;
  /** A header row under the title: tabs. */
  tabs?: ReactNode;
  /** The last header row: filters, column picker, quick filters. */
  toolbar?: ReactNode;
  /** The page's width, by its kind (see PAGE_WIDTHS): every page says which, there is no default. */
  width: PageWidth;
  /** "body" (default): the body scrolls. "none": a child fills the body and scrolls itself. */
  scroll?: "body" | "none";
  /** Pinned under the body, e.g. a save bar. */
  footer?: ReactNode;
  /**
   * false: the content draws its own PageHeader (a screen generated from its design with
   * `--page`, whose header holds the screen's actions), so the page draws none and its body adds
   * no padding or width of its own: one title per page.
   */
  header?: boolean;
  /** The scrolling body's element (scroll "body"), for the caller's scroll memory. */
  bodyRef?: RefObject<HTMLDivElement | null>;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

export function PageLayout({
  title,
  count,
  description,
  titleAddon,
  back,
  actions,
  toolbar,
  tabs,
  width,
  scroll = "body",
  footer,
  header = true,
  bodyRef,
  className,
  bodyClassName,
  children,
}: PageLayoutProps) {
  const ownRef = useRef<HTMLDivElement>(null);
  const max = WIDTHS[width];
  return (
    <div
      className={cn("flex h-full min-h-0 flex-col", className)}
      style={pageWidthStyle(width)}
      data-page-width={width}
      data-testid="page"
    >
      {header && (
        <PageHeader
          title={title}
          count={count}
          description={description}
          titleAddon={titleAddon}
          back={back}
          actions={actions}
          tabs={tabs}
          toolbar={toolbar}
        />
      )}
      {scroll === "body" ? (
        <ScrollingBody
          ref={bodyRef ?? ownRef}
          className={bodyClassName}
          max={max}
          padded={header}
          held={width !== "wide"}
        >
          {children}
        </ScrollingBody>
      ) : (
        <div className={cn("flex min-h-0 flex-1 flex-col", bodyClassName)} data-testid="page-body">
          {children}
        </div>
      )}
      {footer}
    </div>
  );
}

export interface PageHeaderProps {
  title: ReactNode;
  /** The title says the days shown ("Week of 28 Dec"): under a menu's name for the page, it goes beside it. */
  dated?: boolean;
  /** A live total next to the title (see PageCount). */
  count?: ReactNode;
  /** A line under the title. */
  description?: ReactNode;
  /** Elements right after the title, e.g. the saved views menu. */
  titleAddon?: ReactNode;
  /** A back link above the title: a PageBack. */
  back?: ReactNode;
  /** Right-aligned header actions. */
  actions?: ReactNode;
  /** A header row under the title: tabs. */
  tabs?: ReactNode;
  /** The last header row: filters, column picker, quick filters. */
  toolbar?: ReactNode;
  className?: string;
}

/**
 * The page's head (the library's PageHeader): back link, title with its count and addon, actions,
 * a line under the title, then tabs and toolbar rows. It never scrolls away. Its rows are centred
 * in the page's width (PageLayout's `--page-max`) by its own padding, so its box is the design's:
 * the fill, the line under it, the padding and the gap; and its title starts where the body's
 * content does on a window of any width (the body's padding is inside its width, so the header
 * adds the same). A long title wraps beside the actions,
 * which stay at the top (a phone at 320 px: the title in two lines beside Publish). The title, its
 * count and its addon are one group that is never narrower than 10rem before the actions go under
 * it: where they do not fit beside that (a narrow page beside the assistant's panel), the actions
 * go under the title rather than out of the page.
 */
export function PageHeader({
  title,
  dated = false,
  count,
  description,
  titleAddon,
  back,
  actions,
  tabs,
  toolbar,
  className,
}: PageHeaderProps) {
  const { settings, name, views } = useContext(PageFrameContext);
  const days = name && dated ? title : null;
  const old = typeof title === "string" && name?.was.includes(title.trim().toLowerCase());
  const heading = name && (dated || old) ? name.label : title;
  return (
    <header
      data-slot="page-header"
      className={cn(
        "z-10 grid shrink-0 gap-2 border-b bg-background px-[max(1rem,calc((100%-var(--page-max,80rem))/2+1rem))] py-3 sm:px-[max(1.5rem,calc((100%-var(--page-max,80rem))/2+1.5rem))]",
        className,
      )}
      data-testid="page-header"
    >
      {back}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {/* The title is never squeezed narrower than its words (a phone broke "People" into
            "PEOPL" and "E"): it wraps between words, and the count and addon go under it. */}
        <div className="flex min-w-0 flex-[1_1_10rem] flex-wrap items-center gap-2">
          <h1
            className="max-w-full min-w-0 shrink-0 font-heading text-xl tracking-tight break-words outline-none sm:text-2xl"
            tabIndex={-1}
            data-page-title
          >
            {heading}
          </h1>
          {days && <p className="text-sm text-muted-foreground">{days}</p>}
          {count}
          {titleAddon}
        </div>
        {(settings || actions) && (
          <div className="ml-auto flex shrink-0 items-center justify-end gap-2 self-start">
            {settings}
            {actions}
          </div>
        )}
      </div>
      {description && <div className="text-sm text-muted-foreground">{description}</div>}
      {views}
      {tabs}
      {toolbar && (
        <div className="flex min-w-0 flex-wrap items-center gap-2" data-testid="page-toolbar">
          {toolbar}
        </div>
      )}
    </header>
  );
}

function ScrollingBody({
  ref,
  className,
  max,
  padded,
  held,
  children,
}: {
  ref: RefObject<HTMLDivElement | null>;
  className?: string | undefined;
  max: string;
  /** false: the content's own header and body carry the page's padding. */
  padded: boolean;
  /** The page is centred at a width (standard, narrow), not the window's. */
  held: boolean;
  children: ReactNode;
}) {
  return (
    <ScrollElementContext value={ref}>
      <div
        ref={ref}
        className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain [scrollbar-gutter:stable]"
        data-testid="page-body"
      >
        <div
          className={cn(
            padded
              ? cn(
                  "mx-auto grid w-full grid-cols-1 gap-4 px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6",
                  max,
                )
              : cn(
                  "grid w-full min-w-0 grid-cols-1 pb-[env(safe-area-inset-bottom)]",
                  // The content draws its own header, edge to edge, and what follows it carries
                  // its own padding: that is held to the page's width, as a padded body is.
                  held &&
                    "[&_[data-slot=page-header]~*]:mx-auto [&_[data-slot=page-header]~*]:w-full [&_[data-slot=page-header]~*]:max-w-(--page-max)",
                ),
            className,
          )}
        >
          {children}
        </div>
      </div>
    </ScrollElementContext>
  );
}

/**
 * The back link above a page's title: an anchor, or the router's own link (`asChild`). A finger's
 * press lands 12 px past its words each way, so it is 44 high and the header stays as it is drawn.
 */
export function PageBack({
  asChild = false,
  className,
  children,
  ...props
}: ComponentProps<"a"> & { asChild?: boolean }) {
  const { back } = useContext(PageFrameContext);
  // A link of the page's own to the list it belongs to. One that is the router's (`asChild`) is
  // the app's to choose, and one with its own press goes somewhere inside the page.
  if (back && !asChild && props.href !== undefined && !props.onClick) return back;
  const Comp = asChild ? Slot.Root : "a";
  return (
    <Comp
      data-slot="page-back"
      className={cn(
        "relative inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground max-sm:after:absolute max-sm:after:-inset-3 pointer-coarse:after:absolute pointer-coarse:after:-inset-3",
        className,
      )}
      {...props}
    >
      {children}
    </Comp>
  );
}

/** The mark a back link starts with. */
export function PageBackMark() {
  return <BackIcon className="size-4" aria-hidden />;
}

/**
 * A sticky bar for an edited form: what changed, and Save / Discard. It is a PageLayout's `footer`
 * and reads the page's width (`--page-max`), so Save sits over the form's edge, not wider.
 */
export function SaveBar({
  dirty,
  children,
  message = "You have unsaved changes",
}: {
  dirty: boolean;
  children: ReactNode;
  message?: ReactNode;
}) {
  if (!dirty) return null;
  return (
    <section
      data-slot="save-bar"
      className="flex shrink-0 flex-wrap items-center gap-2 border-t bg-background px-[max(1rem,calc((100%-var(--page-max,80rem))/2+1rem))] pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-[max(1.5rem,calc((100%-var(--page-max,80rem))/2+1.5rem))]"
      aria-label="Unsaved changes"
      data-testid="save-bar"
    >
      <span className="text-sm text-muted-foreground">{message}</span>
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </section>
  );
}

export interface ListToolbarProps extends Omit<ComponentProps<"div">, "children"> {
  filters?: ReactNode;
  views?: ReactNode;
  className?: string;
}

export function ListToolbar({ filters, views, className, ...props }: ListToolbarProps) {
  return (
    <div className={cn("flex flex-wrap gap-2 items-center", className)} {...props}>
      <div className="flex gap-2 items-center shrink-0 max-w-full">{filters}</div>
      <div className="min-w-0 flex-1 h-px" />
      <div className="flex gap-2 items-center shrink-0 max-w-full">{views}</div>
    </div>
  );
}
