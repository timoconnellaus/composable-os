// Payment method (stage 48), for the mobile app: the card is kept by the payment provider and
// changed on the website (ADR 0490, ADR 0714), so this says so and opens the business's website
// account page in the browser (`onManage`). Above it, their next payments with every amount on each
// (`owing.get`, a read, stage 160). The shell shows it only to someone who pays a subscription.
import {
  type AccountHooks,
  MANAGE_ON_WEBSITE_WORDS,
  nextPaymentWords,
} from "@composable-os/client";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { theme } from "../native-base/theme.ts";

export function PaymentMethod({
  account = {},
  onManage,
}: {
  account?: Partial<Pick<AccountHooks, "useOwing">>;
  onManage: () => void;
}) {
  const next = account.useOwing?.().data?.next ?? [];
  return (
    <View style={styles.part}>
      {next.map((payment) => (
        <Text key={payment.subscriptionId} style={[styles.body, styles.next]}>
          {nextPaymentWords(payment, next.length > 1)}
        </Text>
      ))}
      <Text style={styles.body}>
        Your card is kept by the payment provider. Change it, or see your past invoices, on the
        website.
      </Text>
      <Button label={MANAGE_ON_WEBSITE_WORDS} onPress={onManage} />
    </View>
  );
}

const styles = StyleSheet.create({
  part: { gap: theme.space.md },
  next: { fontWeight: "600" },
  body: { fontSize: theme.font.body, color: theme.color.text, fontFamily: theme.font.family },
});
