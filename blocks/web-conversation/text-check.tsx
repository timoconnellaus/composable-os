// The check before one text goes to many people (stage 98 step 4, ADR 1320): who it goes to, each
// with what was last said between them and the business, those mid-conversation first. A row
// opens that person's chat with the new text in its place, and anyone can be left out. The count
// and the money are for those who would get it.
//
// It sends nothing: the page that owns the send (a campaign) takes who is left and sends through
// its own operation. Who is left out by the host (no number, STOP, no yes to news and offers) and
// why is the host's answer (`text.preview`), shown as it is.
import {
  formatMinor,
  plural,
  type TextsHooks,
  textLastSaidWords,
  textRefusalWords,
} from "@composable-os/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemButton } from "../ui-item/item.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { cn } from "../ui-utils/utils.ts";
import { PersonTexts } from "./person-texts.tsx";

type Hooks = Pick<TextsHooks, "useTextPreview" | "useThread" | "useSendText">;

const firstOf = (name: string) => name.trim().split(/\s+/)[0] || name;

export function TextCheck({
  texts,
  words,
  personIds,
  campaign = true,
  currency,
  leftOut,
  onLeftOutChange,
  className,
}: {
  texts: Hooks;
  /** The words as written, details unfilled. */
  words: string;
  personIds: string[];
  /** A campaign asks for the person's yes to news and offers and carries the name and STOP line. */
  campaign?: boolean;
  /** The business's currency, for what it costs. Without it no money is shown. */
  currency?: string;
  /** The people the sender chose to leave out. */
  leftOut: string[];
  onLeftOutChange: (personIds: string[]) => void;
  className?: string;
}) {
  const check = texts.useTextPreview({ words, personIds, campaign, leaveOut: leftOut });
  const [open, setOpen] = useState<string | null>(null);

  if (check.isPending) return <PageSkeleton inPage shape="list" label="the check" />;
  if (check.error || !check.data) {
    return <FieldError>The check could not be loaded. Try again soon.</FieldError>;
  }
  const items = check.data.items;
  // How many get it, how long it is and what it costs are the host's answer, never worked out here.
  const { going, each, costMinor } = check.data;
  const shown = items.find((i) => i.person.id === open) ?? null;

  return (
    <div className={cn("grid gap-4 md:grid-cols-2", className)} data-cos="block:texts.check">
      <div className="grid content-start gap-2">
        <p className="text-sm" data-cos="part:texts.check.total">
          {[
            plural(going, "person", "people"),
            `${plural(each, "text")} each`,
            costMinor !== null && currency ? `about ${formatMinor(costMinor, currency)}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <ul className="grid gap-1" aria-label="Who it goes to">
          {items.map((item) => {
            const first = firstOf(item.person.name);
            const chosenOut = leftOut.includes(item.person.id);
            return (
              <li key={item.person.id} className="flex items-center gap-2">
                <ItemButton
                  className="min-w-0 flex-1 flex-col items-start gap-0.5 text-left"
                  aria-current={item.person.id === open ? "true" : undefined}
                  onClick={() => setOpen(item.person.id)}
                >
                  <span
                    className={cn(
                      "font-medium text-sm",
                      (item.leftOut || chosenOut) && "text-muted-foreground line-through",
                    )}
                  >
                    {item.person.name}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {item.leftOut
                      ? `Left out: ${textRefusalWords(item.leftOut, first)}`
                      : textLastSaidWords(item)}
                  </span>
                </ItemButton>
                {!item.leftOut && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      onLeftOutChange(
                        chosenOut
                          ? leftOut.filter((id) => id !== item.person.id)
                          : [...leftOut, item.person.id],
                      )
                    }
                  >
                    {chosenOut ? `Put ${first} back` : `Leave ${first} out`}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {shown && (
        <div className="h-[28rem] overflow-hidden rounded-md border">
          <PersonTexts
            key={shown.person.id}
            texts={texts}
            personId={shown.person.id}
            shows={shown.leftOut || leftOut.includes(shown.person.id) ? "" : shown.text}
          />
        </div>
      )}
    </div>
  );
}
