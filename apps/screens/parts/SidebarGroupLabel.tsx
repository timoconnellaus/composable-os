// The parts checks' drawing of SidebarGroupLabel (stage 95): as wide as a group's inside in the
// sidebar (256 less the group's padding), as the library draws it alone.
import { SidebarGroupLabel } from "@composable-os/ui/components/sidebar";

export default function SidebarGroupLabelPreview({
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <div className="w-60">
      <SidebarGroupLabel>{texts.label}</SidebarGroupLabel>
    </div>
  );
}
