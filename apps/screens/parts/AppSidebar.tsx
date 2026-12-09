// The app's sidebar as the design draws it: the product's name over its menu.
import { AppSidebar } from "@composable-os/ui/components/app-shell";
import { MenuSample } from "./shell/app-samples.tsx";
import { InSidebar } from "./shell/samples.tsx";

export default function AppSidebarPreview() {
  return (
    <InSidebar>
      <AppSidebar productName="Product" menu={<MenuSample />} />
    </InSidebar>
  );
}
