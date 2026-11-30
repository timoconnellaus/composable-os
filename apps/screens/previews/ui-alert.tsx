import { Alert, AlertDescription, AlertTitle } from "../../../blocks/ui-alert/alert.tsx";
import { Button } from "../../../blocks/ui-button/button.tsx";

export const width = 520;

export default function Preview() {
  return (
    <div className="grid gap-4">
      <Alert variant="destructive">
        <AlertTitle>Not taken</AlertTitle>
        <AlertDescription>
          <p>Someone else took this shift first.</p>
          <p>Ask your manager about the next one.</p>
        </AlertDescription>
      </Alert>
      <Alert>
        <AlertDescription className="gap-2 text-foreground">
          <p>Not ticked: Press, Row.</p>
          <div className="flex gap-2">
            <Button size="sm">Finish anyway</Button>
            <Button size="sm" variant="ghost">
              Keep going
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    </div>
  );
}
