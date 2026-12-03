import { List } from "../../../../blocks/native-base/list.tsx";
import { Row } from "../../../../blocks/native-base/row.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { definePart } from "../../src/define.ts";

const widths = [320, 390, 768] as const;
const nothing = () => {};

export default definePart({
  name: "Row",
  source: "blocks/native-base/row.tsx",
  category: "Lists",
  scenarios: {
    "Pressable and static": {
      widths,
      height: 360,
      note: "The first two open something; the last two don't. Nothing on screen says which.",
      render: () => (
        <Screen title="Monday">
          <List>
            {[
              <Row key="a" title="Bodyweight" detail="6:00 am · 4 places left" onPress={nothing} />,
              <Row key="b" title="Mobility" detail="6:00 pm · Full" onPress={nothing} />,
              <Row key="c" title="Gym closes early" detail="Public holiday hours" />,
              <Row key="d" title="No detail" />,
            ]}
          </List>
        </Screen>
      ),
    },
    "Long title and detail": {
      widths,
      height: 420,
      render: () => (
        <Screen title="Monday">
          <List>
            {[
              <Row
                key="a"
                title="Saturday morning beginners' mobility and handstand foundations with Coach Alexandra"
                detail="Sat 7 Mar, 8:00 am to 9:30 am · Main floor, Fairy Meadow · 2 places left · bring a yoga mat and a resistance band"
                onPress={nothing}
              />,
              <Row
                key="b"
                title="Strength"
                detail="Waiting list: you are fourth of six people waiting for a place in this class"
                onPress={nothing}
              />,
              <Row key="c" title="Supercalifragilisticexpialidocious-unbroken-word-in-a-title" />,
            ]}
          </List>
        </Screen>
      ),
    },
  },
});
