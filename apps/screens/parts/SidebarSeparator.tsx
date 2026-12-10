// The parts checks' drawing of SidebarSeparator (stage 95): across a sidebar 256 wide.
import { SidebarSeparator } from "@composable-os/ui/components/sidebar";

export default function SidebarSeparatorPreview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <div className="w-64">
      <SidebarSeparator />
    </div>
  );
}
