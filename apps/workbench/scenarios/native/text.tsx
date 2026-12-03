import { View } from "react-native";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";
import { definePart } from "../../src/define.ts";

const widths = [320, 390, 768] as const;

export default definePart({
  name: "Text",
  source: "blocks/native-base/text.tsx",
  category: "Text and theme",
  scenarios: {
    "Every tone": {
      widths,
      height: 360,
      render: () => (
        <Screen title="Tones">
          <View style={{ gap: 12 }}>
            <Text>Plain: Bodyweight, Mon 2 Mar at 6:00 pm.</Text>
            <Text tone="muted">Muted: loading your bookings…</Text>
            <Text tone="danger">Danger: we couldn't book that class. Try again.</Text>
          </View>
        </Screen>
      ),
    },
    "Long text": {
      widths,
      height: 480,
      render: () => (
        <Screen title="About this class">
          <Text>
            Mobility is a slow, guided hour of joint work for every level: hips, shoulders, spine
            and ankles, with long holds and controlled movement through end range. Bring a mat, wear
            something you can move in, and arrive five minutes early if it's your first class.
          </Text>
          <Text tone="muted">
            Coach Alexandra · Main floor, Fairy Meadow · 16 places · cancel up to two hours before
          </Text>
          <Text tone="danger">
            This class is full. Join the waiting list and we'll message you if a place comes up
            before Monday at 4:00 pm.
          </Text>
        </Screen>
      ),
    },
    "Style wins over tone": {
      widths,
      height: 300,
      note: "A given style overrides the tone's colour.",
      render: () => (
        <Screen title="Overrides">
          <Text tone="muted" style={{ fontSize: 20, fontWeight: "600" }}>
            4 places left
          </Text>
        </Screen>
      ),
    },
  },
});
