// The shell on a desktop as the design draws it: the sidebar, the header, a place's tabs and Today.
import { AppHeader, AppShell, AppSidebar, PlaceTabs } from "@composable-os/ui/components/app-shell";
import { HeaderSamples, LineTabs, MenuSample, PageSample } from "./shell/app-samples.tsx";
import { InSidebar } from "./shell/samples.tsx";

export default function ShellDesktopPreview({ values }: { values: Record<string, string> }) {
  return (
    <InSidebar>
      <AppShell
        appSidebar={<AppSidebar productName="Product" menu={<MenuSample />} />}
        appHeader={<AppHeader {...HeaderSamples(false)} />}
        placeTabs={
          values.placeTabs === "false" ? undefined : (
            <PlaceTabs tabs={<LineTabs labels={["Today", "Tasks", "Waiting for you"]} />} />
          )
        }
        page={<PageSample />}
      />
    </InSidebar>
  );
}
