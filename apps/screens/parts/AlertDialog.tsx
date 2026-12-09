// The parts checks' drawing of AlertDialog, as its code link's template draws it, open; action is its action button's variant (stage 95).
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@composable-os/ui/components/alert-dialog";

export default function AlertDialogPreview({ values }: { values: Record<string, string> }) {
  const destructive = values.action === "destructive";
  return (
    <AlertDialog open>
      <AlertDialogContent size={values.size === "sm" ? "sm" : "default"}>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel your membership?</AlertDialogTitle>
          <AlertDialogDescription>
            You keep your classes until 31 March. Nothing more is charged after that.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction variant={destructive ? "destructive" : "default"}>
            {destructive ? "Cancel it" : "Continue"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
