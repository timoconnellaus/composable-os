import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "../../../blocks/ui-alert-dialog/alert-dialog.tsx";
import { Button } from "../../../blocks/ui-button/button.tsx";

export const width = 640;
// Asked before it is done: the picture is the question, open.
export const click = { role: "button", name: "Cancel membership" };

export default function Preview() {
  return (
    <div className="grid h-96 content-start">
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" className="w-fit">
            Cancel membership
          </Button>
        </AlertDialogTrigger>
        {/* In the middle of the picture, not of the window it is taken in. */}
        <AlertDialogContent className="top-48 left-80">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel your membership?</AlertDialogTitle>
            <AlertDialogDescription>
              You keep your classes until 31 March. Nothing more is charged after that.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction variant="destructive">Cancel membership</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
