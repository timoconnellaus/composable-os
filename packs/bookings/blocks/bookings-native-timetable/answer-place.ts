// Saying yes or no to a place that came free (stage 165), from its page on the phone: the two
// buttons and what a press does. Whether the place is still theirs is the host's answer. The
// timetable, the bookings list and the calendar share it.
import { purchaseErrorWords, signingRefusal, withAgreements } from "@composable-os/client";
import type { BookingsHooks, MyBooking } from "@composable-os/pack-bookings/client";
import { answered, placeAsk } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import type { ClassViewAction } from "./class-view.tsx";

export function useAnswerPlace({
  bookings,
  onDone,
  onRefused,
}: {
  bookings: Pick<BookingsHooks, "useAnswerFreePlace">;
  /** Booked in, or passed on: what to say of it. */
  onDone: (booking: MyBooking, done: { booked: boolean; said: string }) => void;
  /** The host refused, or could not be reached: what is on the screen may be old. */
  onRefused: () => void;
}) {
  const answer = bookings.useAnswerFreePlace();
  // Kept with the booking it was refused for: an answer that comes back late never lands on another.
  const [problem, setProblem] = useState<{ bookingId: string; text: string } | null>(null);
  // Which of the two was pressed, so that only it says it is busy.
  const [pressed, setPressed] = useState<"yes" | "no" | null>(null);

  async function press(booking: MyBooking, yes: boolean) {
    if (answer.isPending) return;
    setProblem(null);
    setPressed(yes ? "yes" : "no");
    const refuse = (text: string) => {
      setProblem({ bookingId: booking.id, text });
      onRefused();
    };
    try {
      const outcome = await withAgreements(() =>
        answer.mutateAsync({ bookingId: booking.id, yes }),
      );
      if (outcome.kind === "due") {
        refuse(
          t("gym.waitlist.agreeFirst", {
            names: outcome.documents.map((document) => document.title).join(", "),
          }),
        );
      } else if (outcome.kind === "minor_payer") refuse(outcome.message);
      else if (outcome.value.result === "refused") refuse(outcome.value.message);
      else {
        onDone(booking, {
          booked: outcome.value.result === "booked",
          said: answered(outcome.value, booking),
        });
      }
    } catch (error) {
      refuse(
        signingRefusal(error)?.message || (purchaseErrorWords(error) ?? t("gym.waitlist.failed")),
      );
    } finally {
      setPressed(null);
    }
  }

  return {
    /**
     * The two buttons for a booking with a place to answer about; null for any other. `ready`
     * says whether how they have what it needs is said, and shows them where when it is not.
     */
    footOf(booking: MyBooking, ready: () => boolean): { actions: ClassViewAction[] } | null {
      const ask = placeAsk(booking);
      if (!ask) return null;
      return {
        actions: [
          {
            label: ask.yes,
            busy: pressed === "yes",
            disabled: pressed === "no",
            onPress: () => {
              if (ready()) void press(booking, true);
            },
          },
          {
            label: ask.no,
            quiet: true,
            busy: pressed === "no",
            disabled: pressed === "yes",
            onPress: () => void press(booking, false),
          },
        ],
      };
    },
    problemOf: (booking: MyBooking) => (problem?.bookingId === booking.id ? problem.text : null),
    clear: () => setProblem(null),
  };
}
