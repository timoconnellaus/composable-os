// One thing booked, on its own page (stage 142): what it is and when, for whom, who runs it and
// where, "Add to phone calendar", and at the foot what may be done to it. Written by hand from the
// shared phone parts, to match the drawing the owner agreed (.kim/mockups/gym/one-calendar/).
// It holds no state. A pack draws its own booking with it, giving its own facts and what a press
// does; what no pack opens is drawn from the calendar's entry alone (calendar-screen.tsx).
import type { ReactNode } from "react";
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
import { theme } from "../native-base/theme.ts";

export interface EntryFact {
  label: string;
  value: string;
}

export interface EntryAction {
  label: string;
  onPress: () => void;
  quiet?: boolean;
  destructive?: boolean;
  busy?: boolean;
  disabled?: boolean;
}

export interface EntryPageProps {
  /** Where back goes: "Calendar". */
  back: string;
  onBack: () => void;
  title: string;
  /** "Thu 4 Feb, 6:00 to 7:00 am". */
  when: string;
  facts: readonly EntryFact[];
  /** What opens something or saves something: Move, "Add to phone calendar". */
  rows?: readonly { label: string; onPress: () => void }[];
  /** What they must know or answer first, over the facts: "A place came free in Spin. Want it?" */
  notice?: { title: string; line?: string } | null;
  /** What the host refused, or what could not be done, over the facts. */
  problem?: string | null;
  /** What was just done, over the foot for a few seconds: "Added to your phone calendar". */
  toast?: string | null;
  /** The line over the buttons: what a late cancel costs. */
  line?: string;
  actions?: readonly EntryAction[];
  children?: ReactNode;
}

export function EntryPage({
  back,
  onBack,
  title,
  when,
  facts,
  rows = [],
  notice,
  problem,
  toast,
  line,
  actions = [],
  children,
}: EntryPageProps) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader back={back} onBack={onBack} title={title} line={when} />
          {notice ? <NoticeCard title={notice.title} line={notice.line} /> : null}
          {problem ? <Banner tone="attention" message={problem} /> : null}
          {facts.length ? (
            <List>
              {facts.map((fact, i) => (
                <Fact key={fact.label} label={fact.label} value={fact.value} divider={i > 0} />
              ))}
            </List>
          ) : null}
          {children}
          {rows.length ? (
            <List>
              {rows.map((row, i) => (
                <ItemRow
                  key={row.label}
                  title={row.label}
                  hasDetail={false}
                  hasStatus={false}
                  divider={i > 0}
                  onPress={row.onPress}
                />
              ))}
            </List>
          ) : null}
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
