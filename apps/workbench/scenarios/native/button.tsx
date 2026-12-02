import { View } from "react-native";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { definePart } from "../../src/define.ts";

const nothing = () => {};

export default definePart({
  name: "Button",
  source: "blocks/native-base/button.tsx",
  category: "Actions",
  scenarios: {
    "Primary and quiet": {
      widths: [320, 390, 768],
      render: () => (
        <Screen title="Buttons">
          <View style={{ gap: 12 }}>
            <Button label="Book this class" onPress={nothing} />
            <Button label="Not now" quiet onPress={nothing} />
          </View>
        </Screen>
      ),
    },
    "Busy and disabled": {
      widths: [320, 390, 768],
      render: () => (
        <Screen title="Buttons">
          <View style={{ gap: 12 }}>
            <Button label="Booking…" busy onPress={nothing} />
            <Button label="Cancel" quiet busy onPress={nothing} />
            <Button label="Full" disabled onPress={nothing} />
            <Button label="Not now" quiet disabled onPress={nothing} />
          </View>
        </Screen>
      ),
    },
    "Long label": {
      widths: [320, 390, 768],
      render: () => (
        <Screen title="Buttons">
          <Button
            label="Join the waiting list for Saturday morning's beginners' mobility class"
            onPress={nothing}
          />
        </Screen>
      ),
    },
  },
});
