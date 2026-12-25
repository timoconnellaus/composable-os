// What opens a price that is not for everyone, for the mobile app (stage 170, ADRs 2300 and 2301;
// agreed mock-up: .kim/mockups/gym/offers/member.html): the whole phone, asking which card they
// have, which staff then check, or their postcode. The price is theirs once staff say yes. Who it is
// for, and what counts, is the host's.
import { forgetAfter, type WhoAsk, type WhoHooks, whoErrorWords } from "@composable-os/client";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Field } from "../native-base/field.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";

export function WhoCanStep({
  asked,
  hooks,
  back,
  onBack,
  onGiven,
  onSent,
}: {
  asked: WhoAsk;
  hooks: WhoHooks;
  /** Where the way back goes: the plan's name. */
  back: string;
  onBack: () => void;
  /** Their postcode is kept: the caller reads its list again. */
  onGiven: () => void;
  /** Staff have been asked to check their card: the same. */
  onSent?: () => void;
}) {
  useWholeScreen();
  const send = hooks.useSendProof();
  const give = hooks.useGivePostcode();
  const [kind, setKind] = useState(asked.proofs[0]?.id ?? "");
  const [postcode, setPostcode] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(asked.needs === "proof_waiting");
  const forPostcode = asked.needs === "postcode";
  const person = asked.self ? {} : { personId: asked.personId };

  async function keep() {
    if (busy) return;
    if (forPostcode && !postcode.trim()) {
      setProblem("Add a postcode");
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      if (forPostcode) {
        await forgetAfter(give, { postcode: postcode.trim(), ...person });
        onGiven();
      } else {
        await send.mutateAsync({ kindId: kind, ...person });
        setSent(true);
        onSent?.();
      }
    } catch (error) {
      setProblem(whoErrorWords(error));
    } finally {
      setBusy(false);
    }
  }

  const whose = asked.self || !asked.name ? "your" : `${asked.name}'s`;
  const [title, line] = sent
    ? [
        "We'll check it today",
        `Show ${whose} card at the desk next time you're in. ${asked.title} is ${
          asked.self ? "yours" : "theirs"
        } once we've seen it, and we'll email you.`,
      ]
    : forPostcode
      ? [
          asked.self || !asked.name ? "Your postcode" : `${asked.name}'s postcode`,
          `${asked.title} is for locals, so we need to know where ${
            asked.self ? "you live" : "they live"
          }.`,
        ]
      : [
          asked.proofs.length > 1 ? "Which card is it?" : `Show us ${whose} card`,
          `${asked.title} is for people with proof.`,
        ];
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader
            back={back}
            onBack={() => {
              if (!busy) onBack();
            }}
            title={title}
            line={line}
          />
          {problem && !forPostcode ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="assertive">
              <Banner tone="attention" message={problem} />
            </View>
          ) : null}
          {sent ? null : forPostcode ? (
            <Field
              label="Postcode"
              error={problem}
              value={postcode}
              autoComplete="postal-code"
              autoCapitalize="characters"
              maxLength={12}
              onChangeText={(next) => {
                setPostcode(next);
                setProblem(null);
              }}
            />
          ) : (
            <List>
              {asked.proofs.map((proof) => (
                <OptionRow
                  key={proof.id}
                  title={proof.name}
                  selected={kind === proof.id}
                  onPress={() => setKind(proof.id)}
                />
              ))}
            </List>
          )}
        </Screen>
      </View>
      <ActionBar
        actions={
          sent ? (
            <Button size="large" label="Done" onPress={onBack} />
          ) : (
            <Button
              size="large"
              label={forPostcode ? "Continue" : "Ask us to check it"}
              busy={busy}
              onPress={() => void keep()}
            />
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
});
