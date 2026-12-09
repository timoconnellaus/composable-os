// A record's bar of tabs as the design draws it: four, the second with a count.
import { RecordTabsBar } from "@composable-os/ui/components/record";
import { RecordTabsSample } from "./shell/app-samples.tsx";

export default function RecordTabsBarPreview() {
  return <RecordTabsBar tabs={<RecordTabsSample />} />;
}
