// The member's code to check in at the door, in the gym's app: a QR code that changes every 30
// seconds, their next class today, and the PIN they can type at the tablet instead.
import { t } from "@composable-os/pack-bookings/messages";
import type { ComponentProps, ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

export interface MyCodeViewProps {
  noSignal?: boolean;
  line: string;
  pattern: ReactNode;
  code: string;
  seconds: number;
  detail: string;
  bookingsBack: ComponentProps<typeof BackHeader>["onBack"];
  checkInPinPress: ComponentProps<typeof ItemRow>["onPress"];
}

export function MyCodeView({
  noSignal = false,
  line,
  pattern,
  code,
  seconds,
  detail,
  bookingsBack,
  checkInPinPress,
}: MyCodeViewProps) {
  return (
    <View style={styles.root}>
      {!noSignal ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.door.bookings")}
                    onBack={bookingsBack}
                    title={t("gym.door.myCode")}
                    line={line}
                  />
                </View>
                <View style={styles.checkInCode}>
                  <View style={styles.code}>
                    <View style={styles.pattern}>{pattern}</View>
                  </View>
                  <Text size="title" tone="default" weight="regular">
                    {code}
                  </Text>
                  <Text size="small" tone="muted" weight="regular">
                    {t("gym.app.newCodeIn", { seconds })}
                  </Text>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <View style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={t("gym.door.checkInPin")}
                          hasAttention={false}
                          hasDetail
                          detail={detail}
                          hasStatus={false}
                          strongStatus={false}
                          divider={false}
                          onPress={checkInPinPress}
                        />
                      </View>
                    }
                  </List>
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
                    back={t("gym.door.bookings")}
                    onBack={bookingsBack}
                    title={t("gym.door.myCode")}
                    line={line}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Banner tone="quiet" message={t("gym.door.noSignalYourCodeNeedsSignal")} />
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
  checkInCode: {
    flexDirection: "column",
    gap: 12,
    alignItems: "center",
    alignSelf: "stretch",
    overflow: "hidden",
  },
  code: {
    flexDirection: "column",
    padding: theme.space.md,
    alignItems: "flex-start",
    backgroundColor: theme.color.white,
    borderRadius: 12,
    overflow: "hidden",
  },
  pattern: { height: 168, flexShrink: 0, width: 168 },
});

// The member's code to check in at the door (stage 96 step 9),
// in the gym's app. The code is the host's (`me.code`): it changes every 30 seconds, so it is asked
// for again when the host says (`refreshAt`), and the seconds until then are counted down here. The
// QR is drawn by the app (`Qr`, as the ticket's is). The line under the title is the member's next
// class today, from their bookings. With no signal the view says so (the code needs the host).
// Whether a PIN is set is not the host's to say yet (the Status), so the PIN row shows no state.
import { formatClock, NetworkError } from "@composable-os/client";
import {
  type BookingsHooks,
  codeDigits,
  type MyBooking,
  secondsUntil,
} from "@composable-os/pack-bookings/client";
import { useEffect, useState } from "react";
import type { QrCode } from "../bookings-native-parts/check-in-code.tsx";

/** The member's next class today that has not ended, as the line under the title says it. */
export function nextClassLine(
  bookings: readonly MyBooking[] | undefined,
  now: number,
): string | null {
  const today = new Date(now).toDateString();
  const next = (bookings ?? [])
    .filter((b) => b.state === "booked" && b.startsAt && b.endsAt && Date.parse(b.endsAt) > now)
    .filter((b) => new Date(b.startsAt as string).toDateString() === today)
    .sort((a, b) => String(a.startsAt).localeCompare(String(b.startsAt)))[0];
  if (!next?.startsAt) return null;
  return `${formatClock(next.startsAt, next.timeZone)} ${next.title ?? ""}`.trim();
}

export function MyCodeScreen({
  bookings,
  Qr,
  onBack,
  onPin,
}: {
  bookings: Pick<BookingsHooks, "useMyCode" | "useMyBookings">;
  /** Draws a QR code of a value (the app's, as for a ticket). */
  Qr: QrCode;
  /** Back to the member's bookings. */
  onBack: () => void;
  /** Opens the check-in PIN. */
  onPin: () => void;
}) {
  const code = bookings.useMyCode();
  const mine = bookings.useMyBookings({});
  const [now, setNow] = useState(() => Date.now());
  // The countdown, a second at a time; the code is asked for again when it changes.
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  const refreshAt = code.data?.refreshAt;
  const refetch = code.refetch;
  useEffect(() => {
    if (!refreshAt) return;
    const wait = Math.max(0, Date.parse(refreshAt) - Date.now()) + 250;
    const timer = setTimeout(() => refetch?.(), wait);
    return () => clearTimeout(timer);
  }, [refreshAt, refetch]);
  const own = code.data?.codes.find((c) => c.own);
  const seconds = refreshAt ? secondsUntil(refreshAt, now) : null;
  return (
    <MyCodeView
      noSignal={code.error instanceof NetworkError}
      pattern={own ? <Qr value={own.payload} size={168} /> : null}
      code={own ? codeDigits(own.payload) : ""}
      seconds={seconds ?? 30}
      detail=""
      line={nextClassLine(mine.data?.bookings, now) ?? ""}
      bookingsBack={onBack}
      checkInPinPress={onPin}
    />
  );
}
