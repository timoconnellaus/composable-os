// Adding exercises to a workout (stage 143): search, what they did lately, everything the gym
// has with the member's own, a tick on what is picked, and one of their own when nothing matches.
// Written by hand from the agreed mock-up (.kim/mockups/gym/own-workouts, "Add exercises";
// ADR 1770). It holds no state: own-flow.tsx gives it its data.
import { t } from "@composable-os/pack-programs/messages";
import { Check, Plus } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { Icon } from "../native-base/icon.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { SearchField } from "../native-base/search-field.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

export interface PickerRow {
  id: string;
  name: string;
  /** "Your own exercise"; empty for one of the gym's. */
  detail: string;
  picked: boolean;
  onPress: () => void;
}

export interface PickerViewProps {
  search: string;
  onSearch: (words: string) => void;
  recent: PickerRow[];
  found: PickerRow[];
  /** Nothing has the name typed: it can be added as one of their own. */
  add?: { name: string; onPress: () => void } | null;
  picked: number;
  /** The exercises are being read for the first time. */
  loading?: boolean;
  /** They could not be read. */
  problem?: string | null;
  onDone: () => void;
}

export function PickerView({
  search,
  onSearch,
  recent,
  found,
  add,
  picked,
  loading = false,
  problem,
  onDone,
}: PickerViewProps) {
  return (
    <Screen>
      <BackHeader
        back={t("gym.own.workout")}
        onBack={onDone}
        title={t("gym.own.addExercises")}
        action={{
          label: picked ? t("gym.own.doneCount", { count: picked }) : t("gym.own.done"),
          onPress: onDone,
        }}
      />
      <SearchField label={t("gym.own.search")} value={search} onChangeText={onSearch} />
      {problem ? <Banner tone="attention" message={problem} /> : null}
      {loading ? <PageSkeleton shape="list" label="exercises" /> : null}
      {recent.length ? (
        <>
          <GroupHeading label={t("gym.own.recent")} hasCount={false} />
          <List>
            {recent.map((row, i) => (
              <Exercise key={row.id} row={row} divider={i > 0} />
            ))}
          </List>
        </>
      ) : null}
      {found.length || add ? (
        <>
          <GroupHeading
            label={search.trim() ? t("gym.own.found") : t("gym.own.all")}
            hasCount={false}
          />
          <List>
            {found.map((row, i) => (
              <Exercise key={row.id} row={row} divider={i > 0} />
            ))}
            {add ? (
              <Exercise
                key="add"
                row={{
                  id: "add",
                  name: t("gym.own.addNamed", { name: add.name }),
                  detail: t("gym.own.ownExercise"),
                  picked: false,
                  onPress: add.onPress,
                }}
                divider={found.length > 0}
                button
              />
            ) : null}
          </List>
        </>
      ) : !loading && !problem ? (
        <Text tone="muted">{t("gym.own.noExercises")}</Text>
      ) : null}
    </Screen>
  );
}

function Exercise({
  row,
  divider,
  button = false,
}: {
  row: PickerRow;
  divider: boolean;
  button?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={button ? "button" : "checkbox"}
      accessibilityLabel={row.detail ? `${row.name}, ${row.detail}` : row.name}
      {...(button ? {} : { "aria-checked": row.picked })}
      onPress={row.onPress}
      style={[styles.row, divider ? styles.divided : null]}
    >
      <View style={styles.words}>
        <Text size="body" weight="semibold">
          {row.name}
        </Text>
        {row.detail ? (
          <Text size="small" tone="muted">
            {row.detail}
          </Text>
        ) : null}
      </View>
      <Icon icon={row.picked ? Check : Plus} tone={row.picked ? "text" : "muted"} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: theme.space.md,
  },
  divided: { borderTopWidth: 1, borderTopColor: theme.color.border },
  words: { flex: 1, minWidth: 0, gap: 2 },
});
