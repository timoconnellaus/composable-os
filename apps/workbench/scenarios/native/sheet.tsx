import { View } from "react-native";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { Field } from "../../../../blocks/native-base/field.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Sheet } from "../../../../blocks/native-base/sheet.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";
import { definePart } from "../../src/define.ts";

const widths = [320, 390, 768] as const;
const nothing = () => {};

function Behind() {
  return (
    <Screen title="Monday">
      <Text>Bodyweight · 6:00 am</Text>
      <Text tone="muted">4 places left</Text>
    </Screen>
  );
}

const waiver = [
  "I understand that movement training involves physical exertion and a risk of injury.",
  "I will tell the coach about any injury, illness or medication that could affect my training before the class starts.",
  "I will warm up as directed, use the equipment as shown, and stop if I feel pain, dizziness or shortness of breath.",
  "I will put equipment back where it came from and wipe it down after use.",
  "Bookings cancelled less than two hours before the class count as attended.",
  "Three missed classes in a month without cancelling pauses online booking for a week.",
  "Children under 16 train only in the kids' classes, with a parent or guardian's consent on file.",
  "Photos and video may be taken in class for the gym's own pages; tell the coach if you would rather not appear.",
  "Membership fees are billed monthly in advance and are not refunded for missed classes.",
  "I have read and agree to these terms.",
];

export default definePart({
  name: "Sheet",
  source: "blocks/native-base/sheet.tsx",
  category: "Frames",
  scenarios: {
    Short: {
      widths,
      render: () => (
        <>
          <Behind />
          <Sheet open title="Cancel this booking?" onClose={nothing}>
            <Text tone="muted">
              Bodyweight, Mon 2 Mar at 6:00 pm. Your place goes to the next person waiting.
            </Text>
            <View style={{ gap: 12 }}>
              <Button label="Cancel booking" onPress={nothing} />
              <Button label="Keep it" quiet onPress={nothing} />
            </View>
          </Sheet>
        </>
      ),
    },
    "No title": {
      widths,
      height: 480,
      render: () => (
        <>
          <Behind />
          <Sheet open onClose={nothing}>
            <Text>You're booked in. See you Monday at 6:00 pm.</Text>
            <Button label="Done" onPress={nothing} />
          </Sheet>
        </>
      ),
    },
    "Long content": {
      widths,
      note: "Taller than the screen: the sheet has no max height or scrolling.",
      render: () => (
        <>
          <Behind />
          <Sheet open title="Gym rules and waiver" onClose={nothing}>
            {waiver.map((line) => (
              <Text key={line}>{line}</Text>
            ))}
            <Button label="I agree" onPress={nothing} />
          </Sheet>
        </>
      ),
    },
    "With a field": {
      widths,
      note: "The keyboard can't be drawn on the web; this is the sheet with the field before it opens.",
      render: () => (
        <>
          <Behind />
          <Sheet open title="Message the coach" onClose={nothing}>
            <Field
              label="Message"
              multiline
              numberOfLines={3}
              placeholder="Running ten minutes late"
            />
            <Button label="Send" onPress={nothing} />
          </Sheet>
        </>
      ),
    },
  },
});
