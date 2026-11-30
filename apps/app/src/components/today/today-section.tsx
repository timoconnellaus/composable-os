// One section of Today: its heading, how much is left in it, a way to the full page, its content.
import { Badge } from "@composable-os/ui/components/badge";
import type { ReactNode } from "react";

export function TodaySection({
  id,
  title,
  count,
  action,
  children,
}: {
  id: string;
  title: string;
  /** What is left (and done), in words: "2 left · 1 done". */
  count?: string | undefined;
  /** A link to the place this section is part of. */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="grid scroll-mt-4 gap-3" aria-labelledby={`${id}-title`}>
      <div className="flex min-h-11 flex-wrap items-center gap-2">
        <h2 id={`${id}-title`} className="text-lg font-semibold outline-none" tabIndex={-1}>
          {title}
        </h2>
        {count && (
          <Badge variant="secondary" data-testid={`${id}-count`}>
            {count}
          </Badge>
        )}
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {children}
    </section>
  );
}
