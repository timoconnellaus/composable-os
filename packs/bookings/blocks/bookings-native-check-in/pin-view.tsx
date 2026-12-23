import { t } from "@composable-os/pack-bookings/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Keypad } from "../native-base/keypad.tsx";
import { Banner } from "../native-base/notice.tsx";
import { PinDots } from "../native-base/pin-dots.tsx";
import { Screen } from "../native-base/screen.tsx";

export interface CheckInPinViewProps {
  turnedOff?: boolean;
  count: number;
  accountBack: ComponentProps<typeof BackHeader>["onBack"];
  pinDotsEntered: ComponentProps<typeof PinDots>["entered"];
  nativeKeypadDeleteLabel: ComponentProps<typeof Keypad>["deleteLabel"];
  nativeKeypadKey: ComponentProps<typeof Keypad>["onKey"];
}

export function CheckInPinView({
  turnedOff = false,
  count,
  accountBack,
  pinDotsEntered,
  nativeKeypadDeleteLabel,
  nativeKeypadKey,
}: CheckInPinViewProps) {
  return (
    <View style={styles.root}>
      {!turnedOff ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.door.account")}
                    onBack={accountBack}
                    title={t("gym.door.checkInPin")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <PinDots entered={pinDotsEntered} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Keypad onKey={nativeKeypadKey} deleteLabel={nativeKeypadDeleteLabel} />
                </View>
              </>
            }
          </Screen>
        </View>
      ) : (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.door.account")}
                    onBack={accountBack}
                    title={t("gym.door.checkInPin")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Banner
                    tone="attention"
                    message={t("gym.door.yourPinWasTurnedOffAfter", { count })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <PinDots entered={pinDotsEntered} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Keypad onKey={nativeKeypadKey} deleteLabel={nativeKeypadDeleteLabel} />
                </View>
              </>
            }
          </Screen>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});

// The member chooses the 4-digit PIN they type at the tablet
// at the door with their name, when they do not have their phone (stage 96 step 9). Four digits
// are sent to the host (`me.pin.set`), which refuses a common one; a PIN the host turned off after
// wrong tries is chosen again the same way. The digits are never kept past the call.
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { useState } from "react";
import type { KeypadKey } from "../native-base/keypad.tsx";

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
  const press = (key: KeypadKey) => {
    if (setPin.isPending) return;
    const next = pinNext(digits, key);
    setDigits(next);
    if (next.length < PIN_LENGTH) return;
    // A refusal (a common PIN) clears the dots to start again; the design draws no words for it
    // yet (the Status).
    setPin.mutateAsync({ pin: next }).then(
      () => {
        setDigits("");
        onSet();
      },
      () => setDigits(""),
    );
  };
  return (
    <CheckInPinView
      accountBack={onBack}
      // The wrong tries that turned a PIN off are not the host's to say (it locks a device's name
      // entry, ADR 0782, not a member's PIN), so the turned-off state is not drawn and its count is
      // never shown (the Status).
      count={0}
      // The design draws none, two or four dots entered (the Status).
      pinDotsEntered={String(digits.length) as NonNullable<CheckInPinViewProps["pinDotsEntered"]>}
      nativeKeypadDeleteLabel={"Delete" /* TODO-words */}
      nativeKeypadKey={press}
    />
  );
}
