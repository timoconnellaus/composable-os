// The parts checks' preview of Native / TabBar: the design's three tabs, the second current (stage 95).
import { TabBar } from "../../../blocks/native-base/tab-bar.tsx";

const TABS = [
  { key: "day", label: "My day" },
  { key: "stock", label: "Van stock" },
  { key: "transfers", label: "Transfers" },
] as const;

export default function Preview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return <TabBar tabs={TABS} current="stock" onChange={() => {}} />;
}
