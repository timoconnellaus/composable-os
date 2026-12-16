// What a member sees of a class while staff set it up (the click-through): the member app's own
// parts (blocks/native-base), with the class's colour, icon and picture, which the app doesn't
// draw yet.
import { type ComponentRef, type ComponentType, useEffect, useRef } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { Fact } from "../../../../blocks/native-base/fact.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { theme } from "../../../../blocks/native-base/theme.ts";

export interface MemberClass {
  id: string;
  name: string;
  /** "06:00", for order; `time` is how it reads. */
  starts: string;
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

const spots = (c: MemberClass) => (c.left === 0 ? "Full" : `${c.left} left`);
/** What a member calls it: the program, else the class ("Open gym"). */
const titleOf = (c: MemberClass) => c.program || c.name;

export interface MemberWeekDay {
  /** "Mon" and "21". */
  name: string;
  date: string;
  classes: MemberClass[];
}

const COLUMN = 96;
const GAP = 6;
const BLOCK = 126;

function Block({ c, onPress }: { c: MemberClass; onPress: () => void }) {
  const Glyph = c.icon;
  const ink = { color: c.ink };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${titleOf(c)}, ${c.time}, ${spots(c)}`}
      onPress={onPress}
      style={[styles.block, { backgroundColor: c.colour }]}
    >
      <View style={styles.blockTop}>
        <Glyph size={16} strokeWidth={2} color={c.ink} />
        <Text style={[styles.blockSmall, ink]}>{spots(c)}</Text>
      </View>
      <Text style={[styles.blockTitle, ink]} numberOfLines={3}>
        {titleOf(c)}
      </Text>
      {c.program ? (
        <Text style={[styles.blockSmall, ink]} numberOfLines={1}>
          {c.name}
        </Text>
      ) : null}
      {c.coach ? (
        <Text style={[styles.blockSmall, ink]} numberOfLines={1}>
          {c.coach}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** The week: days across, start times down, a block for each class in its class's colour. */
export function MemberWeek({
  week,
  days,
  at,
  onOpen,
}: {
  week: string;
  days: MemberWeekDay[];
  /** The day it opens on. */
  at: number;
  onOpen: (id: string) => void;
}) {
  const across = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    across.current?.scrollTo({ x: at * (COLUMN + GAP), animated: false });
  }, [at]);
  const all = days.flatMap((d) => d.classes);
  const times = [...new Map(all.map((c) => [c.starts, c.time]))].sort(([a], [b]) =>
    a.localeCompare(b),
  );
  const heightOf = (starts: string) => {
    const most = Math.max(...days.map((d) => d.classes.filter((c) => c.starts === starts).length));
    return most * BLOCK + (most - 1) * GAP;
  };
  return (
    <Screen title="Timetable">
      <GroupHeading label={week} hasCount={false} />
      <View style={styles.grid}>
        <View style={styles.times}>
          <View style={styles.dayHead} />
          {times.map(([starts, time]) => (
            <View key={starts} style={{ height: heightOf(starts) }}>
              <Text style={styles.time}>{time.replace(" ", "\n")}</Text>
            </View>
          ))}
        </View>
        <ScrollView ref={across} horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.days}>
            {days.map((d) => (
              <View key={d.name} style={styles.day}>
                <View style={styles.dayHead}>
                  <Text style={styles.dayName}>
                    {d.name} {d.date}
                  </Text>
                </View>
                {times.map(([starts]) => (
                  <View key={starts} style={[styles.slot, { height: heightOf(starts) }]}>
                    {d.classes
                      .filter((c) => c.starts === starts)
                      .map((c) => (
                        <Block key={c.id} c={c} onPress={() => onOpen(c.id)} />
                      ))}
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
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
          <BackHeader
            back="Timetable"
            onBack={onBack}
            title={titleOf(c)}
            line={`${day}, ${c.time}`}
          />
          <List>
            {c.program ? <Fact label="Class" value={c.name} /> : null}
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
  grid: { flexDirection: "row", gap: GAP, marginRight: -theme.space.md },
  times: { width: 36, flexShrink: 0, gap: GAP },
  time: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  days: { flexDirection: "row", gap: GAP, paddingRight: theme.space.md },
  day: { width: COLUMN, gap: GAP },
  dayHead: { height: 24, justifyContent: "center" },
  dayName: {
    fontFamily: theme.font.family,
    fontSize: 14,
    lineHeight: 17,
    fontWeight: "600",
    color: theme.color.text,
  },
  slot: { gap: GAP, borderTopWidth: 1, borderTopColor: theme.color.border },
  block: {
    height: BLOCK - 1,
    padding: 8,
    gap: 2,
    borderRadius: 6,
    overflow: "hidden",
  },
  blockTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  blockTitle: {
    marginTop: 2,
    fontFamily: theme.font.family,
    fontSize: 14,
    lineHeight: 17,
    fontWeight: "700",
  },
  blockSmall: { fontFamily: theme.font.family, fontSize: 12, lineHeight: 15 },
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
