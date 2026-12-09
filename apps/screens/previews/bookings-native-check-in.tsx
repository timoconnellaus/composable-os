import { View } from "react-native";
import { MyCodeView } from "../../../packs/bookings/blocks/bookings-native-check-in/my-code-view.tsx";

// The member's code, drawn by its view: the screen counts seconds down from the host's
// `refreshAt`, which a picture cannot hold still. (The PIN's keypad is native-base's Keypad.)

/** A stand-in for the app's QR drawing: a fixed pattern, so the picture is the same every time. */
function SampleCode({ size }: { size: number }) {
  const cells = 21;
  const cell = size / cells;
  return (
    <View style={{ width: size, height: size, flexDirection: "row", flexWrap: "wrap" }}>
      {Array.from({ length: cells * cells }, (_, i) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed grid, never reordered
          key={i}
          style={{
            width: cell,
            height: cell,
            backgroundColor: ((i * 2654435761) >>> 0) % 7 < 3 ? "#111111" : "#ffffff",
          }}
        />
      ))}
    </View>
  );
}

const none = () => undefined;

export default function Preview() {
  return (
    <MyCodeView
      pattern={<SampleCode size={168} />}
      texts={[
        { id: "code", code: "4829 1573", size: "title", tone: "default" },
        { id: "next", code: "New code in 18 seconds", size: "small", tone: "muted" },
      ]}
      detail=""
      bookingsLine="6:00 pm Strength"
      bookingsBack={none}
      checkInPinPress={none}
    />
  );
}
