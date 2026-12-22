// The parts checks' drawing of Item, as its code link's template draws it: a class with its time, coach and places, and an action (stage 95). An item that is pointed at or focused is a link.
import { Button } from "@composable-os/ui/components/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@composable-os/ui/components/item";

export default function ItemPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const variant =
    values.variant === "outline" || values.variant === "muted" ? values.variant : "default";
  const size = values.size === "sm" ? "sm" : "default";
  const inner = (
    <>
      <ItemContent>
        <ItemTitle>{texts.title}</ItemTitle>
        <ItemDescription>{texts.description}</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button variant="outline" size="sm">
          Cancel
        </Button>
      </ItemActions>
    </>
  );
  if (values.state === "hover" || values.state === "focus")
    return (
      <Item variant={variant} size={size} asChild>
        <a href="#class">{inner}</a>
      </Item>
    );
  return (
    <Item variant={variant} size={size}>
      {inner}
    </Item>
  );
}
