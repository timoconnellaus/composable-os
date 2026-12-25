// A date of birth asked for in place, for the mobile app (stage 144, ADR 2041; agreed mock-up:
// .kim/mockups/gym/ages/member.html): the whole phone, when the host refused a booking for want of
// one (`birth_date_needed`). The member gives their own, or their child's, once, on the day,
// month and year wheels; then the booking is tried again. What was chosen is in this component's
// memory only. Who may give whose, and what the ages then say, are the host's.
import {
  type AgeRefusal,
  birthDateErrorWords,
  forgetAfter,
  whyBirthDate,
} from "@composable-os/client";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { DatePickerField } from "../native-base/date-picker.tsx";
import { Banner } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";

/** The hook that keeps the date, as the client of the pack that asks has it. */
export interface BirthDateHooks {
  useGiveBirthDate(): {
    mutateAsync(input: { birthDate: string; personId?: string | undefined }): Promise<unknown>;
    reset?: () => void;
  };
}

/** The oldest year the wheel offers, and how old it starts at: a grown-up, or a child. */
const OLDEST = 110;
const START = { self: 30, child: 8 };

export function BirthDateStep({
  asked,
  hooks,
  back,
  onBack,
  submitLabel = "Continue",
  onGiven,
}: {
  /** The host's refusal: whose date it needs, and for what. */
  asked: AgeRefusal & { personId: string };
  hooks: BirthDateHooks;
  /** Where the way back goes: the class's name. */
  back: string;
  onBack: () => void;
  submitLabel?: string;
  /** It is kept: the caller tries again. The button stays busy until that is over. */
  onGiven: () => Promise<void> | void;
}) {
  useWholeScreen();
  const give = hooks.useGiveBirthDate();
  const [date, setDate] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const year = new Date().getFullYear();
  async function save() {
    if (busy) return;
    if (!date) {
      setProblem("Choose the day, month and year");
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      await forgetAfter(give, {
        birthDate: date,
        ...(asked.self ? {} : { personId: asked.personId }),
      });
    } catch (error) {
      setProblem(birthDateErrorWords(error));
      setBusy(false);
      return;
    }
    try {
      await onGiven();
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader
            back={back}
            onBack={() => {
              if (!busy) onBack();
            }}
            title={
              asked.self || !asked.name ? "Your date of birth" : `${asked.name}'s date of birth`
            }
            line={whyBirthDate(asked)}
          />
          {problem ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="assertive">
              <Banner tone="attention" message={problem} />
            </View>
          ) : null}
          <DatePickerField
            mode="date"
            label="Date of birth"
            value={date}
            years={{ from: year - OLDEST, to: year }}
            startAt={`${year - (asked.self ? START.self : START.child)}-01-01`}
            onSave={(next) => {
              setDate(next);
              setProblem(null);
            }}
          />
        </Screen>
      </View>
      <ActionBar
        actions={
          <Button size="large" label={submitLabel} busy={busy} onPress={() => void save()} />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
});
