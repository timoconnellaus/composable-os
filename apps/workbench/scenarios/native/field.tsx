import { View } from "react-native";
import { Field } from "../../../../blocks/native-base/field.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { definePart } from "../../src/define.ts";

const widths = [320, 390, 768] as const;

export default definePart({
  name: "Field",
  source: "blocks/native-base/field.tsx",
  category: "Forms",
  scenarios: {
    "Empty and filled": {
      widths,
      height: 360,
      render: () => (
        <Screen title="Your details">
          <View style={{ gap: 16 }}>
            <Field label="Name" placeholder="As it appears on your card" />
            <Field
              label="Email"
              defaultValue="sam.taylor@example.com"
              keyboardType="email-address"
            />
            <Field label="Phone" placeholder="04xx xxx xxx" keyboardType="phone-pad" />
          </View>
        </Screen>
      ),
    },
    Invalid: {
      widths,
      height: 360,
      note: "The error is drawn under the field in the danger colour; check it reads on the dark brand.",
      render: () => (
        <Screen title="Your details">
          <View style={{ gap: 16 }}>
            <Field label="Email" defaultValue="sam.taylor@" error="Enter a whole email address." />
            <Field
              label="Emergency contact phone number"
              defaultValue="12"
              error="That number is too short to be a phone number. Australian mobiles have ten digits, starting 04."
            />
          </View>
        </Screen>
      ),
    },
    Multiline: {
      widths,
      height: 420,
      render: () => (
        <Screen title="Injuries">
          <Field
            label="Anything your coach should know"
            multiline
            numberOfLines={5}
            defaultValue={
              "Left shoulder: rotator cuff strain from March, still sore overhead.\nRight knee: no deep squats under load until the physio clears it.\nOtherwise happy to do everything."
            }
          />
        </Screen>
      ),
    },
    "Not editable": {
      widths,
      height: 360,
      note: "editable={false}: there is no read-only look, so it draws like a field you can type in.",
      render: () => (
        <Screen title="Membership">
          <View style={{ gap: 16 }}>
            <Field label="Member number" defaultValue="GM-00412" editable={false} />
            <Field label="Plan" defaultValue="Unlimited classes, monthly" editable={false} />
          </View>
        </Screen>
      ),
    },
    "Long label and value": {
      widths,
      height: 360,
      render: () => (
        <Screen title="Booking note">
          <Field
            label="What would you like the coach running Saturday morning's beginners' mobility class to know before you arrive?"
            defaultValue="First class back after six weeks off with a hamstring tear, so I'll be taking it easy on the forward folds."
          />
        </Screen>
      ),
    },
  },
});
