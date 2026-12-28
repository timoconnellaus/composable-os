// Booking an event in the app (stage 183): the steps between the press and the place. What must be
// agreed to first, for the buyer and each child they bring, a date of birth and a parent's
// signature are the host's answers, each asked for on its own screen, then the press is tried
// again. Free places are had at once; anything to pay goes to the payment step (native-pay).
import {
  type AgeRefusal,
  type AgreementsHooks,
  ageRefusal,
  asksBirthDate,
  minutesHeld,
  type PayInApp,
  type RefusedDocument,
  type SigningHooks,
  type SigningRefusal,
  signingHooksOf,
  signingRefusal,
  withAgreements,
} from "@composable-os/client";
import type { EventChoice, TicketingHooks } from "@composable-os/pack-ticketing/client";
import { bookingProblem } from "@composable-os/pack-ticketing/client";
import { t } from "@composable-os/pack-ticketing/messages";
import { type ReactNode, useState } from "react";
import { AgreementStep } from "../native-agree/agreement-step.tsx";
import type { AskHooks } from "../native-agree/ask-guardian.tsx";
import { BirthDateStep } from "../native-birth-date/birth-date-step.tsx";
import { SignStep } from "../native-family/sign-step.tsx";
import { type HeldOrder, PayStep } from "../native-pay/pay-step.tsx";

export interface BookProps {
  pay: PayInApp;
  /** For what must be agreed to first. Without it, the refusal is only named. */
  agreements?: (Pick<AgreementsHooks, "useDue" | "useAccept"> & Partial<AskHooks>) | undefined;
  ticketing: Pick<TicketingHooks, "useGiveBirthDate"> & Partial<SigningHooks>;
}

export function BookInApp({
  pay,
  agreements,
  ticketing,
  choice,
  name,
  when,
  onBooked,
  onPaying,
  children,
}: BookProps & {
  choice: EventChoice;
  /** The event's name and when it is, for the payment step. */
  name: string;
  when: string;
  onBooked: () => void;
  /** The payment is on its way and the host has not heard yet, in words. */
  onPaying: (words: string) => void;
  /** The page it is booked on, with the press that starts it. */
  children: (book: { press: () => void; busy: boolean; problem: string | null }) => ReactNode;
}) {
  const start = pay.hooks.useStartInApp();
  const { pay: payFor } = pay.hooks.usePayFor();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [due, setDue] = useState<RefusedDocument[] | null>(null);
  const [birth, setBirth] = useState<(AgeRefusal & { personId: string }) | null>(null);
  const [signs, setSigns] = useState<SigningRefusal | null>(null);
  const [order, setOrder] = useState<HeldOrder | null>(null);
  const signing = signingHooksOf(ticketing);

  async function press() {
    if (busy) return;
    setProblem(null);
    const line = choice.ready();
    if (!line) return;
    setBusy(true);
    try {
      const outcome = await withAgreements(() => start.mutateAsync({ lines: [line] }));
      setBirth(null);
      setSigns(null);
      if (outcome.kind === "due") {
        if (agreements) setDue(outcome.documents);
        else setProblem(outcome.documents.map((d) => d.title).join(", "));
        return;
      }
      setDue(null);
      if (outcome.kind === "minor_payer") {
        setProblem(outcome.message);
        return;
      }
      const made = outcome.value;
      if (made.total > 0) {
        setOrder({ id: made.id, minutes: minutesHeld(made.expiresAt) });
        return;
      }
      // Nothing to pay: the host books it at once.
      const paid = await payFor(
        pay.sheet,
        { id: made.id },
        { savedCard: false, credit: false, amount: 0 },
      );
      if (paid.result === "paid") onBooked();
      else setProblem("words" in paid ? paid.words : t("event.problem"));
    } catch (error) {
      setDue(null);
      setBirth(null);
      setSigns(null);
      const age = ageRefusal(error);
      const sign = signingRefusal(error);
      if (asksBirthDate(age)) setBirth(age);
      else if (sign && signing) setSigns(sign);
      else setProblem(bookingProblem(error));
    } finally {
      setBusy(false);
    }
  }

  if (order) {
    return (
      <PayStep
        pay={pay}
        order={order}
        what={[{ title: name, detail: when }]}
        back={name}
        onBack={() => setOrder(null)}
        onPaid={onBooked}
        onGone={(words) => {
          setOrder(null);
          setProblem(words);
        }}
        onPaying={onPaying}
      />
    );
  }
  if (due && agreements) {
    return (
      <AgreementStep
        agreements={agreements}
        documents={due}
        back={name}
        onBack={() => setDue(null)}
        submitLabel={t("event.agreeAndBook")}
        onAgreed={() => press()}
      />
    );
  }
  if (signs && signing) {
    return (
      <SignStep
        asked={signs}
        hooks={signing}
        back={name}
        onBack={() => setSigns(null)}
        onSigned={() => press()}
      />
    );
  }
  if (birth) {
    return (
      <BirthDateStep
        asked={birth}
        hooks={ticketing}
        back={name}
        onBack={() => setBirth(null)}
        onGiven={() => press()}
      />
    );
  }
  return children({ press: () => void press(), busy, problem });
}
