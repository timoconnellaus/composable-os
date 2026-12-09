// A place's tabs as the design draws them: three, the first shown.
import { PlaceTabs } from "@composable-os/ui/components/app-shell";
import { LineTabs } from "./shell/app-samples.tsx";

export default function PlaceTabsPreview({ values }: { values: Record<string, string> }) {
  return (
    <PlaceTabs
      tabs={
        <LineTabs
          labels={["Today", "Tasks", "Waiting for you"]}
          touch={values.breakpoint === "phone"}
        />
      }
    />
  );
}
