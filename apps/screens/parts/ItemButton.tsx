// The parts checks' drawing of ItemButton, as its code link's template draws it: a class to open, with its time under its name (stage 95).
import {
  ItemButton,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@composable-os/ui/components/item";
import { ChevronRightIcon } from "lucide-react";

export default function ItemButtonPreview({ values }: { values: Record<string, string> }) {
  return (
    <ItemButton
      variant={
        values.variant === "default" ? "default" : values.variant === "muted" ? "muted" : "outline"
      }
      size={values.size === "default" ? "default" : "sm"}
      aria-pressed={values.pressed === "true"}
      disabled={values.disabled === "true"}
    >
      <ItemContent>
        <ItemTitle>Evening strength</ItemTitle>
        <ItemDescription>Thursday 6:30 pm · Sam Okafor</ItemDescription>
      </ItemContent>
      <ChevronRightIcon className="size-4 text-muted-foreground" />
    </ItemButton>
  );
}
