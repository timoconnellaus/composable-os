// A photo with its caption, in three sizes, which can be ticked to pick it or leave it out.
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps } from "react";

export interface PhotoProps extends Omit<ComponentProps<"div">, "children"> {
  size?: "sm" | "md" | "lg";
  pick?: "none" | "picked" | "left out";
  picture?: string;
  hasCaption?: boolean;
  caption?: string;
  checkboxProps?: Partial<ComponentProps<typeof Checkbox>> & {
    [key: `data-${string}`]: string | undefined;
  };
  className?: string;
}

export function Photo({
  size = "sm",
  pick = "none",
  picture,
  hasCaption = true,
  caption,
  checkboxProps,
  className,
  ...props
}: PhotoProps) {
  // A photo that can be ticked is its tick box's label: pressing anywhere on it ticks it.
  const Picture = pick === "none" ? "div" : "label";
  return (
    <div className={cn("flex flex-col gap-1.5 items-start", className)} {...props}>
      <Picture
        className={cn(
          "shrink-0 self-stretch bg-muted bg-cover bg-center rounded-sm",
          size === "sm" && "h-18",
          pick !== "none" && "flex p-2 items-start overflow-hidden",
          size === "md" && "h-31.5",
          size === "lg" && "h-49.5",
        )}
        style={picture ? { backgroundImage: `url(${picture})` } : undefined}
      >
        {pick !== "none" &&
          (pick === "picked" ? (
            <Checkbox
              className="w-4 shrink-0 h-4"
              defaultChecked
              aria-label={caption}
              {...checkboxProps}
            />
          ) : (
            <Checkbox className="w-4 shrink-0 h-4" aria-label={caption} {...checkboxProps} />
          ))}
      </Picture>
      {hasCaption && <span className="self-stretch text-xs text-muted-foreground">{caption}</span>}
    </div>
  );
}
