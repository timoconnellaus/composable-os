// The parts checks' preview of Native / Icon / check: lucide's Check in the design's tone.
import { Check } from "lucide-react-native";
import { Icon } from "../../../blocks/native-base/icon.tsx";

const TONES = { text: "text", muted: "muted", primary: "primary", onPrimary: "onPrimary" } as const;

export default function Preview({ values }: { values: Record<string, string> }) {
  const tone = TONES[values.tone as keyof typeof TONES] ?? "danger";
  return <Icon icon={Check} tone={tone} />;
}
