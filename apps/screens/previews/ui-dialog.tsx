import { Button } from "../../../blocks/ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../../../blocks/ui-dialog/dialog.tsx";

export const width = 640;
export const click = { role: "button", name: "Move class" };

export default function Preview() {
  return (
    <div className="grid h-96 content-start">
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline" className="w-fit">
            Move class
          </Button>
        </DialogTrigger>
        {/* In the middle of the picture, not of the window it is taken in. */}
        <DialogContent className="top-48 left-80">
          <DialogHeader>
            <DialogTitle>Move Morning HIIT</DialogTitle>
            <DialogDescription>The 12 people booked are told of the new time.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button>Move it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
