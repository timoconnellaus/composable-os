// The slices as the design draws them: four, one current with something waiting, one with a count.
import { SliceLinks } from "@composable-os/ui/components/slice-shell";
import { LinksSample } from "./shell/samples.tsx";

export default function SliceLinksPreview({ values }: { values: Record<string, string> }) {
  return (
    <SliceLinks links={<LinksSample size={values.breakpoint === "phone" ? "phone" : "bar"} />} />
  );
}
