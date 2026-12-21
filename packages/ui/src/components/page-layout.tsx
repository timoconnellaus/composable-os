// The frame of every signed-in page: a fixed header region (back link, title, live count,
// actions, then optional tabs and toolbar rows) that never scrolls away, and a body that is the
// page's only scroll region. The app shell is viewport-high (h-dvh) and the window itself never
// scrolls, so there is exactly one vertical scroller per page and no nested-scroll trap on phones.
//
//   <PageLayout title="People" count={<PageCount value={6000} />} actions={…} toolbar={…}>
//     …scrolling content…
//   </PageLayout>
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

const WIDTHS = {
  sm: "max-w-2xl",
  md: "max-w-3xl",
  lg: "max-w-4xl",
  xl: "max-w-5xl",
  full: "max-w-7xl",
  /** Edge to edge, for tables. */
  fluid: "",
} as const;
/** The same widths as a length, for the header's padding (it centres its rows in that width). */
const MAX_WIDTHS = {
  sm: "42rem",
  md: "48rem",
  lg: "56rem",
  xl: "64rem",
  full: "80rem",
  fluid: "100%",
} as const;
export type PageWidth = keyof typeof WIDTHS;

/** The element a page's content scrolls in (for virtual lists inside a scrolling body). */
const ScrollElementContext = createContext<RefObject<HTMLElement | null> | null>(null);

export function useScrollElement(): RefObject<HTMLElement | null> | null {
  return useContext(ScrollElementContext);
}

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
  /** Content max width (centred). */
  width?: PageWidth;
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
  width = "full",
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
      style={{ "--page-max": MAX_WIDTHS[width] } as CSSProperties}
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
        <ScrollingBody ref={bodyRef ?? ownRef} className={bodyClassName} max={max} padded={header}>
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
 * the fill, the line under it, the padding and the gap. A long title wraps beside the actions,
 * which stay at the top (a phone at 320 px: the title in two lines beside Publish). The title, its
 * count and its addon are one group that is never narrower than 10rem before the actions go under
 * it: where they do not fit beside that (a narrow page beside the assistant's panel), the actions
 * go under the title rather than out of the page.
 */
export function PageHeader({
  title,
  count,
  description,
  titleAddon,
  back,
  actions,
  tabs,
  toolbar,
  className,
}: PageHeaderProps) {
  return (
    <header
      data-slot="page-header"
      className={cn(
        "z-10 grid shrink-0 gap-2 border-b bg-background px-[max(1rem,calc((100%-var(--page-max,80rem))/2))] py-3 sm:px-[max(1.5rem,calc((100%-var(--page-max,80rem))/2))]",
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
            {title}
          </h1>
          {count}
          {titleAddon}
        </div>
        {actions && (
          <div className="ml-auto flex shrink-0 items-center justify-end gap-2 self-start">
            {actions}
          </div>
        )}
      </div>
      {description && <div className="text-sm text-muted-foreground">{description}</div>}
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
  children,
}: {
  ref: RefObject<HTMLDivElement | null>;
  className?: string | undefined;
  max: string;
  /** false: the content's own header and body carry the page's padding and width. */
  padded: boolean;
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
              : "grid w-full min-w-0 grid-cols-1 pb-[env(safe-area-inset-bottom)]",
            className,
          )}
        >
          {children}
        </div>
      </div>
    </ScrollElementContext>
  );
}

/** The back link above a page's title: an anchor, or the router's own link (`asChild`). */
export function PageBack({
  asChild = false,
  className,
  children,
  ...props
}: ComponentProps<"a"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "a";
  return (
    <Comp
      data-slot="page-back"
      className={cn(
        "inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground",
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

/** A sticky bar for an edited form: what changed, and Save / Discard. */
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
      className="flex shrink-0 flex-wrap items-center gap-2 border-t bg-background px-[max(1rem,calc((100%-64rem)/2))] pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-[max(1.5rem,calc((100%-64rem)/2))]"
      aria-label="Unsaved changes"
      data-testid="save-bar"
    >
      <span className="text-sm text-muted-foreground">{message}</span>
      <div className="ml-auto flex items-center gap-2">{children}</div>
    </section>
  );
}

// @generated by design/tools/gen.mjs: design/library.figcraft#ListToolbar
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

// @end generated
