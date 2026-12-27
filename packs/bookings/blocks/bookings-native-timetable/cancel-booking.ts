// Cancelling a booking, or leaving a waitlist, from its page on the phone: what the foot of the page
// offers and what a press does. Whether a cancel is in time is the host's answer, asked first and
// confirmed on the page, with what it costs. The bookings list and the calendar share it.
import type { BookingsHooks, MyBooking } from "@composable-os/pack-bookings/client";
import { askToCancel, refusalMessage } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import type { ClassViewAction } from "./class-view.tsx";
import type { LateCancel } from "./late-cancel-sheet.tsx";

const CANCEL_FAILED = "We could not cancel that just now. Check the connection and try again.";

/**
 * What waits for the member's yes on a booking's page: a cancel the host has answered for (in
 * time or late, and what it costs), or leaving the waitlist.
 */
type Asked = { bookingId: string } & (
  | {
      kind: "cancel";
      state: "cancelled" | "late_cancelled";
      message: string;
      /** The children there with them are cancelled too (stage 167). */
      withChildren: boolean;
      /** The fee it said, which the host holds the yes to. */
      fee: number | null;
      /** They were told they get a make-up class: said again if they no longer do. */
      makeUp: boolean;
    }
  | { kind: "leave" }
);

/** What was done, once the host has done it. */
export interface CancelDone {
  kind: "cancelled" | "late_cancelled" | "left";
  /** The make-up class it gave in place of the class (stage 182): what booking it back is paid with. */
  makeUpId?: string | null;
  /** What it says of it: "Mobility: Cancelled. The class is back on your membership or pass." */
  said: string;
}

export function useBookingCancel({
  bookings,
  onDone,
  onRefused,
}: {
  bookings: Pick<BookingsHooks, "useCancel" | "useLeaveWaitlist">;
  onDone: (booking: MyBooking, done: CancelDone) => void;
  /** The host refused, or could not be reached: what is on the screen may be old. */
  onRefused: () => void;
}) {
  const cancel = bookings.useCancel();
  const leave = bookings.useLeaveWaitlist();
  // What was refused, with the booking it was refused for, and what waits for the member's yes:
  // an answer that comes back after they have moved on never lands on another booking.
  const [problem, setProblem] = useState<{ bookingId: string; text: string } | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  const answering = cancel.isPending || leave.isPending;

  const refuse = (bookingId: string, text: string) => {
    setProblem({ bookingId, text });
    onRefused();
  };

  /** Asks the host what a cancel would do: in time or late, and what it costs. */
  async function askCancel(booking: MyBooking) {
    setProblem(null);
    try {
      const { answer, withChildren } = await askToCancel(cancel.mutateAsync, booking.id);
      if (answer.result === "refused") {
        refuse(booking.id, refusalMessage(answer));
      } else {
        setAsked({
          kind: "cancel",
          bookingId: booking.id,
          state: answer.state,
          message: answer.message,
          withChildren,
          fee: answer.fee ?? null,
          makeUp: Boolean(answer.makeUp),
        });
      }
    } catch {
      refuse(booking.id, CANCEL_FAILED);
    }
  }

  /** The member's yes: the cancel as the host answered it, or off the waitlist. */
  async function confirm(booking: MyBooking, sure: Asked) {
    const name = booking.title ?? "Class";
    setProblem(null);
    try {
      let done: CancelDone;
      if (sure.kind === "leave") {
        const result = await leave.mutateAsync({ bookingId: booking.id });
        if (result.result === "refused") {
          setAsked(null);
          refuse(booking.id, result.message);
          return;
        }
        done = { kind: "left", said: `${name}: you left the waitlist.` };
      } else {
        const result = await cancel.mutateAsync({
          bookingId: booking.id,
          confirm: true,
          expect: sure.state,
          ...(sure.withChildren ? { withChildren: true } : {}),
          expectFee: sure.fee ?? 0,
          ...(sure.makeUp ? { expectMakeUp: true } : {}),
        });
        if (result.result === "refused") {
          setAsked(null);
          refuse(booking.id, refusalMessage(result));
          return;
        }
        done = {
          kind: sure.state,
          makeUpId: result.makeUp?.id ?? null,
          said: `${name}: ${result.message}`,
        };
      }
      setAsked(null);
      onDone(booking, done);
    } catch {
      refuse(booking.id, CANCEL_FAILED);
    }
  }

  /** A late cancel waiting for the member's yes: what it costs, and the two ways on. */
  function lateOf(booking: MyBooking): LateCancel | null {
    if (asked?.kind !== "cancel" || asked.state !== "late_cancelled") return null;
    if (asked.bookingId !== booking.id) return null;
    return {
      message: asked.message,
      busy: answering,
      onYes: () => void confirm(booking, asked),
      onKeep: () => setAsked(null),
    };
  }

  /** What the foot of an opened booking offers, and the line that goes with it. */
  function footOf(booking: MyBooking): { line?: string; actions: ClassViewAction[] } {
    // A late one is asked in its sheet (LateCancelSheet), over the page.
    if (asked && asked.bookingId === booking.id && !lateOf(booking)) {
      const leaving = asked.kind === "leave";
      return {
        line: leaving
          ? t("gym.bookings.leaveWaitlist", { className: booking.title ?? "Class" })
          : asked.message,
        actions: [
          {
            label: leaving ? t("gym.app.class.leaveWaitlist") : t("gym.app.booking.cancel"),
            destructive: true,
            busy: answering,
            onPress: () => void confirm(booking, asked),
          },
          {
            label: leaving ? t("gym.bookings.stayOnWaitlist") : t("gym.bookings.keepBooking"),
            quiet: true,
            // Not while the yes is on its way: the answer would come back to a closed question.
            disabled: answering,
            onPress: () => setAsked(null),
          },
        ],
      };
    }
    if (booking.state === "waiting") {
      return {
        actions: [
          {
            label: t("gym.app.class.leaveWaitlist"),
            destructive: true,
            onPress: () => {
              setProblem(null);
              setAsked({ kind: "leave", bookingId: booking.id });
            },
          },
        ],
      };
    }
    // A drop-in not paid yet is not cancelled here: its hold on the place runs out by itself.
    if (booking.state !== "booked") return { actions: [] };
    if (booking.cannotCancel) return { line: t("gym.app.booking.tooLate"), actions: [] };
    return {
      actions: [
        {
          label: t("gym.app.booking.cancel"),
          destructive: true,
          busy: cancel.isPending,
          onPress: () => void askCancel(booking),
        },
      ],
    };
  }

  return {
    footOf,
    lateOf,
    /** What was refused, whichever booking it was for: over a list. */
    problem: problem?.text ?? null,
    problemOf: (booking: MyBooking) => (problem?.bookingId === booking.id ? problem.text : null),
    /** Forgets what was asked and refused: they have moved on. */
    clear: () => {
      setAsked(null);
      setProblem(null);
    },
  };
}
