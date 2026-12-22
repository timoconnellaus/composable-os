// The parts checks' drawing of AlertDialogMedia (stage 95): the design's bin, on its tile.
import { AlertDialogMedia } from "@composable-os/ui/components/alert-dialog";
import { Trash2Icon } from "lucide-react";

export default function AlertDialogMediaPreview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <AlertDialogMedia>
      <Trash2Icon />
    </AlertDialogMedia>
  );
}
