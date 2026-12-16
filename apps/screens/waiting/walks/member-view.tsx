// What a member sees of a class while staff set it up (the click-through): the member app's own
// parts (blocks/native-base), with the class's colour, icon and picture, which the app doesn't
// draw yet.
import { type ComponentRef, type ComponentType, useEffect, useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { Fact } from "../../../../blocks/native-base/fact.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Segments } from "../../../../blocks/native-base/segments.tsx";
import { theme } from "../../../../blocks/native-base/theme.ts";
import { hourLine, hoursOf, laidOut, minutesOf } from "./model.ts";

export interface MemberClass {
  id: string;
  name: string;
  /** "06:00", for order; `time` is how it reads. */
  starts: string;
  time: string;
  /** "Mobility", when it has one. */
  type: string;
  /** What it runs that day; none while the next isn't chosen. */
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
/** Under its name: what it is running now and who takes it. */
const underOf = (c: MemberClass) => [c.program, c.coach].filter(Boolean).join(" · ");

export interface MemberWeekDay {
  /** "Mon" and "21". */
  name: string;
  date: string;
  classes: MemberClass[];
}

/** An hour's height: a class of an hour fits its three lines. */
const HOUR = 64;

function Row({ c, onPress }: { c: MemberClass; onPress: () => void }) {
  const Glyph = c.icon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${c.name}, ${c.time}, ${spots(c)}`}
      onPress={onPress}
      style={styles.row}
    >
      <View style={[styles.tile, { backgroundColor: c.colour }]}>
        <Glyph size={22} strokeWidth={2} color={c.ink} />
      </View>
      <View style={styles.words}>
        <Text style={[styles.blockTitle, styles.rowInk]}>{c.name}</Text>
        <Text style={[styles.blockSmall, styles.rowQuiet]}>{underOf(c)}</Text>
        <Text style={[styles.blockSmall, styles.rowQuiet]}>
          {c.time} · {spots(c)}
        </Text>
      </View>
    </Pressable>
  );
}

function Block({ c, height, onPress }: { c: MemberClass; height: number; onPress: () => void }) {
  const Glyph = c.icon;
  const ink = { color: c.ink };
  const who = underOf(c);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${c.name}, ${c.time}, ${spots(c)}`}
      onPress={onPress}
      style={[styles.block, { height, backgroundColor: c.colour }]}
    >
      <Glyph size={20} strokeWidth={2} color={c.ink} />
      <View style={styles.words}>
        <Text style={[styles.blockTitle, ink]} numberOfLines={1}>
          {c.name}
        </Text>
        {who && height > 34 ? (
          <Text style={[styles.blockSmall, ink]} numberOfLines={1}>
            {who}
          </Text>
        ) : null}
        {height > 50 ? (
          <Text style={[styles.blockSmall, ink]} numberOfLines={1}>
            {c.time} · {spots(c)}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** A week on the phone: its days along the top, and the day chosen on a true hour scale. */
export function MemberWeek({
  days,
  at,
  focus,
  onOpen,
}: {
  days: MemberWeekDay[];
  /** The day it opens on, and the start time it opens at. */
  at: number;
  focus: string;
  onOpen: (id: string) => void;
}) {
  const [day, setDay] = useState(at);
  const [view, setView] = useState<"day" | "list">("day");
  useEffect(() => setDay(at), [at]);
  const [from, to] = hoursOf(days.flatMap((d) => d.classes));
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const yOf = (starts: string) => ((minutesOf(starts) - from * 60) / 60) * HOUR;
  const down = useRef<ComponentRef<typeof ScrollView>>(null);
  const first = Math.max(0, yOf(focus) - HOUR);
  useEffect(() => {
    if (view === "day") down.current?.scrollTo({ y: first, animated: false });
  }, [first, view]);
  return (
    <View style={styles.page}>
      <View style={styles.top}>
        <Text style={styles.heading}>Timetable</Text>
        <Segments
          segments={[
            { key: "day", label: "Day" },
            { key: "list", label: "List" },
          ]}
          current={view}
          onChange={setView}
        />
        <View style={styles.strip}>
          {days.map((d, i) => (
            <Pressable
              key={d.name}
              accessibilityRole="button"
              accessibilityLabel={`${d.name} ${d.date}`}
              aria-selected={i === day}
              onPress={() => setDay(i)}
              style={[styles.stripDay, i === day && styles.stripOn]}
            >
              <Text style={[styles.stripName, i === day && styles.stripInk]}>{d.name}</Text>
              <Text style={[styles.stripDate, i === day && styles.stripInk]}>{d.date}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {view === "list" ? (
        <ScrollView style={styles.scroll}>
          <View style={styles.list}>
            {days
              .filter((d, i) => i >= day && d.classes.length)
              .map((d) => (
                <View key={d.name} style={styles.group}>
                  <GroupHeading label={`${d.name} ${d.date}`} hasCount={false} />
                  <List>
                    {d.classes.map((c) => (
                      <Row key={c.id} c={c} onPress={() => onOpen(c.id)} />
                    ))}
                  </List>
                </View>
              ))}
          </View>
        </ScrollView>
      ) : (
        <ScrollView ref={down} style={styles.scroll}>
          <View style={styles.hours}>
            <View style={{ width: 44, height: hours.length * HOUR }}>
              {hours.map((h, i) => (
                <Text key={h} style={[styles.hour, { top: i * HOUR - 8 }]}>
                  {hourLine(h)}
                </Text>
              ))}
            </View>
            <View style={styles.column}>
              {hours.map((h, i) => (
                <View key={h} style={[styles.line, { top: i * HOUR }]} />
              ))}
              {laidOut(days[day]?.classes ?? []).map(({ item, column, of }) => (
                <View
                  key={item.id}
                  style={{
                    position: "absolute",
                    top: yOf(item.starts) + 1,
                    left: `${(column / of) * 100}%`,
                    width: `${100 / of}%`,
                    paddingRight: 2,
                  }}
                >
                  <Block
                    c={item}
                    height={(Math.max(20, Number(item.length) || 0) / 60) * HOUR - 2}
                    onPress={() => onOpen(item.id)}
                  />
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      )}
    </View>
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
          <BackHeader back="Timetable" onBack={onBack} title={c.name} line={`${day}, ${c.time}`} />
          <List>
            {c.type ? <Fact label="Type" value={c.type} /> : null}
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
  top: { paddingHorizontal: theme.space.md, paddingTop: theme.space.md, gap: 12 },
  heading: {
    fontSize: theme.font.title,
    fontWeight: theme.font.headingWeight,
    textTransform: theme.font.headingCase,
    color: theme.color.text,
    fontFamily: theme.font.headingFamily,
  },
  strip: {
    flexDirection: "row",
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.color.border,
  },
  stripDay: { flex: 1, alignItems: "center", paddingVertical: 6, gap: 2, borderRadius: 8 },
  stripOn: { backgroundColor: theme.color.primary },
  stripName: { fontFamily: theme.font.family, fontSize: 12, color: theme.color.muted },
  stripDate: {
    fontFamily: theme.font.family,
    fontSize: 15,
    fontWeight: "600",
    color: theme.color.text,
  },
  stripInk: { color: theme.color.onPrimary },
  hours: { flexDirection: "row", paddingHorizontal: theme.space.md, paddingVertical: 12 },
  hour: {
    position: "absolute",
    left: 0,
    fontFamily: theme.font.family,
    fontSize: 12,
    lineHeight: 16,
    color: theme.color.muted,
  },
  column: { flex: 1, minWidth: 0 },
  line: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: theme.color.border,
  },
  block: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    borderRadius: 6,
    overflow: "hidden",
  },
  words: { flex: 1, minWidth: 0 },
  list: { padding: theme.space.md, paddingTop: 4, gap: 12 },
  group: { gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12 },
  rowInk: { color: theme.color.text },
  rowQuiet: { color: theme.color.muted },
  tile: {
    width: 40,
    height: 40,
    flexShrink: 0,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  blockTitle: {
    fontFamily: theme.font.family,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "700",
  },
  blockSmall: { fontFamily: theme.font.family, fontSize: 12, lineHeight: 16 },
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
