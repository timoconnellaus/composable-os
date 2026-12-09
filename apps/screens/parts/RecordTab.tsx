// A record's tab as the design draws it, in the line of tabs that holds it.
import { RecordTab } from "@composable-os/ui/components/record";
import { InLineTabs } from "./shell/app-samples.tsx";

export default function RecordTabPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  // The design's shown tab is Overview; one not shown is Jobs.
  const label = texts.label ?? (values.active === "true" ? "Overview" : "Jobs");
  return (
    <InLineTabs value={values.active === "true" ? label : ""}>
      <RecordTab
        active={values.active === "true"}
        size={values.size === "touch" ? "touch" : "default"}
        label={label}
        tabsTriggerValue={label}
        hasCount={values.hasCount === "true"}
        count={texts.count ?? "3"}
      />
    </InLineTabs>
  );
}
