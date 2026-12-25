// What the timetable is filtered by, chosen from what is on it (stage 154): the class, who takes
// it, the time of day, the business's own labels. The button says how many classes there are before
// the sheet closes, with the host's count over every day shown. Written by hand to match the
// mock-up the owner agreed (.kim/mockups/gym/classes, "filter"; ADR 1770). It holds no state.
import type { ClassFilter, FilterChoice } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { theme } from "../native-base/theme.ts";

export function FilterSheet({
  open,
  groups,
  onChange,
  show,
  busy,
  onShow,
  onClose,
}: {
  open: boolean;
  groups: { key: string; label: string; choices: FilterChoice[] }[];
  onChange: (next: ClassFilter) => void;
  /** "Show 2 classes". */
  show: string;
  /** The count for what was just chosen is on its way. */
  busy: boolean;
  onShow: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} title={t("gym.classes.filter")} onClose={onClose}>
      {groups.map((group) => (
        <View key={group.key} style={styles.group}>
          <Text style={styles.label} accessibilityRole="header">
            {group.label}
          </Text>
          <View style={styles.chips}>
            {group.choices.map((one) => (
              <Pressable
                key={one.key}
                accessibilityRole="checkbox"
                aria-checked={one.chosen}
                onPress={() => onChange(one.next)}
                style={[styles.chip, one.chosen && styles.chipOn]}
              >
                <Text style={[styles.words, one.chosen && styles.wordsOn]}>{one.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
      <Button label={show} size="large" busy={busy} onPress={onShow} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  group: { gap: theme.space.sm },
  label: {
    fontFamily: theme.font.headingFamily,
    fontSize: 15,
    lineHeight: 19,
    fontWeight: theme.font.headingWeight,
    textTransform: theme.font.headingCase,
    color: theme.color.text,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: theme.space.sm },
  chip: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: 999,
  },
  chipOn: { backgroundColor: theme.color.primary, borderColor: theme.color.primary },
  words: {
    fontFamily: theme.font.family,
    fontSize: 15,
    lineHeight: 19,
    color: theme.color.text,
  },
  wordsOn: { fontWeight: "600", color: theme.color.onPrimary },
});
