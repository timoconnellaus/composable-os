// The shell as the design draws it: the top bar, the slices under it on a phone, the sidebar on a
// desktop, a place's tabs and a page.
import { SliceShell } from "@composable-os/ui/components/slice-shell";
import {
  InSidebar,
  PageSample,
  PhoneLinksSample,
  SidebarSample,
  TabsSample,
  TopBarSample,
} from "./shell/samples.tsx";

export default function SliceShellPreview({ values }: { values: Record<string, string> }) {
  return (
    <InSidebar>
      <SliceShell
        topBar={
          <TopBarSample
            phone={values.breakpoint === "phone"}
            businessName="Marsh Plumbing & Gas"
            userName="Sam Rivera"
          />
        }
        sliceLinks={<PhoneLinksSample />}
        sliceSidebar={<SidebarSample />}
        placeTabs={<TabsSample />}
        page={<PageSample />}
      />
    </InSidebar>
  );
}
