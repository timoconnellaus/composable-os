// Credit (stage 155), for the mobile app: what the signed-in customer has to spend with the
// business, what is kept for an order they haven't paid yet, what runs out next, and what went in
// and out, newest first, in plain words. A child they act for has their own (credit.mine: their
// own and their children's, never another member's). A gift card's code is added here, which is no
// purchase; spending credit is a checkout's, on the website (ADR 0714). Laid out as the payments list of
// .kim/mockups/gym/gym-credit/member.html (`?s=member`).
import {
  accountDay,
  CREDIT_NOT_CASH_WORDS,
  type CreditHooks,
  creditErrorWords,
  creditNotes,
  formatDay,
  formatMinor,
  type PersonCredit,
  signedMoney,
} from "@composable-os/client";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Field, Form } from "../native-base/field.tsx";
import { List } from "../native-base/list.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { theme } from "../native-base/theme.ts";

type Hooks = Pick<CreditHooks, "useCredit" | "useAddGiftCard">;

/** How many lines show before "Show everything". */
const FIRST = 5;

export function YourCredit({ credit }: { credit: Hooks }) {
  const mine = credit.useCredit();
  if (mine.isPending) return <ActivityIndicator color={theme.color.muted} />;
  if (mine.error || !mine.data) {
    return (
      <View style={styles.part}>
        <Text style={styles.body} accessibilityRole="alert">
          We could not load your credit.
        </Text>
        <Button quiet label="Try again" onPress={() => mine.refetch?.()} />
      </View>
    );
  }
  const { currency, people, giftCards } = mine.data;
  if (!currency) return <Text style={styles.muted}>You have no credit yet.</Text>;
  const shown = people.filter((p) => p.self || p.balance > 0 || p.held > 0 || p.history.length);
  return (
    <View style={styles.groups}>
      {shown.map((person) => (
        <OnePerson
          key={person.personId}
          person={person}
          currency={currency}
          named={shown.length > 1}
        />
      ))}
      <Text style={styles.muted}>{CREDIT_NOT_CASH_WORDS}</Text>
      {giftCards ? <AddGiftCard credit={credit} people={people} onAdded={mine.refetch} /> : null}
    </View>
  );
}

function OnePerson({
  person,
  currency,
  named,
}: {
  person: PersonCredit;
  currency: string;
  /** More than one person has credit: say whose this is. */
  named: boolean;
}) {
  const [all, setAll] = useState(false);
  const lines = all ? person.history : person.history.slice(0, FIRST);
  return (
    <View style={styles.part}>
      {named ? (
        <Text style={styles.heading} accessibilityRole="header">
          {person.self ? "You" : person.name}
        </Text>
      ) : null}
      <Text style={styles.balance}>{`${formatMinor(person.balance, currency)} to spend`}</Text>
      {creditNotes(person, currency).map((note) => (
        <Text key={note} style={styles.body}>
          {note}
        </Text>
      ))}
      {lines.length ? (
        <List>
          {lines.map((line) => (
            <View key={line.id} style={styles.line}>
              <View style={styles.words}>
                <Text style={styles.body}>{line.words}</Text>
                <Text style={styles.muted}>
                  {`${accountDay(line.at)}${line.useBy ? ` · use it by ${formatDay(line.useBy)}` : ""}`}
                </Text>
              </View>
              <Text style={styles.body}>{signedMoney(line.amount, currency)}</Text>
            </View>
          ))}
        </List>
      ) : null}
      {!all && person.history.length > FIRST ? (
        <Button quiet label="Show everything" onPress={() => setAll(true)} />
      ) : null}
    </View>
  );
}

/** "Add a gift card": its code, and whose credit it goes to when they act for a child. */
function AddGiftCard({
  credit,
  people,
  onAdded,
}: {
  credit: Hooks;
  people: readonly PersonCredit[];
  onAdded: (() => unknown) | undefined;
}) {
  const add = credit.useAddGiftCard();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [whose, setWhose] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const chosen = people.find((p) => p.personId === whose) ?? people.find((p) => p.self);

  async function submit() {
    setProblem(null);
    try {
      const added = await add.mutateAsync({
        code,
        ...(chosen && !chosen.self ? { forPersonId: chosen.personId } : {}),
      });
      const amount = formatMinor(added.amount, added.currency);
      setSaid(
        chosen && !chosen.self
          ? `Added ${amount} to ${chosen.name}'s credit.`
          : `Added ${amount} to your credit.`,
      );
      setCode("");
      setOpen(false);
      onAdded?.();
    } catch (error) {
      setProblem(creditErrorWords(error));
    }
  }

  if (!open) {
    return (
      <View style={styles.part}>
        {said ? (
          <Text style={styles.body} accessibilityRole="alert">
            {said}
          </Text>
        ) : null}
        <Button
          quiet
          label="Add a gift card"
          onPress={() => {
            setSaid(null);
            setOpen(true);
          }}
        />
      </View>
    );
  }
  return (
    <Form onSubmit={() => void submit()}>
      <Field
        label="Gift card code"
        need="required"
        missing="Add the gift card's code"
        error={problem}
        value={code}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        onChangeText={setCode}
      />
      {people.length > 1 ? (
        <View style={styles.part}>
          <Text style={styles.heading}>Who is it for?</Text>
          <List>
            {people.map((p) => (
              <OptionRow
                key={p.personId}
                title={p.self ? "Me" : p.name}
                hasDetail={false}
                selected={p === chosen}
                onPress={() => setWhose(p.personId)}
              />
            ))}
          </List>
        </View>
      ) : null}
      <Button label="Add gift card" busy={add.isPending} submit />
      <Button quiet label="Cancel" onPress={() => setOpen(false)} />
    </Form>
  );
}

const styles = StyleSheet.create({
  groups: { gap: theme.space.lg },
  part: { gap: theme.space.sm },
  line: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: theme.space.md,
    minHeight: 52,
    paddingVertical: 12,
    paddingHorizontal: theme.space.md,
  },
  words: { flex: 1, minWidth: 0, gap: 2 },
  balance: {
    fontSize: 24,
    fontWeight: "700",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  heading: {
    fontSize: 16,
    fontWeight: "600",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  body: { fontSize: theme.font.body, color: theme.color.text, fontFamily: theme.font.family },
  muted: { fontSize: theme.font.small, color: theme.color.muted, fontFamily: theme.font.family },
});
