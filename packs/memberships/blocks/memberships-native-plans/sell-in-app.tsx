// Joining a plan or buying a pass in the app (stage 171, ADR 2310): the steps between the press and
// the payment. What must be agreed to first (stage 44) and a date of birth (stage 144) are the
// host's answers, each asked for on its own screen, then the press is tried again; so is a parent's
// signature for a child (stage 163), who may be the one it is for: the parent pays. A plan opens
// the payment provider's page, where its first payment and contract are said; a pass, or a plan
// paid once, is an order (the native-pay block). Whether the business takes cards in the app, and
// whether this is used in person, are the host's: it refuses anything else whatever is shown here.
import {
  type AgeRefusal,
  type AgreementsHooks,
  ageRefusal,
  asksBirthDate,
  PAY_WORDS,
  type PayInApp,
  purchaseErrorWords,
  type RefusedDocument,
  type SigningHooks,
  type SigningRefusal,
  signingHooksOf,
  signingRefusal,
  whoRefusal,
  withAgreements,
} from "@composable-os/client";
import type { MembershipsHooks } from "@composable-os/pack-memberships/client";
import {
  needsRefusalWords,
  refusalWords,
  takenWords,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { type ReactNode, useState } from "react";
import { AgreementStep } from "../native-agree/agreement-step.tsx";
import type { AskHooks } from "../native-agree/ask-guardian.tsx";
import { BirthDateStep } from "../native-birth-date/birth-date-step.tsx";
import { SignStep } from "../native-family/sign-step.tsx";
import { PayStep } from "../native-pay/pay-step.tsx";

/** What is for sale: a plan paid for again and again, or something paid for once. */
export interface ForSale {
  object: string;
  id: string;
  priceId?: string;
  /** Costs nothing: it is taken, with no payment page (ADR 2471). */
  free?: boolean;
  /** Paid for once: a pass, or a plan paid upfront. */
  once: boolean;
  name: string;
  /** Under its name on the pay page: what it gives. */
  detail?: string;
  /** The child of theirs it is for; left out: themselves. */
  personId?: string;
  /** That child's name, for what is said once it is theirs. */
  personName?: string | null;
}

export interface SellProps {
  /** Null: the app takes no cards, so only what is free is given here. */
  pay: PayInApp | null;
  /** For what must be agreed to first. Without it, the refusal is only named. */
  agreements?: (Pick<AgreementsHooks, "useDue" | "useAccept"> & Partial<AskHooks>) | undefined;
  memberships: Partial<Pick<MembershipsHooks, "useGiveBirthDate" | "useTakePass">> &
    Partial<SigningHooks>;
}

/** Stands in for the app's payment while it takes no cards: nothing is ever paid with it. */
const noCards = (): never => {
  throw new Error("The app takes no cards");
};
const NO_CARDS = {
  useStartInApp: () => ({ mutateAsync: noCards }),
  useJoinInApp: () => ({ join: noCards }),
} as unknown as PayInApp["hooks"];

export function SellInApp({
  pay,
  agreements,
  memberships,
  what,
  onSaid,
  children,
}: SellProps & {
  what: ForSale;
  /** It is paid for, or its payment is on the way, in words. */
  onSaid: (words: string) => void;
  /** The page it is sold on, with the press that starts it. */
  children: (sale: { press: () => void; busy: boolean; problem: string | null }) => ReactNode;
}) {
  const hooks = pay?.hooks ?? NO_CARDS;
  const start = hooks.useStartInApp();
  const plan = hooks.useJoinInApp();
  const take = memberships.useTakePass?.();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [due, setDue] = useState<RefusedDocument[] | null>(null);
  const [birth, setBirth] = useState<(AgeRefusal & { personId: string }) | null>(null);
  const [signs, setSigns] = useState<SigningRefusal | null>(null);
  const signing = signingHooksOf(memberships);
  const [order, setOrder] = useState<string | null>(null);

  const paid = () => {
    const { name, personName: who } = what;
    if (who) {
      onSaid(
        t(what.once ? "gym.memberships.app.paidThem" : "gym.memberships.app.joinedThem", {
          name,
          who,
        }),
      );
    } else {
      onSaid(t(what.once ? "gym.memberships.app.paid" : "gym.memberships.app.joined", { name }));
    }
  };

  async function press() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const price = what.priceId ? { priceId: what.priceId } : {};
      const outcome = await withAgreements(async () => {
        if (what.free && take) {
          await take.mutateAsync({
            passTypeId: what.id,
            ...(what.personId ? { forPersonId: what.personId } : {}),
          });
          return { result: "taken" as const };
        }
        if (!pay) return noCards();
        if (!what.once) {
          return plan.join(pay.sheet, {
            plan: { object: what.object, id: what.id },
            ...price,
            ...(what.personId ? { holderPersonId: what.personId } : {}),
          });
        }
        const made = await start.mutateAsync({
          lines: [{ object: what.object, id: what.id, ...price }],
          ...(what.personId ? { forPersonId: what.personId } : {}),
        });
        return { result: "order" as const, id: made.id };
      });
      setBirth(null);
      setSigns(null);
      if (outcome.kind === "due") {
        if (agreements) setDue(outcome.documents);
        else
          setProblem(
            t("gym.memberships.app.agreeFirst", {
              titles: outcome.documents.map((d) => d.title).join(", "),
            }),
          );
        return;
      }
      setDue(null);
      if (outcome.kind === "minor_payer") {
        setProblem(outcome.message);
        return;
      }
      const answer = outcome.value;
      if (answer.result === "taken") {
        onSaid(t("gym.memberships.passes.taken", { name: what.name }));
      } else if (answer.result === "order") setOrder(answer.id);
      else if ((answer.result === "paid" || answer.result === "paying") && answer.waits) {
        // A health answer holds them (stage 177): nothing is taken until they can train.
        onSaid(
          t(what.personId ? "gym.memberships.app.theyWait" : "gym.memberships.app.youWait", {
            name: what.name,
          }),
        );
      } else if (answer.result === "paid") paid();
      else if (answer.result === "paying") onSaid(PAY_WORDS.late);
      else setProblem(answer.words);
    } catch (error) {
      setDue(null);
      setBirth(null);
      setSigns(null);
      const age = ageRefusal(error);
      const sign = signingRefusal(error);
      if (asksBirthDate(age)) setBirth(age);
      else if (sign && signing) setSigns(sign);
      else {
        const details = (error as { details?: { rule?: unknown; reason?: unknown } }).details;
        setProblem(
          age?.message ??
            whoRefusal(error)?.message ??
            needsRefusalWords(error) ??
            takenWords(error) ??
            purchaseErrorWords(error) ??
            refusalWords(details),
        );
      }
    } finally {
      setBusy(false);
    }
  }

  if (order && pay) {
    return (
      <PayStep
        pay={pay}
        // Nothing is held for them: nobody else is kept from it meanwhile.
        order={{ id: order, minutes: null }}
        what={[{ title: what.name, detail: what.detail ?? "" }]}
        back={what.name}
        onBack={() => setOrder(null)}
        onPaid={paid}
        onGone={(words) => {
          setOrder(null);
          setProblem(words);
        }}
        onPaying={onSaid}
      />
    );
  }
  if (due && agreements) {
    return (
      <AgreementStep
        agreements={agreements}
        documents={due}
        back={what.name}
        onBack={() => setDue(null)}
        submitLabel={t(
          what.free ? "gym.memberships.app.agreeAndGet" : "gym.memberships.app.agreeAndPay",
        )}
        onAgreed={() => press()}
      />
    );
  }
  if (signs && signing) {
    return (
      <SignStep
        asked={signs}
        hooks={signing}
        back={what.name}
        onBack={() => setSigns(null)}
        onSigned={() => press()}
      />
    );
  }
  if (birth && memberships.useGiveBirthDate) {
    return (
      <BirthDateStep
        asked={birth}
        hooks={{ useGiveBirthDate: memberships.useGiveBirthDate }}
        back={what.name}
        onBack={() => setBirth(null)}
        onGiven={() => press()}
      />
    );
  }
  return children({ press: () => void press(), busy, problem });
}
