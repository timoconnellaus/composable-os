// What a member sees of a class while staff set it up (the click-through): the member app's own
// parts (blocks/native-base), with the class's colour, icon and picture, which the app doesn't
// draw yet.
import { ChevronRight } from "lucide-react-native";
import type { ComponentType } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { Fact } from "../../../../blocks/native-base/fact.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { Icon } from "../../../../blocks/native-base/icon.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { theme } from "../../../../blocks/native-base/theme.ts";

export interface MemberClass {
  id: string;
  name: string;
  time: string;
  program: string;
  length: string;
  coach: string;
  area: string;
  left: number;
  capacity: number;
  colour: string;
  ink: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number; color?: string }>;
  picture?: string;
}

const spots = (c: MemberClass) =>
  c.left === 0 ? "Full" : c.left === 1 ? "1 spot left" : `${c.left} spots left`;

function Row({ c, onPress }: { c: MemberClass; onPress: () => void }) {
  const Glyph = c.icon;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.row}>
      <View style={[styles.tile, { backgroundColor: c.colour }]}>
        <Glyph size={22} strokeWidth={2} color={c.ink} />
      </View>
      <View style={styles.words}>
        <Text style={styles.title}>
          {c.time} · {c.name}
        </Text>
        {c.program ? <Text style={styles.program}>{c.program}</Text> : null}
        <Text style={styles.detail}>
          {[`${c.length} min`, c.coach, spots(c)].filter(Boolean).join(" · ")}
        </Text>
      </View>
      <Icon icon={ChevronRight} tone="muted" />
    </Pressable>
  );
}

export function MemberDay({
  day,
  classes,
  onOpen,
}: {
  day: string;
  classes: MemberClass[];
  onOpen: (id: string) => void;
}) {
  return (
    <Screen title="Classes">
      <GroupHeading label={day} count={String(classes.length)} />
      <List empty="No classes.">
        {classes.map((c) => (
          <Row key={c.id} c={c} onPress={() => onOpen(c.id)} />
        ))}
      </List>
    </Screen>
  );
}

export function MemberClassPage({
  c,
  day,
  onBack,
}: {
  c: MemberClass;
  day: string;
  onBack: () => void;
}) {
  const Glyph = c.icon;
  return (
    <View style={styles.page}>
      <View style={styles.scroll}>
        <Screen>
          <View style={[styles.banner, { backgroundColor: c.colour }]}>
            {c.picture ? (
              <Image source={{ uri: c.picture }} style={styles.picture} resizeMode="cover" />
            ) : (
              <Glyph size={72} strokeWidth={1.5} color={c.ink} />
            )}
          </View>
          <BackHeader back="Classes" onBack={onBack} title={c.name} line={`${day}, ${c.time}`} />
          <List>
            {c.program ? <Fact label="Program" value={c.program} /> : null}
            {c.coach ? <Fact label="Coach" value={c.coach} /> : null}
            <Fact label="Where" value={c.area} />
            <Fact label="Length" value={`${c.length} min`} />
            <Fact label="Spots left" value={`${c.left} of ${c.capacity}`} />
          </List>
        </Screen>
      </View>
      <ActionBar
        actions={
          <Button label={c.left ? "Book" : "Join the waitlist"} size="large" onPress={() => {}} />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.color.background },
  scroll: { flex: 1, minHeight: 0 },
  row: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 14,
    alignItems: "center",
    minHeight: 64,
  },
  tile: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: theme.radius,
    alignItems: "center",
    justifyContent: "center",
  },
  words: { flex: 1, minWidth: 0, gap: 2 },
  title: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    fontWeight: "500",
    color: theme.color.text,
  },
  program: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.text,
  },
  detail: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  banner: {
    height: 150,
    flexShrink: 0,
    marginTop: -theme.space.md,
    marginHorizontal: -theme.space.md,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  picture: { width: "100%", height: "100%" },
});
