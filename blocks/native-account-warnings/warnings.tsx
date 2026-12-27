// Warnings (stage 180), for the mobile app: each warning, suspension and set fee the signed-in
// customer or their child was given, what they were told, what was said since, and "Tell us your
// side". What staff wrote down for themselves is never here (`me.warnings`). Shown in the account
// when the host lists the section (`me.portal`). It has no drawing of its own: laid out as credit is.
import {
  accountTime,
  type MyWarning,
  type WarningsHooks,
  warningAuthor,
  warningErrorWords,
  warningNotes,
  warningTitle,
} from "@composable-os/client";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Field, Form } from "../native-base/field.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { theme } from "../native-base/theme.ts";

export function YourWarnings({ warnings }: { warnings: WarningsHooks }) {
  const mine = warnings.useWarnings();
  if (mine.isPending) return <PageSkeleton shape="list" label="your warnings" />;
  if (mine.error || !mine.data) {
    return (
      <View style={styles.part}>
        <Text style={styles.body} accessibilityRole="alert">
          We could not load your warnings.
        </Text>
        <Button quiet label="Try again" onPress={() => mine.refetch?.()} />
      </View>
    );
  }
  const { items } = mine.data;
  if (!items.length) return <Text style={styles.muted}>You have no warnings.</Text>;
  return (
    <View style={styles.groups}>
      {items.map((warning) => (
        <OneWarning
          key={warning.id}
          warning={warning}
          warnings={warnings}
          onAnswered={mine.refetch}
        />
      ))}
    </View>
  );
}

function OneWarning({
  warning,
  warnings,
  onAnswered,
}: {
  warning: MyWarning;
  warnings: WarningsHooks;
  onAnswered: (() => unknown) | undefined;
}) {
  return (
    <View style={styles.part}>
      <View style={styles.words}>
        <Text style={styles.heading} accessibilityRole="header">
          {warningTitle(warning)}
        </Text>
        {warningNotes(warning).map((note) => (
          <Text key={note} style={styles.muted}>
            {note}
          </Text>
        ))}
      </View>
      {warning.told ? <Text style={styles.body}>{warning.told}</Text> : null}
      {warning.messages.map((m) => (
        <View key={`${m.at} ${m.words}`} style={styles.message}>
          <Text style={styles.who}>{warningAuthor(m)}</Text>
          <Text style={styles.body}>{m.words}</Text>
          <Text style={styles.muted}>{accountTime(m.at)}</Text>
        </View>
      ))}
      {warning.mayAnswer ? (
        <TellYourSide warning={warning} warnings={warnings} onAnswered={onAnswered} />
      ) : null}
    </View>
  );
}

function TellYourSide({
  warning,
  warnings,
  onAnswered,
}: {
  warning: MyWarning;
  warnings: WarningsHooks;
  onAnswered: (() => unknown) | undefined;
}) {
  const answer = warnings.useAnswerWarning();
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const label = warning.messages.length ? "Write again" : "Tell us your side";

  async function send() {
    setProblem(null);
    try {
      await answer.mutateAsync({ id: warning.id, words: words.trim() });
      setWords("");
      setOpen(false);
      setSent(true);
      onAnswered?.();
    } catch (error) {
      setProblem(warningErrorWords(error));
    }
  }

  if (!open) {
    return (
      <View style={styles.part}>
        {sent ? (
          <Text style={styles.body} accessibilityRole="alert">
            Sent. We'll read it and answer here.
          </Text>
        ) : null}
        <Button
          quiet
          label={label}
          onPress={() => {
            setSent(false);
            setOpen(true);
          }}
        />
      </View>
    );
  }
  return (
    <Form onSubmit={() => void send()}>
      <Field
        label={label}
        need="required"
        missing="Write something first"
        error={problem}
        value={words}
        multiline
        maxLength={2000}
        onChangeText={setWords}
      />
      <Button label="Send" busy={answer.isPending} submit />
      <Button quiet label="Cancel" onPress={() => setOpen(false)} />
    </Form>
  );
}

const styles = StyleSheet.create({
  groups: { gap: theme.space.lg },
  part: { gap: theme.space.sm },
  words: { gap: 2 },
  message: {
    gap: 2,
    padding: theme.space.md,
    borderRadius: theme.radius,
    backgroundColor: theme.color.surface,
  },
  heading: {
    fontSize: 16,
    fontWeight: "600",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  who: {
    fontSize: theme.font.small,
    fontWeight: "600",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  body: { fontSize: theme.font.body, color: theme.color.text, fontFamily: theme.font.family },
  muted: { fontSize: theme.font.small, color: theme.color.muted, fontFamily: theme.font.family },
});
