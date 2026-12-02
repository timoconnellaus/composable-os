import { Button } from "../../../../blocks/native-base/button.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { Row } from "../../../../blocks/native-base/row.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";
import { definePart } from "../../src/define.ts";

const widths = [320, 390, 768] as const;
const nothing = () => {};

const sessions = Array.from({ length: 20 }, (_, i) => ({
  id: `week-${Math.floor(i / 3) + 1}-day-${(i % 3) + 1}`,
  title: `Week ${Math.floor(i / 3) + 1}, day ${(i % 3) + 1}`,
  detail: i < 5 ? "Done" : "Not started",
})).map((s) => <Row key={s.id} title={s.title} detail={s.detail} onPress={nothing} />);

export default definePart({
  name: "Screen",
  source: "blocks/native-base/screen.tsx",
  category: "Frames",
  scenarios: {
    "Short content": {
      widths,
      render: () => (
        <Screen title="Profile">
          <Text>Sam Taylor</Text>
          <Text tone="muted">Member since March 2024</Text>
          <Button label="Sign out" quiet onPress={nothing} />
        </Screen>
      ),
    },
    "Long content": {
      widths,
      note: "Taller than the frame: it scrolls.",
      render: () => (
        <Screen title="Your program">
          <Text tone="muted">Strength, 8 weeks, three days a week.</Text>
          <List>{sessions}</List>
          <Button label="Start today's session" onPress={nothing} />
        </Screen>
      ),
    },
    "No title": {
      widths,
      render: () => (
        <Screen>
          <Text>Scan your code at the door to check in.</Text>
          <Button label="Show my code" onPress={nothing} />
        </Screen>
      ),
    },
    "Long title": {
      widths,
      render: () => (
        <Screen title="Saturday morning beginners' mobility and handstand foundations">
          <Text tone="muted">Sat 7 Mar, 8:00 am · Coach Alexandra</Text>
          <Button label="Book this class" onPress={nothing} />
        </Screen>
      ),
    },
  },
});
