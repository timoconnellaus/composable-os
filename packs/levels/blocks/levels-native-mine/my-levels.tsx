// A person's levels in the business's app (agreed mock-up:
// .kim/mockups/gym/levels-and-skills/mock.html, #a-childs-level): the level they are at, what is
// left for the next, and a parent's children under their names. Read only.
//
// Two ways in: `MyLevelsScreen` is the Levels section of My account, and `levelsPart` is the part
// an app passes to its Training tab (stage 141, the slots), which draws nothing for someone with no
// level.
import {
  type InSet,
  type LevelsHooks,
  skillWords,
  timeWords,
  underLevel,
} from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { Check } from "lucide-react-native";
import type { ReactNode } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { Icon } from "../native-base/icon.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

type Hooks = Pick<LevelsHooks, "useMine">;

function Mark({ paint, stripes, look }: { paint: string; stripes: number; look: "belt" | "mark" }) {
  return (
    <View
      style={[look === "belt" ? styles.belt : styles.mark, { backgroundColor: paint }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {look === "belt"
        ? ["one", "two", "three", "four"]
            .slice(0, stripes)
            .map((stripe) => <View key={stripe} style={styles.stripe} />)
        : null}
    </View>
  );
}

/** A line with its name on the left and how it stands on the right; one with a video opens it. */
function Line({
  name,
  words,
  done = false,
  video,
}: {
  name: string;
  words: string;
  done?: boolean;
  video?: string | null;
}) {
  const line = (
    <>
      <View style={styles.grow}>
        <Text size="body">{name}</Text>
        {video ? (
          <Text size="body" style={styles.link}>
            {t("levels.video")}
          </Text>
        ) : null}
      </View>
      {done ? <Icon icon={Check} /> : null}
      <Text size="body" tone={done ? "default" : "muted"}>
        {words}
      </Text>
    </>
  );
  return video ? (
    <Pressable
      style={styles.line}
      accessibilityRole="link"
      accessibilityLabel={`${name}: ${words}. ${t("levels.video")}`}
      onPress={() => void Linking.openURL(video)}
    >
      {line}
    </Pressable>
  ) : (
    <View style={styles.line} accessible accessibilityLabel={`${name}: ${words}`}>
      {line}
    </View>
  );
}

function MySet({ set }: { set: InSet }) {
  const { level, next, skill } = set;
  if (skill) {
    return (
      <View style={styles.card}>
        <Text size="body" weight="semibold">
          {set.set}
        </Text>
        <Text size="body" tone="muted">
          {skillWords(skill)}
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.grow}>
          <Text size="heading" weight="semibold">
            {level?.name ?? set.set}
          </Text>
          <Text size="body" tone="muted">
            {underLevel(set)}
          </Text>
        </View>
        {level ? <Mark paint={level.color} stripes={level.stripes} look={set.style} /> : null}
      </View>
      {next ? (
        <>
          <Text size="body" weight="semibold" accessibilityRole="header">
            {next.ready
              ? `${t("levels.for", { level: next.name })} · ${t("levels.ready")}`
              : t("levels.for", { level: next.name })}
          </Text>
          {next.classes ? (
            <>
              <Line name={t("levels.classes")} words={t("levels.classesOf", next.classes)} />
              <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no">
                <View
                  style={[
                    styles.along,
                    { width: `${(100 * next.classes.attended) / next.classes.needed}%` },
                  ]}
                />
              </View>
            </>
          ) : null}
          {next.time ? <Line name={t("levels.time")} words={timeWords(next.time)} /> : null}
          {next.skills.map((one) => (
            <Line
              key={one.id}
              name={one.name}
              words={t(one.done ? "levels.done" : "levels.notYet")}
              done={one.done}
              video={one.video}
            />
          ))}
        </>
      ) : null}
    </View>
  );
}

function People({ levels, quiet }: { levels: Hooks; quiet: boolean }) {
  const { data, isPending, error } = levels.useMine();
  if (isPending) {
    return quiet ? null : (
      <Text tone="muted" accessibilityRole="progressbar">
        {t("levels.mineLoading")}
      </Text>
    );
  }
  if (error || !data) return <Text accessibilityRole="alert">{t("levels.mineNotLoaded")}</Text>;
  if (!data.people.length) return quiet ? null : <Text>{t("levels.mineEmpty")}</Text>;
  return (
    <View style={styles.people}>
      {quiet ? <GroupHeading label={t("levels.level")} hasCount={false} /> : null}
      {data.people.map((person) => (
        <View key={person.personId} style={styles.person}>
          {person.self && data.people.length === 1 ? null : (
            <Text size="heading" weight="semibold" accessibilityRole="header">
              {person.name}
            </Text>
          )}
          {person.sets.map((set) => (
            <MySet key={set.setId} set={set} />
          ))}
        </View>
      ))}
    </View>
  );
}

export function MyLevelsScreen({ levels }: { levels: Hooks }) {
  return (
    <Screen title={t("levels.mineTitle")}>
      <People levels={levels} quiet={false} />
    </Screen>
  );
}

/** The "Level" part of an app's Training tab: `trainingParts={[levelsPart(levels)]}`. */
export function levelsPart(levels: Hooks): { key: string; render: () => ReactNode } {
  return { key: "levels", render: () => <People levels={levels} quiet /> };
}

const styles = StyleSheet.create({
  people: { gap: theme.space.md },
  person: { gap: theme.space.sm },
  card: {
    gap: theme.space.sm,
    padding: theme.space.md,
    borderRadius: 12,
    backgroundColor: theme.color.surface,
  },
  head: { flexDirection: "row", alignItems: "center", gap: theme.space.md },
  grow: { flex: 1, minWidth: 0 },
  line: { flexDirection: "row", alignItems: "center", gap: theme.space.sm, minHeight: 44 },
  link: { textDecorationLine: "underline" },
  belt: {
    width: 54,
    height: 14,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: theme.color.border,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 2,
    paddingRight: 4,
  },
  mark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.color.border,
  },
  stripe: { width: 3, backgroundColor: theme.color.background },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: theme.color.border,
  },
  along: { height: 8, borderRadius: 4, backgroundColor: theme.color.primary },
});
