// The sheet an item opens in: from the right on a desktop, from the bottom on a phone. Inside a
// SideDock with room for both, it opens beside the page instead, which narrows.
//
// Written by hand from the generator's draft (design/library.figcraft#ItemSheet). Its two widths
// differ by the side the sheet comes from, which is a prop of the sheet and not a class, so the
// generator refuses the set (variant-mismatch); and a sheet is opened and closed, which a drawing
// does not say.
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { DockPanel, useSideDock } from "@composable-os/ui/components/side-dock";
import { useIsMobile } from "@composable-os/ui/hooks/use-mobile";
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface ItemSheetProps extends ComponentProps<typeof Sheet> {
  /** What the sheet is for; it names the dialog. */
  title: string;
  /** The item the sheet is about. */
  description?: string;
  /** The buttons at the foot, the main one first. */
  footer?: ReactNode;
  className?: string;
}

export function ItemSheet({
  title,
  description,
  footer,
  children,
  className,
  ...props
}: ItemSheetProps) {
  const side = useIsMobile() ? "bottom" : "right";
  const dock = useSideDock();
  if (dock && props.open) {
    return (
      <DockPanel
        title={title}
        line={description}
        footer={footer && <div className="flex flex-1 flex-col gap-2">{footer}</div>}
        onClose={() => props.onOpenChange?.(false)}
        {...(className ? { className } : {})}
      >
        {children}
      </DockPanel>
    );
  }
  return (
    <Sheet {...props}>
      <SheetContent
        data-slot="item-sheet"
        side={side}
        // With no description the dialog has nothing to be described by.
        {...(description ? {} : { "aria-describedby": undefined })}
        // On a phone the sheet hugs what it holds, at most the window below the top bar (3.5rem), as
        // the designs draw it: a long form fills it, a short one sits at the bottom.
        className={cn(side === "right" ? "sm:max-w-96" : "max-h-[calc(100dvh-3.5rem)]", className)}
      >
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          {description && <SheetDescription>{description}</SheetDescription>}
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4">{children}</div>
        {footer && <SheetFooter>{footer}</SheetFooter>}
      </SheetContent>
    </Sheet>
  );
}
