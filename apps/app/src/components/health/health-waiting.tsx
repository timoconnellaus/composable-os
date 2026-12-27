// What waits to be read, on Today for the people who read health answers (stage 177; drawn in
// .kim/mockups/gym/health-holds/index.html, #letter-3): whose and what, the oldest first, never
// what it says. Nothing here for anyone else.
import type { CoreOutput } from "@composable-os/core";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Link } from "@tanstack/react-router";
import { formatRelative } from "#/lib/format";
import { useOp } from "#/lib/query";
import { firstNameOf } from "./health-access.ts";

type Item = CoreOutput<"health.waiting">["items"][number];

const DAY_MS = 24 * 60 * 60_000;

/** Read again every minute and on focus, as Today is. */
export function useHealthWaiting(enabled: boolean) {
  return useOp(
    "health.waiting",
    {},
    { enabled, refetchOnWindowFocus: true, refetchInterval: 60_000 },
  );
}

/** What there is to read, in a line that says nothing of it. */
export function waitingWords(item: Pick<Item, "name" | "what">): string {
  if (item.what === "letter") return `${item.name} sent a doctor's letter`;
  if (item.what === "words") return `${item.name} told you how they are`;
  return `${item.name} said yes on a health question`;
}

export function heldWords(item: Pick<Item, "held" | "everything" | "name">): string {
  if (!item.held) return "They can train meanwhile";
  return item.everything
    ? "Can't book until you've read it"
    : "Can't book some things until you've read it";
}

export function HealthWaiting({ items }: { items: Item[] }) {
  if (!items.length) return null;
  return (
    <ul className="divide-y rounded-lg border bg-card" data-cos="part:today.health">
      {items.map((item) => {
        const late = item.since !== null && Date.now() - Date.parse(item.since) > DAY_MS;
        return (
          <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="grid min-w-0 flex-1 basis-56 gap-0.5">
              <p className="text-sm font-medium">{waitingWords(item)}</p>
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {`${heldWords(item)}. Sent ${formatRelative(item.since)}`}
                {late ? <Badge variant="warning">Over a day</Badge> : null}
              </p>
            </div>
            <Button asChild size="sm" className="max-md:h-11">
              <Link
                to="/health/$id"
                params={{ id: item.id }}
                aria-label={`Read ${firstNameOf(item.name)}'s`}
              >
                Read it
              </Link>
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
