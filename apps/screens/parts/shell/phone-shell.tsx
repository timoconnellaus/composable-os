// The phone's shell with what the app puts in it, for the two previews that draw it.
import { AppHeader, AppShellPhone, PlaceTabs } from "@composable-os/ui/components/app-shell";
import { HeaderSamples, LineTabs, PageSample } from "./app-samples.tsx";
import { InSidebar } from "./samples.tsx";

export function PhoneShellSample({ placeTabs = true }: { placeTabs?: boolean }) {
  return (
    <InSidebar>
      <AppShellPhone
        appHeader={<AppHeader {...HeaderSamples(true)} />}
        placeTabs={
          placeTabs ? (
            <PlaceTabs tabs={<LineTabs touch labels={["Today", "Tasks", "Waiting for you"]} />} />
          ) : undefined
        }
        page={<PageSample />}
      />
    </InSidebar>
  );
}
