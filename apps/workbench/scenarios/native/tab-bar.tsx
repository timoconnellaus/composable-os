import {
  CalendarDaysIcon,
  DumbbellIcon,
  HouseIcon,
  MessageCircleIcon,
  UserRoundIcon,
} from "lucide-react";
import { useState } from "react";
import { View } from "react-native";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { type Tab, TabBar } from "../../../../blocks/native-base/tab-bar.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";
import { definePart } from "../../src/define.ts";

const widths = [320, 390, 768] as const;

// The app passes its own icon set's components; the workbench draws lucide's.
const icon =
  (Icon: typeof HouseIcon) =>
  ({ color, size }: { color: string; size: number }) => <Icon color={color} size={size} />;
const ICONS = {
  today: icon(HouseIcon),
  classes: icon(CalendarDaysIcon),
  timetable: icon(CalendarDaysIcon),
  program: icon(DumbbellIcon),
  bookings: icon(CalendarDaysIcon),
  messages: icon(MessageCircleIcon),
  profile: icon(UserRoundIcon),
} as const;

function App<K extends string>({ tabs, first }: { tabs: readonly Tab<K>[]; first: K }) {
  const [current, setCurrent] = useState<K>(first);
  const label = tabs.find((t) => t.key === current)?.label ?? "";
  return (
    <View style={{ flex: 1, height: "100%" }}>
      <View style={{ flex: 1 }}>
        <Screen title={label}>
          <Text tone="muted">Tap a tab to move between them.</Text>
        </Screen>
      </View>
      <TabBar tabs={tabs} current={current} onChange={setCurrent} />
    </View>
  );
}

export default definePart({
  name: "TabBar",
  source: "blocks/native-base/tab-bar.tsx",
  category: "Frames",
  scenarios: {
    "Three tabs": {
      widths,
      height: 480,
      render: () => (
        <App
          first="classes"
          tabs={[
            { key: "classes", label: "Classes", icon: ICONS.classes },
            { key: "bookings", label: "Bookings", icon: ICONS.bookings },
            { key: "profile", label: "Profile", icon: ICONS.profile },
          ]}
        />
      ),
    },
    "Five tabs": {
      widths,
      height: 480,
      render: () => (
        <App
          first="today"
          tabs={[
            { key: "today", label: "Today", icon: ICONS.today },
            { key: "classes", label: "Classes", icon: ICONS.classes },
            { key: "program", label: "Program", icon: ICONS.program },
            { key: "messages", label: "Messages", icon: ICONS.messages, badge: 3 },
            { key: "profile", label: "Profile", icon: ICONS.profile },
          ]}
        />
      ),
    },
    "Labels only": {
      widths,
      height: 480,
      note: "Without icons, as before: a bar of words.",
      render: () => (
        <App
          first="classes"
          tabs={[
            { key: "classes", label: "Classes" },
            { key: "bookings", label: "Bookings" },
            { key: "profile", label: "Profile" },
          ]}
        />
      ),
    },
    "Badge over 99": {
      widths,
      height: 480,
      render: () => (
        <App
          first="today"
          tabs={[
            { key: "today", label: "Today", icon: ICONS.today },
            { key: "messages", label: "Messages", icon: ICONS.messages, badge: 140 },
            { key: "profile", label: "Profile", icon: ICONS.profile },
          ]}
        />
      ),
    },
    "Long label": {
      widths,
      height: 480,
      note: "Five tabs, two with long labels: a label keeps to one line and is cut short.",
      render: () => (
        <App
          first="today"
          tabs={[
            { key: "today", label: "Today", icon: ICONS.today },
            { key: "timetable", label: "Timetable and bookings", icon: ICONS.timetable },
            { key: "program", label: "My training program", icon: ICONS.program },
            { key: "messages", label: "Messages", icon: ICONS.messages },
            { key: "profile", label: "Profile", icon: ICONS.profile },
          ]}
        />
      ),
    },
  },
});
