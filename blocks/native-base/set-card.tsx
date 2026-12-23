// The set a person is on, opened as a card in the brand's edge: its name, a line beside it (last
// time), what they change (a stepper for each number, under its label) and its one action.
// Written by hand from the agreed mock-up "Gym members' app in two themes" (ADR 1770).
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

export interface SetCardField {
  /** What the number is: "Weight". */
  label: string;
  /** Its control: a Stepper. */
  control: ReactNode;
}

export function SetCard({
  title,
  line,
  fields = [],
  action,
}: {
  /** "Set 2". */
  title: string;
  /** Beside it: "Last time 5 @ 65 kg". */
  line?: string | null;
  /** The numbers to change, side by side. */
  fields?: SetCardField[];
  /** The card's one action: a Button. */
  action: ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        {line ? <Text style={styles.line}>{line}</Text> : null}
      </View>
      {fields.length ? (
        <View style={styles.fields}>
          {fields.map((field) => (
            <View key={field.label} style={styles.field}>
              <Text style={styles.label}>{field.label}</Text>
              {field.control}
            </View>
          ))}
        </View>
      ) : null}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: "stretch",
    gap: 12,
    padding: 12,
    borderRadius: theme.radius * 1.5,
    borderWidth: 1,
    borderColor: theme.color.primary,
    backgroundColor: theme.color.surface,
  },
  head: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: theme.space.sm,
  },
  title: {
    fontFamily: theme.font.headingFamily,
    fontWeight: theme.font.headingWeight,
    textTransform: theme.font.headingCase,
    fontSize: theme.font.sectionHead,
    lineHeight: 20,
    color: theme.color.text,
  },
  line: {
    flexShrink: 1,
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 17,
    color: theme.color.muted,
    textAlign: "right",
  },
  fields: { flexDirection: "row", gap: 12 },
  field: { flex: 1, minWidth: 0, gap: theme.space.xs },
  label: {
    fontFamily: theme.font.family,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: theme.color.muted,
  },
});
