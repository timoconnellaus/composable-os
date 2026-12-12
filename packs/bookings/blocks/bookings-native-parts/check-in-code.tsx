// A member's code to check in at the door: the code to scan, its digits to type instead, and when
// the next one comes. Written by hand from the gym file's drawing (design/apps/gym.figcraft,
// "CheckInCode"): the pattern is a QR code, which the app draws (for example with
// `react-native-qrcode-svg`), as the ticket's is (ticketing-native-ticket), so this block needs no
// package for it.
import type { ComponentType } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** Draws a QR code of `value`. */
export type QrCode = ComponentType<{ value: string; size: number }>;

export interface CheckInCodeProps {
  Qr: QrCode;
  /** What the code carries, for the door's scanner. */
  value: string;
  /** The digits to type where there is no scanner: "482 915". */
  code: string;
  /** When the next code comes, in words: "New code in 18 seconds". */
  next: string;
}

export function CheckInCode({ Qr, value, code, next }: CheckInCodeProps) {
  return (
    <View style={styles.root}>
      {/* The code's own white, whatever the theme: a scanner reads nothing else. */}
      <View style={styles.code}>
        <Qr value={value} size={168} />
      </View>
      <Text size="title">{code}</Text>
      <Text size="small" tone="muted">
        {next}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", gap: 12, alignItems: "center" },
  code: { padding: theme.space.md, borderRadius: 12, backgroundColor: theme.color.codeBackground },
});
