// The member's code to check in at the door (stage 96 step 9), opened from Account in the gym's
// app: the code to scan, its digits to type instead, and the way to the check-in PIN. Written by
// hand (ADR 1770). The code is the host's (`me.code`): it changes every 30 seconds, so it is asked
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
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { QrCode } from "../bookings-native-parts/check-in-code.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

export function MyCodeView({
  problem,
  line,
  pattern,
  code,
  seconds,
  onBack,
  onPin,
}: {
  /** Why there is no code, in place of it. */
  problem?: string | null;
  /** The next class today, under the title. */
  line?: string | null;
  /** The code to scan; null while it is read. */
  pattern: ReactNode;
  code: string;
  /** The seconds until the next code. */
  seconds: number | null;
  onBack: () => void;
  onPin: () => void;
}) {
  return (
    <Screen>
      <BackHeader
        back={t("gym.door.account")}
        onBack={onBack}
        title={t("gym.door.myCode")}
        line={line || undefined}
      />
      {problem ? (
        <Banner tone="quiet" message={problem} />
      ) : pattern === null ? (
        <PageSkeleton inPage shape="record" label="your code" />
      ) : (
        <>
          <View style={styles.code}>
            {/* The code's own white, whatever the theme: a scanner reads nothing else. */}
            <View style={styles.white}>
              <View style={styles.pattern}>{pattern}</View>
            </View>
            <Text size="title">{code}</Text>
            {seconds === null ? null : (
              <Text size="small" tone="muted">
                {t("gym.app.newCodeIn", { seconds })}
              </Text>
            )}
          </View>
          <List>
            <ItemRow
              title={t("gym.door.checkInPin")}
              hasDetail={false}
              hasStatus={false}
              onPress={onPin}
            />
          </List>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  code: { gap: 12, alignItems: "center" },
  white: { padding: theme.space.md, borderRadius: 12, backgroundColor: theme.color.codeBackground },
  pattern: { height: 168, width: 168 },
});

/** How often a code that could not be read is asked for again. */
const RETRY_MS = 5000;

/** Why the code is not shown: no signal, or the host could not give it. */
function problemOf(error: unknown): string | null {
  if (!error) return null;
  return error instanceof NetworkError
    ? t("gym.door.noSignalYourCodeNeedsSignal")
    : t("gym.door.codeNotLoaded");
}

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
  /** Back to the member's account. */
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
  // One that could not be read is asked for again until it is, so the code comes back by itself.
  const failed = Boolean(code.error);
  useEffect(() => {
    if (!failed) return;
    const again = setInterval(() => refetch?.(), RETRY_MS);
    return () => clearInterval(again);
  }, [failed, refetch]);
  const own = code.data?.codes.find((c) => c.own);
  const seconds = refreshAt ? secondsUntil(refreshAt, now) : null;
  return (
    <MyCodeView
      problem={problemOf(code.error)}
      pattern={own ? <Qr value={own.payload} size={168} /> : null}
      code={own ? codeDigits(own.payload) : ""}
      seconds={seconds}
      line={nextClassLine(mine.data?.bookings, now)}
      onBack={onBack}
      onPin={onPin}
    />
  );
}
