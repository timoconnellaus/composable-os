// One class on its own page, booked or not: its name and time, its facts (coach, where, places,
// until when a cancel is free), and at the foot what a press would do ("Book class", "Cancel
// booking", "Join the waitlist") with the line that goes with it. Written by hand from the shared
// phone parts, to match the mock-up the owner agreed ("Gym members' app in two themes"; ADR 1770).
// It holds no state: timetable-screen.tsx and bookings-screen.tsx give it its data.
import type { ComponentProps, ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Fact } from "../native-base/fact.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner, Notice } from "../native-base/notice.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { Screen } from "../native-base/screen.tsx";
import { SwitchRow } from "../native-base/switch-row.tsx";
import { theme } from "../native-base/theme.ts";

export interface ClassViewFact {
  label: string;
  value: string;
  /** Opens what the value names: the coach's own page. */
  onPress?: () => void;
}

export interface ClassViewAction {
  label: string;
  onPress: () => void;
  quiet?: boolean;
  destructive?: boolean;
  busy?: boolean;
  disabled?: boolean;
}

export interface ClassViewProps {
  /** Where back goes: "Classes", "Bookings". */
  back: string;
  onBack: () => void;
  className: string;
  /** "Today, 6:30 to 7:30 pm". */
  when: string;
  facts: ClassViewFact[];
  /** Under the facts: who is going (`WhosGoing`). */
  going?: ReactNode;
  /** "Every Tuesday", on or off, under the facts; nothing for a class that cannot repeat. */
  repeat?: Omit<ComponentProps<typeof SwitchRow>, "divider"> | null;
  /** What opens something, under that: "Book the next dates". */
  rows?: readonly { label: string; line?: string; onPress: () => void }[];
  /** What the host refused, or what could not be done, over the facts. */
  problem?: string | null;
  /** What stands between them and a place: a parent asked, or a class that filled meanwhile. */
  notice?: { title: string; line?: string } | null;
  /** What was just done, over the foot for a few seconds: "Asked Hannah Okafor again". */
  toast?: string | null;
  /** The line over the buttons: what pays, what a late cancel costs. */
  line?: string;
  /** What a press would do; none for a class with nothing to offer (full, its waitlist closed). */
  actions: ClassViewAction[];
  /** Under the facts: what to bring, what is good to know, and the house rules for it. */
  children?: ReactNode;
}

export function ClassView({
  back,
  onBack,
  className,
  when,
  facts,
  going,
  problem,
  notice,
  toast,
  line,
  actions,
  children,
  repeat,
  rows = [],
}: ClassViewProps) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader back={back} onBack={onBack} title={className} line={when} />
          {notice ? <NoticeCard title={notice.title} line={notice.line} /> : null}
          {problem ? <Banner tone="attention" message={problem} /> : null}
          <List>
            {facts.map((fact, i) => (
              <Fact
                key={fact.label}
                label={fact.label}
                value={fact.value}
                divider={i > 0}
                {...(fact.onPress ? { pressable: true, onPress: fact.onPress } : {})}
              />
            ))}
            {repeat ? <SwitchRow {...repeat} divider={facts.length > 0} /> : null}
          </List>
          {going}
          {rows.length ? (
            <List>
              {rows.map((row, i) => (
                <ItemRow
                  key={row.label}
                  title={row.label}
                  hasDetail={Boolean(row.line)}
                  detail={row.line}
                  hasStatus={false}
                  divider={i > 0}
                  onPress={row.onPress}
                />
              ))}
            </List>
          ) : null}
          {children}
        </Screen>
      </View>
      {toast ? (
        <View style={styles.toast} accessibilityLiveRegion="polite">
          <Notice message={toast} hasAction={false} />
        </View>
      ) : null}
      {actions.length > 0 || line ? (
        <ActionBar
          hasLine={Boolean(line)}
          line={line}
          actions={actions.map((action) => (
            <Button
              key={action.label}
              label={action.label}
              size="large"
              quiet={action.quiet}
              destructive={action.destructive}
              busy={action.busy}
              disabled={action.disabled}
              onPress={action.onPress}
            />
          ))}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
  toast: { paddingHorizontal: theme.space.md, paddingTop: theme.space.sm, paddingBottom: 12 },
});
