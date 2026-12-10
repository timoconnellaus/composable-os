import { Button } from "../../../blocks/ui-button/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../../../blocks/ui-dialog/dialog.tsx";

export const width = 640;
// The picture is the dialog, open.
export const click = { role: "button", name: "Move the class" };

export default function Preview() {
  return (
    <div className="grid h-96 content-start">
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline" className="w-fit">
            Move the class
          </Button>
        </DialogTrigger>
        {/* In the middle of the picture, not of the window it is taken in. */}
        <DialogContent className="top-48 left-80">
          <DialogHeader>
            <DialogTitle>Move Strength 101?</DialogTitle>
            <DialogDescription>
              The 12 people booked are told the new time: Thu 10 Dec at 6:30 pm.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Keep it</Button>
            </DialogClose>
            <Button>Move the class</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
