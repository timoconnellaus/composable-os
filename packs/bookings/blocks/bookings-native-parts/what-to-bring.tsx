// What to bring, on a class's or a one to one's page and on a booking's: each thing it needs with
// the ways to have it ("Got grip socks?": I have some, Borrow, Buy), what is good to know, and the
// house rules for it, in that order. Written by hand from the shared phone parts, to match the
// owner's drawings (.kim/mockups/gym/community/ "class", .kim/mockups/gym/running/ "before-3" and
// "before-4"; ADR 1770). It holds no state and no price: `useBring` gives it both.
import type { Bring, BringAsk, BringChoice } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { Check } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { Icon } from "../native-base/icon.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { theme } from "../native-base/theme.ts";

/** A heading over what belongs to it, with a quiet word beside it. */
function Section({
  label,
  note,
  children,
}: {
  label: string;
  note?: string | null;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <GroupHeading label={label} hasCount={Boolean(note)} count={note ?? ""} />
      {children}
    </View>
  );
}

function Choice({
  choice,
  divider,
  onPress,
}: {
  choice: BringChoice;
  divider: boolean;
  onPress: (() => void) | null;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      aria-checked={choice.on}
      aria-disabled={!onPress}
      accessibilityLabel={[choice.label, choice.price, choice.note].filter(Boolean).join(", ")}
      disabled={!onPress}
      onPress={onPress ?? undefined}
      style={[styles.choice, divider ? styles.divided : null]}
    >
      <View style={styles.tick}>
        {choice.on ? <Icon icon={Check} size={20} tone="text" /> : null}
      </View>
      <View style={styles.words}>
        <Text style={[styles.text, choice.on ? styles.on : null]}>{choice.label}</Text>
        {choice.note ? <Text style={styles.small}>{choice.note}</Text> : null}
      </View>
      {choice.price ? <Text style={[styles.text, styles.price]}>{choice.price}</Text> : null}
    </Pressable>
  );
}

function Ask({ ask, pick }: { ask: BringAsk; pick: Bring["pick"] }) {
  return (
    <Section label={ask.heading} note={ask.note}>
      <View accessibilityRole="radiogroup" accessibilityLabel={ask.heading} style={styles.card}>
        {ask.choices.map((choice, i) => (
          <Choice
            key={choice.way}
            choice={choice}
            divider={i > 0}
            onPress={pick ? () => pick(ask.id, choice.way) : null}
          />
        ))}
      </View>
      {ask.problem ? (
        <Text accessibilityRole="alert" style={styles.problem}>
          {ask.problem}
        </Text>
      ) : null}
    </Section>
  );
}

/** One line, with a sentence more under it when it has one. */
function Line({ text, more }: { text: string; more?: string | null }) {
  return (
    <View style={styles.line}>
      <Text style={styles.text}>{text}</Text>
      {more ? <Text style={styles.small}>{more}</Text> : null}
    </View>
  );
}

/** House rules under their heading: a class's own, or in Account the ones for one place. */
export function RuleLines({
  label,
  rules,
}: {
  label: string;
  rules: readonly { id: string; rule: string; more: string | null }[];
}) {
  return (
    <Section label={label}>
      <List>
        {rules.map((r) => (
          <Line key={r.id} text={r.rule} more={r.more} />
        ))}
      </List>
    </Section>
  );
}

export function WhatToBring({ bring }: { bring: Bring }) {
  if (bring.empty) return null;
  return (
    <>
      {bring.problem ? <Banner tone="attention" message={bring.problem} /> : null}
      {bring.asks.map((ask) => (
        <Ask key={ask.id} ask={ask} pick={bring.pick} />
      ))}
      {bring.know.length ? (
        <Section label={t("gym.classes.goodToKnow")}>
          <List>
            {bring.know.map((line) => (
              <Line key={line} text={line} />
            ))}
          </List>
        </Section>
      ) : null}
      {bring.rules.length ? (
        <RuleLines label={t("gym.bring.houseRules")} rules={bring.rules} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: theme.space.sm },
  card: { borderRadius: theme.radius, backgroundColor: theme.color.surface, overflow: "hidden" },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingHorizontal: theme.space.md,
    paddingVertical: 12,
  },
  divided: { borderTopWidth: 1, borderTopColor: theme.color.border },
  tick: { width: 20, alignItems: "center" },
  words: { flex: 1, minWidth: 0, gap: 2 },
  line: { paddingHorizontal: theme.space.md, paddingVertical: 14, gap: 2 },
  text: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 20,
    color: theme.color.text,
  },
  on: { fontWeight: "600" },
  price: { fontWeight: "600", fontVariant: ["tabular-nums"] },
  problem: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 18,
    color: theme.color.dangerText,
  },
  small: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 18,
    color: theme.color.muted,
  },
});
