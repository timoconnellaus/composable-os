// The parts checks' preview of Native / Text: the words at the design's size, tone and weight;
// fit=hug is the text in a view that does not stretch it.
import { View } from "react-native";
import { Text } from "../../../blocks/native-base/text.tsx";

const SIZES = { title: "title", heading: "heading", body: "body", small: "small" } as const;
const TONES = { default: "default", muted: "muted", danger: "danger" } as const;

export default function Preview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const words = (
    <Text
      size={SIZES[values.size as keyof typeof SIZES] ?? "title"}
      tone={TONES[values.tone as keyof typeof TONES] ?? "default"}
      weight={values.weight === "semibold" ? "semibold" : "regular"}
    >
      {texts.text ?? "Van 1"}
    </Text>
  );
  return values.fit === "hug" ? <View style={{ alignItems: "flex-start" }}>{words}</View> : words;
}
