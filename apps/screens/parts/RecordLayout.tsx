// A record page as the design draws it: a property's header, tabs, a section and two details.
import { RecordLayout } from "@composable-os/ui/components/record";
import { RecordSample } from "./shell/app-samples.tsx";

export default function RecordLayoutPreview() {
  return (
    <RecordLayout
      recordHeader={RecordSample.header}
      recordTabsBar={RecordSample.tabs}
      main={RecordSample.main}
      side={RecordSample.side}
    />
  );
}
