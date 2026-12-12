// The parts checks' drawing of Alert, as its code link's template draws it: the mark, the title and the line under it (stage 95).
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { CircleAlertIcon } from "lucide-react";

export default function AlertPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const variant =
    values.variant === "destructive" || values.variant === "warning" ? values.variant : "default";
  return (
    <Alert variant={variant}>
      <CircleAlertIcon />
      <AlertTitle>{texts.title}</AlertTitle>
      <AlertDescription>{texts.description}</AlertDescription>
    </Alert>
  );
}
