// The parts checks' preview of Native / Segments: the design's count and current are data here
// (which segments there are, and which is current).
import { Segments } from "../../../blocks/native-base/segments.tsx";

const ALL = [
  { key: "1", label: "Low 3" },
  { key: "2", label: "All parts 15" },
  { key: "3", label: "Not counted 9" },
] as const;

export default function Preview({ values }: { values: Record<string, string> }) {
  const [first, second, third] = ALL;
  return (
    <Segments
      segments={values.count === "3" ? [first, second, third] : [first, second]}
      current={values.current ?? "1"}
      onChange={() => {}}
    />
  );
}
