// One or two people, and who the second is: one of the family, or somebody else by name (stage 174,
// ADR 2343). "How many?" follows the owner's drawing of the member's phone
// (.kim/mockups/gym/coaching/, "set-up-a-one-to-one"); who the second is follows "Who is it for?".
// What it costs is the host's.
import type { OneToOneBooking } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { View } from "react-native";
import { Field } from "../native-base/field.tsx";
import { List } from "../native-base/list.tsx";
import { SwitchRow } from "../native-base/switch-row.tsx";
import { Text } from "../native-base/text.tsx";
import { Choices } from "./choices.tsx";

export function ForTwo({ two }: { two: NonNullable<OneToOneBooking["two"]> }) {
  const [other, setOther] = useState(false);
  // With nobody in the family, only a name can be given.
  const named = other || !two.others.length;
  return (
    <>
      {two.must ? (
        <Text>{t("gym.oneToOne.forTwoOnly")}</Text>
      ) : (
        <Choices
          tiles
          label={t("gym.oneToOne.howMany")}
          choices={[
            { key: "1", label: "1" },
            { key: "2", label: "2" },
          ]}
          chosen={two.on ? "2" : "1"}
          onChoose={(key) => two.count(key === "2" ? 2 : 1)}
        />
      )}
      {two.on ? (
        <>
          {two.others.length ? (
            <Choices
              label={t("gym.oneToOne.bringSomeone")}
              choices={[
                ...two.others.map((p) => ({
                  key: p.personId,
                  label: p.self ? t("gym.oneToOne.me") : p.name,
                })),
                { key: "other", label: t("gym.oneToOne.somebodyElse") },
              ]}
              chosen={named ? "other" : (two.secondId ?? "")}
              onChoose={(key) => {
                setOther(key === "other");
                two.bringPerson(key === "other" ? null : key);
              }}
            />
          ) : null}
          {named ? (
            <>
              <Field
                label={t("gym.oneToOne.theirFirstName")}
                need="required"
                missing={t("gym.oneToOne.secondMissing")}
                value={two.name.first}
                onChangeText={(first) => two.bringNamed({ first })}
                maxLength={39}
                autoCapitalize="words"
                autoComplete="off"
              />
              <Field
                label={t("gym.oneToOne.theirLastName")}
                need="optional"
                value={two.name.last}
                onChangeText={(last) => two.bringNamed({ last })}
                maxLength={40}
                autoCapitalize="words"
                autoComplete="off"
              />
            </>
          ) : null}
          {two.problem ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="polite">
              <Text tone="danger">{two.problem}</Text>
            </View>
          ) : null}
          {two.split === null ? null : (
            <List>
              <SwitchRow
                label={t("gym.oneToOne.eachPays")}
                detail={t("gym.oneToOne.eachPaysLine")}
                on={two.split}
                onChange={two.payHalf}
              />
            </List>
          )}
        </>
      ) : null}
    </>
  );
}
