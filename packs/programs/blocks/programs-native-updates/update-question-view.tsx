// One question of a client's update, over the whole phone (agreed mock-up:
// .kim/mockups/gym/weekly-updates/mock.html#weekly-check-in; ADR 1770): how far they are, the
// question said large, and its answer. 1 to 5 and yes or no go on at a press; anything may be
// left empty. Under the last question there is always where to find help, whatever was answered:
// nothing here reads the answers or says how someone is doing. It holds no state: update-flow.tsx
// gives it its data.
import { endsWords, type HelpLine, type Question } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import type { ReactNode } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Field } from "../native-base/field.tsx";
import { List } from "../native-base/list.tsx";
import { Notice } from "../native-base/notice.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Step, StepTrack } from "../native-base/step-track.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** What is typed or pressed for one question, as the screen holds it. */
export interface Typed {
  number?: number | undefined;
  yes?: boolean | undefined;
  /** Words, or a number as it is typed. */
  text?: string | undefined;
}

export interface UpdateQuestionViewProps {
  question: Question;
  n: number;
  total: number;
  /** "Tess". */
  coach: string;
  typed: Typed;
  /** A number that is not one. */
  error?: string | undefined;
  /** The photo's control, for a question that asks for one. */
  photo?: ReactNode;
  help: HelpLine;
  busy: boolean;
  /** Why it was not sent. */
  problem?: string | null | undefined;
  backTo: string;
  onBack: () => void;
  /** Typed, with nothing more: the screen stays. */
  onType: (typed: Typed) => void;
  /** Pressed, for one of 1 to 5 or yes or no: goes on to the next question. */
  onPick: (typed: Typed) => void;
  onNext: () => void;
}

const RATINGS = [1, 2, 3, 4, 5] as const;

export function UpdateQuestionView({
  question,
  n,
  total,
  coach,
  typed,
  error,
  photo,
  help,
  busy,
  problem,
  backTo,
  onBack,
  onType,
  onPick,
  onNext,
}: UpdateQuestionViewProps) {
  const last = n === total;
  const empty = typed.number === undefined && typed.yes === undefined && !typed.text?.trim();
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader
            back={backTo}
            onBack={onBack}
            over={t("gym.updates.step", { n, total })}
            title={
              question.kind === "photo"
                ? t("gym.updates.optional", { words: question.words })
                : question.words
            }
          />
          {/* Drawn only: the words over the question say it. */}
          <StepTrack
            steps={Array.from({ length: total }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a step is its place.
              <View key={i} style={styles.step}>
                <Step state={i + 1 < n ? "done" : i + 1 === n ? "current" : "planned"} />
              </View>
            ))}
          />
          {question.kind === "rating" ? (
            <Rating question={question} value={typed.number} onPick={onPick} />
          ) : question.kind === "yesno" ? (
            <List>
              <OptionRow
                title={t("gym.updates.yes")}
                hasDetail={false}
                selected={typed.yes === true}
                onPress={() => onPick({ yes: true })}
              />
              <OptionRow
                title={t("gym.updates.no")}
                hasDetail={false}
                selected={typed.yes === false}
                divider
                onPress={() => onPick({ yes: false })}
              />
            </List>
          ) : question.kind === "photo" ? (
            photo
          ) : question.kind === "words" ? (
            <Field
              // Another question is another field: the keyboard and what is typed are its own.
              key={question.id}
              label={t("gym.updates.answer")}
              multiline
              maxLength={2000}
              value={typed.text ?? ""}
              onChangeText={(text) => onType({ text })}
            />
          ) : (
            <Field
              key={question.id}
              label={question.unit || t("gym.updates.answer")}
              keyboardType="decimal-pad"
              maxLength={8}
              error={error}
              value={typed.text ?? ""}
              onChangeText={(text) => onType({ text })}
            />
          )}
          {last ? (
            <>
              <Text size="small" tone="muted">
                {t("gym.updates.onlyYou", { coach })}
              </Text>
              <Help help={help} />
            </>
          ) : null}
          {problem ? <Notice tone="failed" message={problem} hasAction={false} /> : null}
        </Screen>
      </View>
      <ActionBar
        actions={
          <Button
            label={
              last
                ? t("gym.updates.send", { coach })
                : t(empty ? "gym.updates.skip" : "gym.updates.next")
            }
            quiet={!last && empty}
            size="large"
            busy={busy}
            onPress={onNext}
          />
        }
      />
    </View>
  );
}

/** 1 to 5, each a press of its own, with what the two ends mean. The numbers have no colour. */
function Rating({
  question,
  value,
  onPick,
}: {
  question: Question;
  value: number | undefined;
  onPick: (typed: Typed) => void;
}) {
  return (
    <View style={styles.rating}>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={[question.words, endsWords(question)].filter(Boolean).join(". ")}
        style={styles.numbers}
      >
        {RATINGS.map((number) => {
          const chosen = number === value;
          return (
            <Pressable
              key={number}
              accessibilityRole="radio"
              aria-checked={chosen}
              accessibilityLabel={
                number === 1 && question.low
                  ? `1, ${question.low}`
                  : number === 5 && question.high
                    ? `5, ${question.high}`
                    : String(number)
              }
              onPress={() => onPick({ number })}
              style={[styles.number, chosen ? styles.chosen : null]}
            >
              <Text size="heading" weight="semibold">
                {String(number)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {question.low || question.high ? (
        <View style={styles.ends} aria-hidden>
          <Text size="small" tone="muted">
            {question.low ?? ""}
          </Text>
          <Text size="small" tone="muted">
            {question.high ?? ""}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Who to talk to now, in the business's country: the same whatever was answered. */
function Help({ help }: { help: HelpLine }) {
  const open = (url: string) => void Linking.openURL(url).catch(() => undefined);
  const { dial, phone } = help;
  return (
    <View style={styles.help}>
      <Text weight="semibold">{t("gym.updates.notOk")}</Text>
      {dial && phone ? (
        <Button
          quiet
          label={t("gym.updates.call", { name: help.name, phone })}
          onPress={() => open(`tel:${dial}`)}
        />
      ) : (
        <Button quiet label={t("gym.updates.findLine")} onPress={() => open(help.url)} />
      )}
      {help.emergency ? (
        <Text size="small" tone="muted">
          {t("gym.updates.emergency", { phone: help.emergency })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
  step: { flex: 1 },
  rating: { gap: theme.space.sm },
  numbers: { flexDirection: "row", gap: theme.space.sm },
  number: {
    flex: 1,
    minHeight: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface,
  },
  chosen: { borderWidth: 2, borderColor: theme.color.text },
  ends: { flexDirection: "row", justifyContent: "space-between" },
  help: { gap: theme.space.sm, paddingTop: theme.space.md },
});
