import { cn } from "@composable-os/ui/lib/utils";

/** What marks a progression: a step for each level, rising, filled up to the one picked. */
export function Steps({ of, at }: { of: number; at: number }) {
  return (
    <span aria-hidden className="flex h-4 items-end gap-0.5">
      {Array.from({ length: of }, (_, i) => i + 1).map((step) => (
        <span
          key={step}
          className={cn("w-1 rounded-xs", step <= at ? "bg-foreground" : "bg-foreground/20")}
          style={{ height: `${30 + (70 * step) / of}%` }}
        />
      ))}
    </span>
  );
}
