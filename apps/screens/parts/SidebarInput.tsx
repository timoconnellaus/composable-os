// The parts checks' drawing of SidebarInput, with its design's words (stage 95).
import { SidebarInput } from "@composable-os/ui/components/sidebar";

export default function SidebarInputPreview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return <SidebarInput placeholder="you@example.com" />;
}
