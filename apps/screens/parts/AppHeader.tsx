// The app's header as the design draws it, with what the app puts in it.
import { AppHeader } from "@composable-os/ui/components/app-shell";
import { HeaderSamples } from "./shell/app-samples.tsx";
import { InSidebar } from "./shell/samples.tsx";

export default function AppHeaderPreview({ values }: { values: Record<string, string> }) {
  return (
    <InSidebar>
      <AppHeader {...HeaderSamples(values.breakpoint === "phone")} />
    </InSidebar>
  );
}
