// What comes next for the person on a card: the class they are booked into, which Bookings answers
// where it is installed, and what moves the card on without anyone, by the board's own rules.
import type { ScreenLinks } from "@composable-os/client";
import {
  classSaid,
  type PersonNextClass,
  type PipelinesWords,
} from "@composable-os/pack-pipelines/client";
import { ChevronRightIcon, ZapIcon } from "lucide-react";
import { Item } from "../ui-item/item.tsx";

export function NextClass({
  next,
  words,
  links,
}: {
  next: PersonNextClass;
  words: PipelinesWords;
  links?: ScreenLinks | undefined;
}) {
  const said = classSaid(next, words);
  const body = (
    <>
      <span
        aria-hidden
        className="flex size-12 shrink-0 flex-col items-center justify-center rounded-md bg-foreground text-background"
      >
        <span className="text-xs leading-tight">{said.weekday}</span>
        <span className="text-lg leading-tight font-semibold">{said.date}</span>
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-muted-foreground">{said.kind}</span>
        <span className="text-base font-semibold break-words">{said.what}</span>
        {said.where && <span className="break-words text-muted-foreground">{said.where}</span>}
      </span>
      {links && <ChevronRightIcon aria-hidden className="size-5 shrink-0 text-muted-foreground" />}
    </>
  );
  return (
    <Item
      asChild
      size="sm"
      variant="muted"
      className="flex-nowrap"
      data-cos="part:pipelines.card.nextClass"
    >
      {links ? (
        <a href={links.record("bookings.class", next.classId)}>{body}</a>
      ) : (
        <div>{body}</div>
      )}
    </Item>
  );
}

export function MovesTo({ words }: { words: string }) {
  return (
    <p
      className="flex items-start gap-2 text-sm text-muted-foreground"
      data-cos="part:pipelines.card.movesTo"
    >
      <ZapIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-mark-ink" />
      <span className="min-w-0">{words}</span>
    </p>
  );
}
