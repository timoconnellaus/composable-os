// The parts checks' drawing of CommandDialog, as its code link's template draws it, with the
// design's shortcuts on Profile and Billing (stage 95).
import { CommandDialog } from "@composable-os/ui/components/command";
import { CommandSample } from "./Command.tsx";

export default function CommandDialogPreview({
  values,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <CommandDialog open showCloseButton={values.closeButton !== "false"}>
      <CommandSample shortcuts />
    </CommandDialog>
  );
}
