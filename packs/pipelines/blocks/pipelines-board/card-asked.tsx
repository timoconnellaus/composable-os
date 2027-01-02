// What the person wrote when they enquired, in their own words, which Forms answers where it is
// installed. A long one is cut short until it is asked for.
import { askedSaid, type PersonAsked } from "@composable-os/pack-pipelines/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { cn } from "../ui-utils/utils.ts";

/** About five lines on a phone: longer than this is cut, with a button for the rest. */
const LONG = 200;

export function Asked({ asked, first }: { asked: PersonAsked; first: string }) {
  const [all, setAll] = useState(false);
  const long = asked.words.length > LONG || asked.words.split("\n").length > 5;
  return (
    <figure
      className="grid gap-1 border-l-3 border-foreground pl-3.5"
      data-cos="part:pipelines.card.asked"
    >
      <figcaption className="text-sm text-muted-foreground">{askedSaid(asked, first)}</figcaption>
      <blockquote
        className={cn(
          "text-base font-semibold break-words whitespace-pre-line",
          long && !all && "line-clamp-5",
        )}
      >
        “{asked.words}”
      </blockquote>
      {long && (
        <div>
          <Button size="sm" variant="outline" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? "Show less" : "Show all"}
          </Button>
        </div>
      )}
    </figure>
  );
}
