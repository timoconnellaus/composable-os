"use client";

import { cn } from "@composable-os/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import { Tabs as TabsPrimitive } from "radix-ui";
import type * as React from "react";
import {
  cloneElement,
  createContext,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

// A trigger names its panel (`aria-controls`) only while that panel is drawn. Tabs used as a
// page's navigation (the page below changes, no TabsContent) would otherwise point at an element
// that does not exist, which assistive technology and the accessibility checks refuse.
type Panels = { drawn: ReadonlySet<string>; draw: (value: string) => () => void };
const PanelsContext = createContext<Panels | null>(null);

// A trigger is drawn as its list's variant says: a line trigger carries its own underline.
type TabsVariant = "default" | "line";
const VariantContext = createContext<TabsVariant>("default");

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  const [drawn, setDrawn] = useState<ReadonlySet<string>>(() => new Set());
  const draw = useCallback((value: string) => {
    setDrawn((now) => new Set(now).add(value));
    return () =>
      setDrawn((now) => {
        const next = new Set(now);
        next.delete(value);
        return next;
      });
  }, []);
  const panels = useMemo<Panels>(() => ({ drawn, draw }), [drawn, draw]);
  return (
    <PanelsContext.Provider value={panels}>
      <TabsPrimitive.Root
        data-slot="tabs"
        data-orientation={orientation}
        orientation={orientation}
        className={cn("group/tabs flex gap-2 data-[orientation=horizontal]:flex-col", className)}
        {...props}
      />
    </PanelsContext.Provider>
  );
}

const tabsListVariants = cva(
  "group/tabs-list inline-flex w-fit items-center justify-center rounded-lg p-[3px] text-muted-foreground group-data-[orientation=horizontal]/tabs:h-9 group-data-[orientation=vertical]/tabs:h-fit group-data-[orientation=vertical]/tabs:flex-col data-[variant=line]:rounded-none",
  {
    variants: {
      variant: {
        default: "bg-muted",
        line: "gap-1 bg-transparent",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function TabsList({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & VariantProps<typeof tabsListVariants>) {
  return (
    <VariantContext.Provider value={variant ?? "default"}>
      <TabsPrimitive.List
        data-slot="tabs-list"
        data-variant={variant}
        className={cn(tabsListVariants({ variant }), className)}
        {...props}
      />
    </VariantContext.Provider>
  );
}

// What a trigger's words sit in: 29 high in a list (39 at `size="touch"`, so a line trigger with
// its underline is 44), with the focus ring.
const TRIGGER =
  "inline-flex items-center justify-center gap-1.5 rounded-md border border-transparent px-2 text-sm font-medium whitespace-nowrap text-foreground/60 transition-all dark:text-muted-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

function TabsTrigger({
  className,
  size = "default",
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger> & {
  /** Not shadcn's: `touch` is 44 high with its underline, for tabs pressed on a phone. */
  size?: "default" | "touch";
}) {
  const panels = useContext(PanelsContext);
  const variant = useContext(VariantContext);
  const unpanelled = panels && !panels.drawn.has(props.value);
  if (variant === "line") {
    // The words, then the line under them (beside them when the tabs run down the page): the
    // line is part of the trigger, so the trigger's box is all of what is drawn.
    const drawn = (words: ReactNode) => (
      <>
        <span
          data-slot="tabs-trigger-label"
          className={cn(
            TRIGGER,
            // A trigger given no padding (a record's tabs, spaced by their bar) has none round its words.
            "h-[29px] group-[.p-0]/tabs-trigger:px-0 group-[.px-0]/tabs-trigger:px-0 group-hover/tabs-trigger:text-foreground group-focus-visible/tabs-trigger:border-ring group-focus-visible/tabs-trigger:ring-[3px] group-focus-visible/tabs-trigger:ring-ring/50 group-data-[size=touch]/tabs-trigger:h-[39px] group-data-[state=active]/tabs-trigger:text-foreground group-data-[orientation=vertical]/tabs:flex-1 group-data-[orientation=vertical]/tabs:justify-start dark:group-hover/tabs-trigger:text-foreground dark:group-data-[state=active]/tabs-trigger:text-foreground",
          )}
        >
          {words}
        </span>
        <span
          data-slot="tabs-trigger-line"
          aria-hidden
          className="h-0.5 w-full shrink-0 bg-tab-current opacity-0 transition-opacity group-data-[state=active]/tabs-trigger:opacity-100 group-data-[orientation=vertical]/tabs:h-auto group-data-[orientation=vertical]/tabs:w-0.5"
        />
      </>
    );
    // With asChild the caller's element (a link) is the trigger: its own words are drawn inside it.
    const child =
      asChild && isValidElement(children)
        ? (children as ReactElement<{ children?: ReactNode }>)
        : null;
    return (
      <TabsPrimitive.Trigger
        data-slot="tabs-trigger"
        data-size={size}
        asChild={child !== null}
        {...(unpanelled ? { "aria-controls": undefined } : {})}
        className={cn(
          "group/tabs-trigger inline-flex shrink-0 flex-col gap-0.75 outline-none group-data-[orientation=vertical]/tabs:w-full group-data-[orientation=vertical]/tabs:flex-row disabled:pointer-events-none disabled:opacity-50",
          className,
        )}
        {...props}
      >
        {child ? cloneElement(child, undefined, drawn(child.props.children)) : drawn(children)}
      </TabsPrimitive.Trigger>
    );
  }
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      data-size={size}
      asChild={asChild}
      {...(unpanelled ? { "aria-controls": undefined } : {})}
      className={cn(
        TRIGGER,
        "h-[29px] flex-1 group-data-[orientation=vertical]/tabs:w-full group-data-[orientation=vertical]/tabs:justify-start hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 data-[size=touch]:h-[39px] data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm dark:hover:text-foreground dark:data-[state=active]:border-input dark:data-[state=active]:bg-input/30 dark:data-[state=active]:text-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </TabsPrimitive.Trigger>
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  const draw = useContext(PanelsContext)?.draw;
  useEffect(() => draw?.(props.value), [draw, props.value]);
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger, tabsListVariants };
