// The parts checks' drawing of Sheet, as its code link's template draws it: filtering visits, with two actions (stage 95).
import { Button } from "@composable-os/ui/components/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";

type Side = "top" | "right" | "bottom" | "left";

export default function SheetPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const side = (
    ["top", "bottom", "left"].includes(values.side ?? "") ? values.side : "right"
  ) as Side;
  return (
    <Sheet open>
      <SheetContent side={side} showCloseButton={values.closeButton !== "false"}>
        <SheetHeader>
          <SheetTitle>{texts.title}</SheetTitle>
          <SheetDescription>{texts.description}</SheetDescription>
        </SheetHeader>
        <SheetBody />
        <SheetFooter>
          <Button>Apply</Button>
          <Button variant="outline">Clear</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
