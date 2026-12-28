// Which adult is coming with a child (stage 167, ADR 2270; agreed mock-ups:
// .kim/mockups/gym/classes/, "who-ava", and .kim/mockups/gym/plans/member.html, "Who is staying with
// Ava?"), and the business's own words to tick, for the mobile app: the whole phone, when the host
// refused a booking for want of one. Me, another adult linked to the child, or someone else by
// name; then the booking is tried again with the answer. Who may be named, how many children each
// brings and whether they need a place are the host's.
import {
  type AdultAnswer,
  type AdultGearOf,
  type AdultRefused,
  adultChoices,
  adultLine,
  adultQuestion,
  useAdultGear,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Field, Form } from "../native-base/field.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { SwitchRow } from "../native-base/switch-row.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { WhatToBring } from "./what-to-bring.tsx";

const SOMEONE_ELSE = "someone-else";

interface StepProps {
  /** What the host still needs. */
  asked: AdultRefused;
  /** Where the way back goes: the class's name. */
  back: string;
  onBack: () => void;
  submitLabel?: string;
  /** The caller tries again with it. The button stays busy until that is over. */
  onAnswer: (answer: AdultAnswer) => Promise<void> | void;
}

/** The adult has a place too: how they have what the class needs (ADR 2271). */
function GearStep({
  asked,
  back,
  onBack,
  submitLabel = t("gym.app.class.bookClass"),
  onAnswer,
  gear,
}: StepProps & { gear: AdultGearOf }) {
  useWholeScreen();
  const [busy, setBusy] = useState(false);
  const { bring, answer } = useAdultGear({ useState }, gear, asked);
  async function save() {
    const said = busy ? null : answer();
    if (!said) return;
    setBusy(true);
    try {
      await onAnswer(said);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Form onSubmit={() => void save()}>
      <View style={styles.root}>
        <View style={styles.page}>
          <Screen>
            <BackHeader
              back={back}
              onBack={() => {
                if (!busy) onBack();
              }}
              title={adultQuestion(asked)}
              line={adultLine(asked)}
            />
            {bring.data ? (
              <WhatToBring bring={bring} />
            ) : (
              <PageSkeleton inPage shape="form" label="what you need" />
            )}
          </Screen>
        </View>
        <ActionBar
          actions={<Button size="large" submit label={bring.withPrice(submitLabel)} busy={busy} />}
        />
      </View>
    </Form>
  );
}

export function AdultStep({
  gear,
  ...step
}: StepProps & {
  /** Where the adult can be asked about their own gear too. */
  gear?: AdultGearOf;
}) {
  if (step.asked.reason === "adult_gear") return gear ? <GearStep gear={gear} {...step} /> : null;
  return <WhoStep {...step} />;
}

function WhoStep({
  asked,
  back,
  onBack,
  submitLabel = t("gym.app.class.bookClass"),
  onAnswer,
}: StepProps) {
  useWholeScreen();
  const [chosen, setChosen] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [ticked, setTicked] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const title = adultQuestion(asked);
  const tick = asked.reason === "tick_needed" ? asked.tick : null;
  const choices = [
    ...adultChoices(asked),
    // Somebody with no account can't be given a place of their own here.
    ...(asked.place ? [] : [{ personId: SOMEONE_ELSE, name: t("gym.adult.someoneElse") }]),
  ];

  function answer(): AdultAnswer | string {
    if (tick) return ticked ? { ticked: tick } : t("gym.adult.tickMissing");
    if (!chosen) return t("gym.adult.choose");
    if (chosen !== SOMEONE_ELSE) return { adult: { personId: chosen } };
    return name.trim() ? { adult: { name: name.trim() } } : t("gym.adult.nameMissing");
  }
  async function save() {
    if (busy) return;
    const given = answer();
    if (typeof given === "string") {
      setProblem(given);
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      await onAnswer(given);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Form onSubmit={() => void save()}>
      <View style={styles.root}>
        <View style={styles.page}>
          <Screen>
            <BackHeader
              back={back}
              onBack={() => {
                if (!busy) onBack();
              }}
              title={title}
              line={adultLine(asked)}
            />
            {problem ? (
              <View accessibilityRole="alert" accessibilityLiveRegion="assertive">
                <Banner tone="attention" message={problem} />
              </View>
            ) : null}
            {tick ? (
              <List>
                <SwitchRow
                  label={tick}
                  on={ticked}
                  onChange={(on) => {
                    setTicked(on);
                    setProblem(null);
                  }}
                />
              </List>
            ) : (
              <View accessibilityRole="radiogroup" accessibilityLabel={title}>
                <List>
                  {choices.map((one) => (
                    <OptionRow
                      key={one.personId}
                      title={one.name}
                      hasDetail={false}
                      selected={chosen === one.personId}
                      onPress={() => {
                        setChosen(one.personId);
                        setProblem(null);
                      }}
                    />
                  ))}
                </List>
              </View>
            )}
            {!tick && chosen === SOMEONE_ELSE ? (
              <Field
                label={t("gym.adult.theirName")}
                value={name}
                maxLength={120}
                autoComplete="off"
                onChangeText={setName}
              />
            ) : null}
          </Screen>
        </View>
        <ActionBar actions={<Button size="large" submit label={submitLabel} busy={busy} />} />
      </View>
    </Form>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
});
