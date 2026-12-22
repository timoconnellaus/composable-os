// Your details (stage 48), for the mobile app: the signed-in customer's name and phone, to change,
// and the address they sign in with. What is saved is the host's (me.get, me.update): only what
// changed is sent, and the host checks it again. A section's content: the shell gives it a screen.
// Their birthday, day and month only (stage 53: me.birthday.get, me.birthday.set), where the
// client holds them: picked on wheels in a sheet (native-base's date picker, COS-60), never typed.
// Changing the address they sign in with is `native-account-email`'s, under the address (ADR
// 0712); it works in the app.
import {
  type AccountBirthday,
  type AccountHooks,
  type AccountSignIn,
  accountErrorWords,
  birthdayForm,
  birthdayInput,
  type DetailsForm,
  detailsForm,
  detailsInput,
  detailsProblems,
} from "@composable-os/client";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { ChangeSignInAddress } from "../native-account-email/email.tsx";
import { Button } from "../native-base/button.tsx";
import { DatePickerField } from "../native-base/date-picker.tsx";
import { Field } from "../native-base/field.tsx";
import { theme } from "../native-base/theme.ts";

type Hooks = Pick<AccountHooks, "useMe" | "useUpdateMe"> &
  Partial<
    Pick<AccountHooks, "useBirthday" | "useSetBirthday" | "useChangeEmail" | "useConfirmEmail">
  >;

// Each field's need (screen standard E2): a name is all an account must have.
const FIELDS: { key: keyof DetailsForm; label: string; missing?: string }[] = [
  { key: "displayName", label: "Name", missing: "Enter your name" },
  { key: "givenName", label: "First name" },
  { key: "familyName", label: "Last name" },
  { key: "primaryPhone", label: "Phone" },
];

export function YourDetails({
  account,
  signIn,
}: {
  account: Hooks;
  /** The app's sign-in, for changing the sign-in address: with it, the change shows. */
  signIn?: AccountSignIn;
}) {
  const me = account.useMe();
  const update = account.useUpdateMe();
  const [form, setForm] = useState<DetailsForm | null>(null);
  const [problems, setProblems] = useState<Partial<Record<keyof DetailsForm, string>>>({});
  const [said, setSaid] = useState<string | null>(null);
  if (me.isPending) return <ActivityIndicator color={theme.color.muted} />;
  if (me.error || !me.data) {
    return (
      <Text style={styles.body} accessibilityRole="alert">
        We could not load your details.
      </Text>
    );
  }
  const person = me.data;
  const shown = form ?? detailsForm(person);

  async function save() {
    setSaid(null);
    const found = detailsProblems(shown);
    setProblems(Object.fromEntries(found.map((p) => [p.field, p.message])));
    if (found.length) return;
    const input = detailsInput(person, shown);
    if (!input) {
      setSaid("Nothing to save.");
      return;
    }
    try {
      await update.mutateAsync(input);
      me.refetch?.();
      setForm(null);
      setSaid("Saved.");
    } catch (e) {
      setSaid(accountErrorWords(e));
    }
  }

  return (
    <View style={styles.form}>
      {FIELDS.map((field) => (
        <Field
          key={field.key}
          label={field.label}
          need={field.missing ? "required" : "optional"}
          missing={field.missing ?? ""}
          value={shown[field.key]}
          error={problems[field.key] ?? null}
          keyboardType={field.key === "primaryPhone" ? "phone-pad" : "default"}
          onChangeText={(value) => setForm({ ...shown, [field.key]: value })}
        />
      ))}
      <View>
        <Text style={styles.label}>You sign in with</Text>
        <Text style={styles.body}>{person.signInEmail}</Text>
      </View>
      {signIn && account.useChangeEmail && account.useConfirmEmail ? (
        <ChangeSignInAddress
          account={{
            useMe: account.useMe,
            useChangeEmail: account.useChangeEmail,
            useConfirmEmail: account.useConfirmEmail,
          }}
          signIn={signIn}
        />
      ) : null}
      <Button label="Save" busy={update.isPending} onPress={() => void save()} />
      {said ? <Text style={styles.body}>{said}</Text> : null}
      {account.useBirthday && account.useSetBirthday ? (
        <YourBirthday
          account={{ useBirthday: account.useBirthday, useSetBirthday: account.useSetBirthday }}
        />
      ) : null}
    </View>
  );
}

/**
 * Their birthday: a day and a month, never a year, on wheels that offer no impossible day. Remove
 * clears it as the form's "neither" always did (birthdayInput of an empty form).
 */
function YourBirthday({
  account,
}: {
  account: Pick<AccountHooks, "useBirthday" | "useSetBirthday">;
}) {
  const current = account.useBirthday();
  const set = account.useSetBirthday();
  const [said, setSaid] = useState<string | null>(null);
  if (current.isPending) return <ActivityIndicator color={theme.color.muted} />;
  if (current.error || !current.data) {
    return (
      <Text style={styles.body} accessibilityRole="alert">
        We could not load your birthday.
      </Text>
    );
  }
  const saved = current.data.birthday;

  async function send(next: AccountBirthday | null) {
    setSaid(null);
    const input = birthdayInput(saved, birthdayForm(next));
    if (!input) {
      setSaid("Nothing to save.");
      return;
    }
    try {
      await set.mutateAsync(input);
      current.refetch?.();
      setSaid("Saved.");
    } catch (e) {
      setSaid(accountErrorWords(e));
    }
  }

  return (
    <View style={styles.form}>
      <DatePickerField
        mode="day-month"
        testID="birthday-field"
        label="Birthday"
        need="optional"
        caption="day and month only"
        value={saved}
        busy={set.isPending}
        onSave={(next) => void send(next)}
        onRemove={() => void send(null)}
      />
      {said ? <Text style={styles.body}>{said}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: theme.space.md },
  label: { fontSize: theme.font.small, color: theme.color.muted, fontFamily: theme.font.family },
  body: { fontSize: theme.font.body, color: theme.color.text, fontFamily: theme.font.family },
});
