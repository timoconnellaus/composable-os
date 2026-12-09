// The parts checks' drawing of SheetClose: the close button of an open sheet (stage 95).
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@composable-os/ui/components/sheet";

export default function SheetClosePreview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Sheet open>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Filter visits</SheetTitle>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  );
}
