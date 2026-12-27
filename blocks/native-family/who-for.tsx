// "Who is it for?" (stage 163), for the mobile app: on every screen that books, joins or buys, for
// someone with children on their account. One row says who is chosen and opens the choices: Me,
// then each child by first name. Nothing with nobody else to choose. What the choice may do is the
// host's.
import { whoChoices } from "@composable-os/client";
import { useState } from "react";
import { View } from "react-native";
import { List } from "../native-base/list.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { PickRow } from "../native-base/pick-row.tsx";
import { Sheet } from "../native-base/sheet.tsx";

const TITLE = "Who is it for?";

export function WhoFor({
  people,
  value,
  onChange,
}: {
  /** The children they act for; the signed-in member is always "Me". */
  people: readonly { personId: string; name: string }[];
  /** A child's id; null: the member. */
  value: string | null;
  onChange: (personId: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!people.length) return null;
  const choices = whoChoices(people);
  const chosen = choices.find((c) => c.personId === value) ?? choices[0];
  return (
    <>
      <List>
        <PickRow
          label={TITLE}
          value={chosen?.name ?? ""}
          hasDetail={false}
          onPress={() => setOpen(true)}
        />
      </List>
      <Sheet open={open} title={TITLE} onClose={() => setOpen(false)}>
        <View accessibilityRole="radiogroup" accessibilityLabel={TITLE}>
          <List>
            {choices.map((c) => (
              <OptionRow
                key={c.personId ?? "me"}
                title={c.name}
                hasDetail={false}
                selected={c.personId === (chosen?.personId ?? null)}
                onPress={() => {
                  setOpen(false);
                  onChange(c.personId);
                }}
              />
            ))}
          </List>
        </View>
      </Sheet>
    </>
  );
}
