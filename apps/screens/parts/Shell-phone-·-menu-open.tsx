// The phone's shell with its menu open, as the design draws it.
import { AppShellPhoneMenuOpen, AppSidebarPhone } from "@composable-os/ui/components/app-shell";
import { MenuSample } from "./shell/app-samples.tsx";
import { PhoneShellSample } from "./shell/phone-shell.tsx";
import { InSidebar } from "./shell/samples.tsx";

export default function ShellPhoneMenuOpenPreview() {
  return (
    <AppShellPhoneMenuOpen
      shell={<PhoneShellSample />}
      menu={
        <InSidebar>
          <AppSidebarPhone productName="Product" menu={<MenuSample touch />} />
        </InSidebar>
      }
    />
  );
}
