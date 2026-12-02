// An item's sheet (stage 86 Part F, U30): what one action needs and its button, nothing more. A
// side sheet 420px wide on a laptop, the list still in sight beside it; a bottom sheet on a phone.
// Expanded (⤢), the same sheet takes two thirds of the screen (all of it on a phone) and shows the
// item's sections as tabs, the action at the foot and "Open <object> page" at the top. Every word
// comes in from the caller's message file (U32).
import { Button } from "@composable-os/ui/components/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { cn } from "@composable-os/ui/lib/utils";
import { ArrowRightIcon, Maximize2Icon, Minimize2Icon, XIcon } from "lucide-react";
import type * as React from "react";

/** One of the item's sections, a tab of the expanded sheet ("Order", "Buyer", "History"). */
export interface ItemSheetSection {
  key: string;
  label: string;
  content: React.ReactNode;
}

export interface ItemSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The item: "#1042 · Jess Tan". The dialog's name. */
  title: string;
  /** A line under the title, for a screen reader too. */
  description?: string;
  /** The close button's name for a screen reader: "Close". */
  closeLabel: string;
  /** What the action needs: its fields. */
  children?: React.ReactNode;
  /** The action: its button (and a line saying what it does: "Jess gets an email…"). */
  footer: React.ReactNode;
  /** The action's name over its fields when expanded: "Mark sent". */
  actionTitle?: string;
  /** Expanded: two thirds of the screen (all of it on a phone) with the item's sections. */
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  /** The expand control's name: "Show the whole order". Needed with `sections`. */
  expandLabel?: string;
  /** Its name when expanded: "Show less". */
  collapseLabel?: string;
  /** The item's sections, as its page shows them: tabs when expanded. */
  sections?: readonly ItemSheetSection[];
  /** The tab shown (controlled); the first by default. */
  section?: string;
  onSectionChange?: (section: string) => void;
  /** The item's page, linked at the top when expanded. */
  pageHref?: string;
  /** "Open order page". */
  pageLabel?: string;
  /** Called when the page link is pressed: an app's router prevents the load and goes there. */
  onOpenPage?: (event: React.MouseEvent<HTMLAnchorElement>) => void;
  /** False keeps the list behind it usable; the sheet stays a dialog either way. */
  modal?: boolean;
  className?: string;
}

export function ItemSheet({
  open,
  onOpenChange,
  title,
  description,
  closeLabel,
  children,
  footer,
  actionTitle,
  expanded = false,
  onExpandedChange,
  expandLabel,
  collapseLabel,
  sections,
  section,
  onSectionChange,
  pageHref,
  pageLabel,
  onOpenPage,
  modal = true,
  className,
}: ItemSheetProps) {
  const canExpand = Boolean(sections?.length && onExpandedChange && expandLabel);
  // Expanded with sections and no way back (an item with no action to hold): wide, no ⤢.
  const wide = Boolean(expanded && sections?.length);
  const first = sections?.[0]?.key;
  return (
    <Sheet open={open} onOpenChange={onOpenChange} modal={modal}>
      <SheetContent
        side="right"
        showCloseButton={false}
        data-expanded={wide || undefined}
        className={cn(
          "gap-0",
          // A laptop: a side sheet, 420px, or two thirds expanded.
          wide ? "sm:w-2/3 sm:max-w-none" : "sm:w-[420px] sm:max-w-none",
          // A phone: a bottom sheet, or the whole screen expanded.
          "max-sm:inset-x-0 max-sm:w-full max-sm:border-l-0 max-sm:data-[state=open]:slide-in-from-right-0 max-sm:data-[state=open]:slide-in-from-bottom",
          wide
            ? "max-sm:h-dvh"
            : "max-sm:top-auto max-sm:h-auto max-sm:max-h-[85dvh] max-sm:rounded-t-xl max-sm:border-t",
          className,
        )}
      >
        <SheetHeader className="flex-row items-start gap-2 border-b">
          <div className="grid min-w-0 flex-1 gap-1">
            <SheetTitle className="truncate">{title}</SheetTitle>
            {description ? <SheetDescription>{description}</SheetDescription> : null}
          </div>
          {canExpand ? (
            <Button
              variant="ghost"
              size="icon-sm"
              className="max-sm:size-11"
              aria-label={wide ? (collapseLabel ?? expandLabel) : expandLabel}
              aria-expanded={wide}
              onClick={() => onExpandedChange?.(!wide)}
            >
              {wide ? <Minimize2Icon /> : <Maximize2Icon />}
            </Button>
          ) : null}
          <SheetClose asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className="max-sm:size-11"
              aria-label={closeLabel}
            >
              <XIcon />
            </Button>
          </SheetClose>
        </SheetHeader>
        {wide && sections ? (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
            {pageHref && pageLabel ? (
              <Button asChild variant="outline" className="justify-between max-sm:h-11">
                <a href={pageHref} onClick={onOpenPage}>
                  {pageLabel}
                  <ArrowRightIcon />
                </a>
              </Button>
            ) : null}
            <Tabs
              {...(section !== undefined ? { value: section } : { defaultValue: first })}
              onValueChange={onSectionChange}
            >
              <TabsList variant="line" className="max-w-full overflow-x-auto">
                {sections.map((s) => (
                  <TabsTrigger key={s.key} value={s.key} className="max-sm:min-h-11">
                    {s.label}
                  </TabsTrigger>
                ))}
              </TabsList>
              {sections.map((s) => (
                <TabsContent key={s.key} value={s.key} className="pt-2">
                  {s.content}
                </TabsContent>
              ))}
            </Tabs>
            <section
              aria-label={actionTitle ?? title}
              className="mt-auto grid gap-3 rounded-xl border p-4"
            >
              {actionTitle ? <h3 className="font-semibold text-sm">{actionTitle}</h3> : null}
              {children}
              {footer}
            </section>
          </div>
        ) : (
          <>
            <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-4">
              {children}
            </div>
            <SheetFooter className="border-t">{footer}</SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
