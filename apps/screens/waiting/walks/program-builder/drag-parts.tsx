// What a drag draws: the name under the pointer, and the line where it would go.
import { cn } from "@composable-os/ui/lib/utils";
import { type ReactNode, type RefObject, useLayoutEffect, useState } from "react";

export function Carried({
  x,
  y,
  touch,
  picture,
  children,
}: {
  x: number;
  y: number;
  /** Under a finger, so it goes above it. */
  touch?: boolean | undefined;
  picture: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed top-0 left-0 z-50"
      style={{
        transform: touch
          ? `translate(clamp(8px, ${x}px - 50%, 100vw - 100% - 8px), calc(${y - 28}px - 100%))`
          : `translate(${x + 14}px, ${y + 10}px)`,
      }}
    >
      <div className="flex origin-top-left items-center gap-2 rounded-lg border border-border bg-card py-1.5 pr-3 pl-1.5 font-semibold text-card-foreground shadow-lg transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] starting:scale-95 starting:opacity-0 motion-reduce:starting:scale-100">
        <span className="grid size-7 place-items-center rounded-md bg-foreground text-primary">
          {picture}
        </span>
        {children}
      </div>
    </div>
  );
}

/** Where it goes if it is let go now. */
export function GapLine({
  list,
  y,
  inside,
}: {
  list: RefObject<HTMLElement | null>;
  y: number;
  inside: boolean;
}) {
  const [top, setTop] = useState<number>();
  useLayoutEffect(() => {
    if (list.current) setTop(y - list.current.getBoundingClientRect().top);
  }, [list, y]);
  return top === undefined ? null : (
    <span
      data-gap={inside ? "inside" : "outside"}
      aria-hidden
      className={cn(
        "pointer-events-none absolute top-0 right-0 z-20 h-1 rounded-full bg-foreground transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] starting:opacity-0 motion-reduce:transition-opacity",
        inside ? "left-0" : "-left-3",
      )}
      style={{ transform: `translateY(${top - 2}px)` }}
    />
  );
}
