// The pictures of what a row is about (stage 86 step 2, U34.1): an order's items, shown as
// people know them. Up to `max` small pictures side by side, then "+2" for the rest; a thing with
// no picture shows `fallback` (an icon) in its place, so rows stay in line. The pictures say
// nothing a screen reader needs twice: the row's words name the items, so they are hidden from it
// unless `label` names the group.
import { cn } from "@composable-os/ui/lib/utils";
import type * as React from "react";

export interface Thumb {
  /** The picture's address; none shows the fallback. */
  src?: string | null;
  /** A key when two things share a picture. */
  key?: string;
}

function Thumbs({
  images,
  max = 2,
  fallback,
  label,
  className,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & {
  images: readonly Thumb[];
  /** How many pictures before "+N". */
  max?: number;
  /** Drawn where a thing has no picture (an icon). */
  fallback?: React.ReactNode;
  /** The group's name for a screen reader; left out, the pictures are decoration. */
  label?: string;
}) {
  const shown = images.slice(0, max);
  const more = images.length - shown.length;
  const box =
    "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted text-muted-foreground [&_svg]:size-4";
  return (
    <span
      data-slot="thumbs"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      className={cn("flex items-center gap-1", className)}
      {...props}
    >
      {(shown.length ? shown : [{}]).map((image: Thumb, index) => (
        <span key={image.key ?? image.src ?? `none-${index}`} className={box}>
          {image.src ? (
            <img src={image.src} alt="" loading="lazy" className="size-full object-cover" />
          ) : (
            fallback
          )}
        </span>
      ))}
      {more > 0 ? (
        <span className="pl-0.5 text-xs text-muted-foreground tabular-nums">+{more}</span>
      ) : null}
    </span>
  );
}

export { Thumbs };
