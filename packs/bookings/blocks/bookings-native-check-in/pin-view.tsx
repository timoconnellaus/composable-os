// The check-in PIN in the gym's app (stage 96 step 9): the member chooses the 4 digits they type
// at the tablet at the door with their name, when they do not have their phone. Written by hand
// (ADR 1770). Four digits are sent to the host (`me.pin.set`), which refuses a common one: its
// reason is shown and the member starts again. The digits are never kept past the call.
import { accountErrorWords } from "@composable-os/client";
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ComponentProps, useState } from "react";
import { BackHeader } from "../native-base/back-header.tsx";
import { Keypad, type KeypadKey } from "../native-base/keypad.tsx";
import { Banner } from "../native-base/notice.tsx";
import { PinDots } from "../native-base/pin-dots.tsx";
import { Screen } from "../native-base/screen.tsx";

const PIN_LENGTH = 4;

/** The digits a key leaves: a digit added (four at most), delete takes the last away. */
export function pinNext(digits: string, key: KeypadKey): string {
  if (key === "delete") return digits.slice(0, -1);
  return digits.length >= PIN_LENGTH ? digits : digits + key;
}

export function CheckInPinScreen({
  bookings,
  onBack,
  onSet,
}: {
  bookings: Pick<BookingsHooks, "useSetPin">;
  /** Back to the member's account. */
  onBack: () => void;
  /** Called once the host has the new PIN. */
  onSet: () => void;
}) {
  const setPin = bookings.useSetPin();
  const [digits, setDigits] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const press = (key: KeypadKey) => {
    if (setPin.isPending) return;
    const next = pinNext(digits, key);
    setDigits(next);
    setProblem(null);
    if (next.length < PIN_LENGTH) return;
    setPin.mutateAsync({ pin: next }).then(
      () => {
        setDigits("");
        onSet();
      },
      (error) => {
        setDigits("");
        setProblem(accountErrorWords(error));
      },
    );
  };
  return (
    <Screen>
      <BackHeader back={t("gym.door.account")} onBack={onBack} title={t("gym.door.checkInPin")} />
      {problem ? <Banner tone="attention" message={problem} /> : null}
      <PinDots
        entered={String(digits.length) as NonNullable<ComponentProps<typeof PinDots>["entered"]>}
      />
      <Keypad onKey={press} deleteLabel="Delete" />
    </Screen>
  );
}
