// Photos and emergencies (stage 178, ADRs 2382 and 2383), for the mobile app's Account: whether
// photos of the member may be used, in the app and in ads, each its own yes or no and never part of
// a waiver; whom to call in an emergency; and, for a child, what a coach needs to know. The same for
// each child they act for, by name. An answer is saved as it is pressed and can be changed any time.
//
// Which of these the business asks, and who may answer for whom, is the host's (me.care.view,
// me.care.update). What is typed is in this component's memory only.
// Mock-up: .kim/mockups/gym/running/ (Say yes or no to photos).
import {
  type AccountHooks,
  accountErrorWords,
  CARE_DETAILS,
  CARE_GUARDIAN_WORDS,
  type CareHooks,
  type CarePerson,
  type CareView,
  contactLine,
  EMERGENCY_WORDS,
  forgetAfter,
  PHOTO_QUESTIONS,
  PHOTOS_CHANGE_WORDS,
  PHOTOS_ELSEWHERE_WORDS,
} from "@composable-os/client";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Fact } from "../native-base/fact.tsx";
import { Field, Form } from "../native-base/field.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** An app built before stage 178 has neither hook, and the account shows no such section. */
export type YourCareHooks = Pick<AccountHooks, keyof CareHooks>;

export function YourCare({ account }: { account: YourCareHooks }) {
  const care = account.useCare();
  if (care.isPending) return <PageSkeleton shape="form" label="what you told us" />;
  if (!care.data) {
    return (
      <Text accessibilityRole="alert">We could not load what you told us. Try again soon.</Text>
    );
  }
  const { asks, people } = care.data;
  return (
    <View style={styles.page}>
      {asks.photos && people.some((p) => p.mayChange) ? (
        <Text tone="muted">{`${PHOTOS_CHANGE_WORDS} ${PHOTOS_ELSEWHERE_WORDS}`}</Text>
      ) : null}
      {people.map((person) => (
        <PersonCare
          key={person.personId}
          person={person}
          asks={asks}
          named={people.length > 1}
          account={account}
          onSaved={() => void care.refetch?.()}
        />
      ))}
    </View>
  );
}

