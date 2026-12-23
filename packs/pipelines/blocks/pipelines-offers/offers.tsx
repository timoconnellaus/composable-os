// A person's answer to offers by text (marketing, in a trade's words): yes or no with where it
// came from, when and the words they were shown, or not asked, with the button that records what
// they say now, unless they stopped these themselves. One part, drawn wherever staff see the person: a card's sheet, a job's page.
import { formatDayTime } from "@composable-os/client";
import {
  capital,
  type OffersAnswer,
  offersRecord,
  type PipelinesHooks,
  type PipelinesWords,
} from "@composable-os/pack-pipelines/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { FieldError } from "../ui-field/field.tsx";

/** They stopped these themselves: only they can say yes again. */
const STOPS = new Set(["stop_link", "stop_reply"]);

/** The answer in a line: "Yes · Asked by Sam · Tue 1 Dec". */
function offersWords(offers: OffersAnswer | undefined, words: PipelinesWords): string {
  if (!offers?.answer) return "Not asked";
  return [
    offers.answer === "yes" ? "Yes" : words.no,
    offers.from,
    offers.at ? formatDayTime(offers.at, { weekday: "short", year: false }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function OffersByText({
  words,
  pipelines,
  personId,
  firstName,
  disabled = false,
  onRecorded,
}: {
  words: PipelinesWords;
  pipelines: Pick<PipelinesHooks, "useOffers" | "useRecordOffers">;
  personId: string;
  /** Who staff ask; left out, the customer (or the product's own word for one). */
  firstName?: string;
  disabled?: boolean;
  /** Their answer was kept: a text waiting for a yes may have gone, or been taken off. */
  onRecorded?: () => void | Promise<unknown>;
}) {
  const offers = pipelines.useOffers(personId);
  const record = pipelines.useRecordOffers();
  const [asking, setAsking] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const answer = offers.data?.items[0];

  async function answered(value: "yes" | "no") {
    setAsking(false);
    setRefused(null);
    try {
      await record.mutateAsync(offersRecord(personId, value, words.offersQuestion));
    } catch {
      setRefused("The answer could not be saved. Try again soon.");
      return;
    }
    await offers.refetch?.();
    await onRecorded?.();
  }

  if (offers.isPending) return null;
  if (!offers.data) {
    return <FieldError>The answer about {words.offers} could not be loaded.</FieldError>;
  }
  return (
    <div className="grid gap-2" data-cos="part:pipelines.offersByText">
      <div className="flex items-center gap-3 text-sm">
        <span className="w-20 shrink-0 text-muted-foreground">{capital(words.offers)}</span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span>{answer?.stopped ? "Replied STOP: no texts" : offersWords(answer, words)}</span>
          {answer?.answer === "yes" && answer.wording && !answer.stopped && (
            <span className="text-xs text-muted-foreground">Shown: “{answer.wording}”</span>
          )}
        </span>
        {!answer?.stopped && !(answer?.how && STOPS.has(answer.how)) && (
          <Button
            size="sm"
            variant="outline"
            disabled={disabled || record.isPending}
            onClick={() => setAsking(true)}
          >
            {answer?.answer ? "Change answer" : "Record answer"}
          </Button>
        )}
      </div>
      {refused && <FieldError>{refused}</FieldError>}
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{capital(words.offers)}</DialogTitle>
            <DialogDescription>
              Ask {firstName ?? `the ${words.person}`}: “{words.offersQuestion}”
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => void answered("no")}>
              {words.no}
            </Button>
            <Button onClick={() => void answered("yes")}>{words.yes}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
