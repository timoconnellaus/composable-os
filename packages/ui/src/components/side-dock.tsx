// The place beside a page where a panel opens (the owner, 2026-12-17): the page narrows to make
// room, so what is being changed and what it is part of are both in sight and in use. Where there
// is no room for both, the panel is a sheet over the page, as before.
//
// `SideDock` goes around the page. Inside it, `DockPanel` and the ItemSheet open beside the page.
import { Button } from "@composable-os/ui/components/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { cn } from "@composable-os/ui/lib/utils";
import { XIcon } from "lucide-react";
import { Portal } from "radix-ui";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/** The narrowest a page and a panel beside it are read in, in pixels. */
const ROOM = 960;
/** Under this a panel beside the page is narrower, so the page stays readable: a laptop's width. */
const TIGHT = 1120;

const Dock = createContext<{ place: HTMLElement; tight: boolean } | null>(null);

/** The page a SideDock is around, which a card beside something on it keeps to: not the panel. */
export const dockedPageOf = (el: Element | null): Element | null =>
  el?.closest('[data-slot="side-dock-page"]') ?? null;

/** The place a panel opens in beside the page; null where there is none, or no room for it. */
export const useSideDock = () => useContext(Dock)?.place ?? null;

export interface SideDockProps {
  children: ReactNode;
  className?: string;
  /** The page's own box. */
  pageClassName?: string;
  /**
   * Whether the page scrolls inside what holds it (a screen in the admin's page). The panel then
   * stays in sight, as tall as what is scrolled; otherwise it is as tall as the page.
   */
  scrolls?: boolean;
}

/** What an element scrolls in. */
const scrollerOf = (el: HTMLElement): HTMLElement | null => {
  for (let at = el.parentElement; at; at = at.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  }
  return null;
};

export function SideDock({ children, className, pageClassName, scrolls = false }: SideDockProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<HTMLElement | null>(null);
  const [room, setRoom] = useState(false);
  const [tight, setTight] = useState(false);
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const scroller = scrolls ? scrollerOf(el) : null;
    const measure = () => {
      setRoom(el.clientWidth >= ROOM);
      setTight(el.clientWidth < TIGHT);
      if (scroller) setHeight(scroller.clientHeight);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    if (scroller) watch.observe(scroller);
    return () => watch.disconnect();
  }, [scrolls]);
  const dock = useMemo(() => (room && place ? { place, tight } : null), [room, place, tight]);
  return (
    <Dock.Provider value={dock}>
      <div ref={frame} data-slot="side-dock" className={cn("flex w-full", className)}>
        <div data-slot="side-dock-page" className={cn("min-w-0 flex-1", pageClassName)}>
          {children}
        </div>
        <div
          ref={setPlace}
          className={cn("shrink-0 empty:hidden", scrolls && "sticky top-0 self-start")}
          style={{ height: scrolls ? height : "100%" }}
        />
      </div>
    </Dock.Provider>
  );
}

export interface DockPanelProps {
  title: ReactNode;
  /** A line under the title: what the panel is about. */
  line?: ReactNode;
  /** Before the title: a picture of who it is about, or the way back. */
  leading?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  onClose: () => void;
  /** 384 pixels wide, or 432 for a form; 320 and 384 where the page would be squeezed (a laptop). */
  size?: "default" | "wide";
  /** The id of the field to start in; the panel itself when left out. */
  focus?: string;
  className?: string;
}

/** A panel beside the page, or a sheet over it where there is no room. */
export function DockPanel(props: DockPanelProps) {
  const {
    title,
    line,
    leading,
    footer,
    children,
    onClose,
    size = "default",
    focus,
    className,
  } = props;
  const dock = useSideDock();
  if (dock)
    return (
      <Portal.Root container={dock} className="h-full">
        <Beside {...props} />
      </Portal.Root>
    );
  return (
    <Sheet open modal={false} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        size={size === "wide" ? "wide" : "default"}
        className={cn("w-full gap-0 max-md:border-l-0", className)}
        {...(line ? {} : { "aria-describedby": undefined })}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          const field = focus ? document.getElementById(focus) : null;
          (field ?? (e.currentTarget as HTMLElement | null))?.focus();
        }}
        // Another panel opened as this one closed: focus stays in it. Sent back to what opened
        // this one, it would be outside the new panel, which closes when focus leaves it.
        onCloseAutoFocus={(e) => {
          if (document.querySelector('[role="dialog"][data-state="open"]')) e.preventDefault();
        }}
      >
        <SheetHeader className={cn("border-b", leading && "flex-row items-center gap-3")}>
          {leading}
          <div className="flex min-w-0 flex-col gap-1.5">
            <SheetTitle className="text-lg">{title}</SheetTitle>
            {line ? (
              <SheetDescription asChild>
                <div>{line}</div>
              </SheetDescription>
            ) : null}
          </div>
        </SheetHeader>
        <SheetBody className="gap-6 py-4">{children}</SheetBody>
        {footer ? <SheetFooter className="flex-row border-t">{footer}</SheetFooter> : null}
      </SheetContent>
    </Sheet>
  );
}

function Beside({
  title,
  line,
  leading,
  footer,
  children,
  onClose,
  size = "default",
  focus,
  className,
}: DockPanelProps) {
  const panel = useRef<HTMLElement>(null);
  const tight = useContext(Dock)?.tight ?? false;
  const id = useId();
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    const field = focus ? document.getElementById(focus) : null;
    (field ?? panel.current)?.focus({ preventScroll: true });
    return () => {
      // Back to what opened it, unless the person has moved on to something else.
      if (!document.activeElement || document.activeElement === document.body) was?.focus?.();
    };
  }, [focus]);
  return (
    <aside
      ref={panel}
      data-slot="dock-panel"
      tabIndex={-1}
      aria-labelledby={id}
      className={cn(
        "flex h-full flex-col border-l bg-background outline-none",
        size === "wide" ? (tight ? "w-96" : "w-108") : tight ? "w-80" : "w-96",
        className,
      )}
      onKeyDown={(e) => {
        // A menu or a list open inside it takes the first Escape.
        if (e.key === "Escape" && !e.defaultPrevented && panel.current?.contains(e.target as Node))
          onClose();
      }}
    >
      <div className={cn("flex items-start gap-2 border-b p-4", leading && "gap-3")}>
        {leading}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 id={id} className="text-lg font-semibold">
            {title}
          </h2>
          {line ? <div className="text-sm text-muted-foreground">{line}</div> : null}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          className="-mt-1 -mr-1 shrink-0 text-muted-foreground"
          aria-label="Close"
          onClick={onClose}
        >
          <XIcon />
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4">{children}</div>
      {footer ? <div className="flex gap-2 border-t p-4">{footer}</div> : null}
    </aside>
  );
}
