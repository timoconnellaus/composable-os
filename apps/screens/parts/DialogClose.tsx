// The parts checks' drawing of DialogClose: the close button of an open dialog (stage 95).
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@composable-os/ui/components/dialog";

export default function DialogClosePreview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Dialog open>
      <DialogContent>
        <DialogTitle>Rename the list</DialogTitle>
        <DialogDescription>The new name shows on every screen that uses it.</DialogDescription>
      </DialogContent>
    </Dialog>
  );
}
