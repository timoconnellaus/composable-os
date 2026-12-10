// The app's sidebar on a phone, as the design draws it: every row 44 high.
import { AppSidebarPhone } from "@composable-os/ui/components/app-shell";
import { MenuSample } from "./shell/app-samples.tsx";
import { InSidebar } from "./shell/samples.tsx";

export default function AppSidebarPhonePreview() {
  return (
    <InSidebar>
      <AppSidebarPhone productName="Product" menu={<MenuSample touch />} />
    </InSidebar>
  );
}