function PersonCare({
  person,
  asks,
  named,
  account,
  onSaved,
}: {
  person: CarePerson;
  asks: CareView["asks"];
  /** More than one person is on the page, so each says whose it is. */
  named: boolean;
  account: YourCareHooks;
  onSaved: () => void;
}) {
  const update = account.useUpdateCare();
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const whose = person.self ? {} : { personId: person.personId };
  type Change = Omit<Parameters<typeof update.mutateAsync>[0], "personId">;
  async function save(change: Change): Promise<boolean> {
    setError(null);
    try {
      await forgetAfter(update, { ...whose, ...change });
      onSaved();
      return true;
    } catch (e) {
      setError(accountErrorWords(e));
      return false;
    }
  }
  const told = CARE_DETAILS.filter((d) => person.details?.[d.key]);
  return (
    <View style={styles.part}>
      {named ? (
        <GroupHeading label={person.self ? "You" : person.firstName} hasCount={false} />
      ) : null}
      {person.mayChange ? null : <Text tone="muted">{CARE_GUARDIAN_WORDS}</Text>}
      {asks.photos ? (
        <View style={styles.card}>
          {PHOTO_QUESTIONS.map(({ use, label }, i) => (
            <View
              key={use}
              accessibilityRole="radiogroup"
              accessibilityLabel={named && !person.self ? `${label}, ${person.firstName}` : label}
              style={[styles.question, i ? styles.divided : null]}
            >
              <Text weight="semibold">{label}</Text>
              <View style={styles.answers}>
                {([true, false] as const).map((yes) => {
                  const chosen = person.photos[use] === yes;
                  return (
                    <Pressable
                      key={String(yes)}
                      accessibilityRole="radio"
                      accessibilityLabel={`${label}: ${yes ? "Yes" : "No"}`}
                      accessibilityState={{ checked: chosen }}
                      aria-checked={chosen}
                      disabled={!person.mayChange || update.isPending}
                      onPress={() => {
                        if (!chosen) void save({ photos: { [use]: yes } });
                      }}
                      style={[styles.answer, chosen ? styles.chosen : null]}
                    >
                      <Text weight="semibold" style={chosen ? styles.chosenText : null}>
                        {yes ? "Yes" : "No"}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {asks.emergency === "off" ? null : editing ? (
        <Edit
          person={person}
          busy={update.isPending}
          onCancel={() => setEditing(false)}
          onSave={async (change) => {
            if (await save(change)) setEditing(false);
          }}
        />
      ) : (
        <>
          <List>
            <Fact
              label={EMERGENCY_WORDS}
              value={person.contact ? contactLine(person.contact) : "Nobody yet"}
              divider={false}
            />
            {person.contact ? <Fact label="Phone" value={person.contact.phone} divider /> : null}
            {told.map((d) => (
              <Fact key={d.key} label={d.label} value={person.details?.[d.key] ?? ""} divider />
            ))}
          </List>
          {person.mayChange ? (
            <Button
              quiet
              label={person.contact || told.length ? "Change" : "Add who to call"}
              onPress={() => setEditing(true)}
            />
          ) : null}
        </>
      )}
      {error ? <Text accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}

/** Whom to call, and for a child what a coach needs to know. */
function Edit({
  person,
  busy,
  onSave,
  onCancel,
}: {
  person: CarePerson;
  busy: boolean;
  onSave: (change: {
    contact: { firstName: string; lastName: string; relation: string; phone: string };
    details?: { allergies: string; medicine: string; collect: string };
  }) => Promise<void>;
  onCancel: () => void;
}) {
  const [contact, setContact] = useState(
    person.contact ?? { firstName: "", lastName: "", relation: "", phone: "" },
  );
  const [details, setDetails] = useState({
    allergies: person.details?.allergies ?? "",
    medicine: person.details?.medicine ?? "",
    collect: person.details?.collect ?? "",
  });
  return (
    <Form
      onSubmit={() =>
        void onSave({
          contact: {
            firstName: contact.firstName.trim(),
            lastName: contact.lastName.trim(),
            relation: contact.relation.trim(),
            phone: contact.phone.trim(),
          },
          ...(person.child ? { details } : {}),
        })
      }
    >
      <View style={styles.part}>
        <Text weight="semibold">{EMERGENCY_WORDS}</Text>
        <Field
          label="First name"
          need="required"
          missing="Add their first name"
          maxLength={100}
          value={contact.firstName}
          onChangeText={(firstName) => setContact((c) => ({ ...c, firstName }))}
        />
        <Field
          label="Last name"
          need="optional"
          maxLength={100}
          value={contact.lastName}
          onChangeText={(lastName) => setContact((c) => ({ ...c, lastName }))}
        />
        <Field
          label={person.self ? "Who they are to you" : `Who they are to ${person.firstName}`}
          need="required"
          missing="Add who they are"
          placeholder="Mother, partner, friend"
          maxLength={80}
          value={contact.relation}
          onChangeText={(relation) => setContact((c) => ({ ...c, relation }))}
        />
        <Field
          label="Phone"
          need="required"
          missing="Add their phone number"
          keyboardType="phone-pad"
          maxLength={40}
          value={contact.phone}
          onChangeText={(phone) => setContact((c) => ({ ...c, phone }))}
        />
        {person.child
          ? CARE_DETAILS.map((d) => (
              <Field
                key={d.key}
                label={d.label}
                need="optional"
                multiline
                maxLength={1000}
                value={details[d.key]}
                onChangeText={(value) => setDetails((all) => ({ ...all, [d.key]: value }))}
              />
            ))
          : null}
        {person.child ? (
          <Text tone="muted">Only staff who look after them can open this.</Text>
        ) : null}
        <Button label="Save" submit busy={busy} />
        <Button quiet label="Cancel" onPress={onCancel} />
      </View>
    </Form>
  );
}

const styles = StyleSheet.create({
  page: { gap: theme.space.lg },
  part: { gap: theme.space.md },
  card: {
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius,
    backgroundColor: theme.color.background,
  },
  question: { gap: theme.space.sm, padding: theme.space.md },
  divided: { borderTopWidth: 1, borderColor: theme.color.border },
  answers: { flexDirection: "row", gap: theme.space.sm },
  answer: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius,
  },
  chosen: { borderColor: theme.color.primary, backgroundColor: theme.color.primary },
  chosenText: { color: theme.color.onPrimary },
});
