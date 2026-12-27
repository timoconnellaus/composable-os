// Late cancels and no-shows as rows (stage 164; the mock-up .kim/mockups/gym/classes, `sort` and
// `person`): who or which, what it came to and why, and "Let off". A row says everything the
// button gives back, so it is pressed where it is (U30).
import { canLetOff, type Miss, missCame } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { LetOffDialog, type LetOffHooks } from "./let-off.tsx";

export interface MissRow {
  bookingId: string;
  /** Whose it is, for the question and the button's name. */
  person: string;
  title: string;
  line: string;
  miss: Miss;
}

export function MissRows({
  bookings,
  label,
  rows,
  currency,
  onChanged,
}: {
  bookings: LetOffHooks;
  label: string;
  rows: readonly MissRow[];
  currency: string | null;
  /** Someone was let off: read again. */
  onChanged: () => void;
}) {
  const [asked, setAsked] = useState<MissRow | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  return (
    <div className="grid gap-2">
      <p role="status" className="text-sm font-medium empty:hidden">
        {said}
      </p>
      <QueueGroup
        label={label}
        count={rows.length}
        rows={rows.map((row, i) => {
          const came = missCame(row.miss, currency);
          return (
            <WorkRow
              key={row.bookingId}
              className="self-stretch"
              divider={i > 0}
              title={row.title}
              line={row.line}
              hasFact1={false}
              strongFact2={came.cost !== t("gym.misses.noCharge")}
              hasFact2={came.cost === t("gym.misses.noCharge")}
              fact2={came.cost}
              fact3={came.line}
              hasAction
              action={
                !canLetOff(row.miss) ? (
                  // As wide as the button, so what each came to lines up down the list.
                  <span className="w-19 shrink-0 phone:hidden" />
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    className="phone:self-start max-md:h-11"
                    aria-label={t("gym.misses.letOffNamed", { name: row.person })}
                    onClick={() => {
                      setSaid(null);
                      setAsked(row);
                    }}
                  >
                    {t("gym.misses.letOff")}
                  </Button>
                )
              }
            />
          );
        })}
      />
      {asked ? (
        <LetOffDialog
          bookings={bookings}
          bookingId={asked.bookingId}
          name={asked.person}
          onClose={() => setAsked(null)}
          onDone={(words) => {
            setAsked(null);
            setSaid(words);
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}
