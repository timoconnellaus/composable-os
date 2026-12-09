// A record page as the design draws it: a property's header, tabs, a section and two details.
import { RecordLayout } from "@composable-os/ui/components/record";
import { recordSample } from "./shell/app-samples.tsx";

export default function RecordLayoutPreview({ values }: { values: Record<string, string> }) {
  const sample = recordSample(values.breakpoint === "phone");
  return (
    <RecordLayout
      recordHeader={sample.header}
      recordTabsBar={sample.tabs}
      main={sample.main}
      side={sample.side}
    />
  );
}
