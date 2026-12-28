// On a row to add from: it is in the workout already, and how many times when that is more than once.
import { CheckIcon } from "lucide-react";

export function InMark({ count }: { count: number | undefined }) {
  if (!count) return null;
  return (
    <span
      data-in=""
      className="mt-2 flex h-6 min-w-6 shrink-0 items-center justify-center gap-0.5 rounded-full bg-primary px-1 text-xs font-bold text-primary-foreground tabular-nums transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] starting:scale-90 starting:opacity-0 motion-reduce:starting:scale-100"
    >
      <CheckIcon aria-hidden className="size-4" strokeWidth={3} />
      <span className="sr-only">Added</span>
      {count > 1 ? <span className="pr-1">{count}</span> : null}
    </span>
  );
}
