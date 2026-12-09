// The parts checks' preview of Native / Icon / chevron-right: lucide's ChevronRight in the design's tone.
import { ChevronRight } from "lucide-react-native";
import { Icon } from "../../../blocks/native-base/icon.tsx";

const TONES = { text: "text", muted: "muted", primary: "primary", onPrimary: "onPrimary" } as const;

export default function Preview({ values }: { values: Record<string, string> }) {
  const tone = TONES[values.tone as keyof typeof TONES] ?? "danger";
  return <Icon icon={ChevronRight} tone={tone} />;
}
