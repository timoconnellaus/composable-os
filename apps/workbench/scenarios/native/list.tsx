import { List } from "../../../../blocks/native-base/list.tsx";
import { Row } from "../../../../blocks/native-base/row.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { definePart } from "../../src/define.ts";

const widths = [320, 390, 768] as const;
const nothing = () => {};

const classes = ["Bodyweight", "Mobility", "Handstands", "Strength", "Open gym"];
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const fifty = Array.from({ length: 50 }, (_, i) => ({
  id: `class-${i}`,
  title: `${classes[i % classes.length]}`,
  detail: `${days[i % days.length]} ${6 + (i % 12)}:${i % 2 ? "30" : "00"} · ${(i * 7) % 16} of 16 places left`,
}));

export default definePart({
  name: "List",
  source: "blocks/native-base/list.tsx",
  category: "Lists",
  scenarios: {
    Empty: {
      widths,
      height: 240,
      render: () => (
        <Screen title="Your bookings">
          <List empty="You have no classes booked this week.">{[]}</List>
        </Screen>
      ),
    },
    "Empty, default words": {
      widths,
      height: 240,
      note: "No `empty` given: the list's own fixed English.",
      render: () => (
        <Screen title="Your bookings">
          <List>{[]}</List>
        </Screen>
      ),
    },
    "One row": {
      widths,
      height: 260,
      render: () => (
        <Screen title="Your bookings">
          <List>
            {[<Row key="a" title="Mobility" detail="Mon 2 Mar, 6:00 pm" onPress={nothing} />]}
          </List>
        </Screen>
      ),
    },
    "Fifty rows": {
      widths,
      note: "Scrolls inside the screen.",
      render: () => (
        <Screen title="Timetable">
          <List>
            {fifty.map((r) => (
              <Row key={r.id} title={r.title} detail={r.detail} onPress={nothing} />
            ))}
          </List>
        </Screen>
      ),
    },
  },
});
