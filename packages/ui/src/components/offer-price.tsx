// A price with an offer on it (stage 170, ADR 2302): the usual one crossed out, the offer's beside
// it, and under them what follows, so a low price never stands without it. Words only: what is
// charged is the host's.
import { cn } from "@composable-os/ui/lib/utils";

export interface OfferPriceProps {
  /** The usual price: "$50.00". */
  usual: string;
  /** With the offer: "$14.00". */
  now: string;
  /** What each is for: "a week". */
  per?: string | undefined;
  /** What follows, or the offer's name: "for 2 payments, then $50.00". */
  after?: string | null | undefined;
  /** At the end of a row rather than its start. */
  end?: boolean;
  className?: string;
}

export function OfferPrice({ usual, now, per, after, end = false, className }: OfferPriceProps) {
  return (
    <span className={cn("flex min-w-0 flex-col", end && "items-end text-right", className)}>
      <span className={cn("flex flex-wrap items-baseline gap-x-1.5", end && "justify-end")}>
        <s className="text-sm text-muted-foreground">
          <span className="sr-only">Usually </span>
          {usual}
        </s>
        <span className="font-medium">
          <span className="sr-only">, now </span>
          {per ? `${now} ${per}` : now}
        </span>
      </span>
      {after ? <span className="text-sm text-muted-foreground">{after}</span> : null}
    </span>
  );
}
