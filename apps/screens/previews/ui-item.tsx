import { Badge } from "../../../blocks/ui-badge/badge.tsx";
import { Button } from "../../../blocks/ui-button/button.tsx";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "../../../blocks/ui-item/item.tsx";

export const width = 560;

export default function Preview() {
  return (
    <ItemGroup className="gap-2">
      <Item variant="outline" size="sm">
        <ItemContent>
          <ItemTitle>
            Morning HIIT <Badge variant="secondary">Booked</Badge>
          </ItemTitle>
          <ItemDescription>Monday 6:00 am · Jordan Lee · 5 places left</ItemDescription>
        </ItemContent>
        <ItemActions>
          <Button variant="outline" size="sm">
            Cancel
          </Button>
        </ItemActions>
      </Item>
      <Item variant="outline" size="sm">
        <ItemContent>
          <ItemTitle>Lunchtime mobility</ItemTitle>
          <ItemDescription>Monday 12:30 pm · Priya Nair · 2 places left</ItemDescription>
        </ItemContent>
        <ItemActions>
          <Button size="sm">Book</Button>
        </ItemActions>
      </Item>
      <Item variant="outline" size="sm" asChild>
        <a href="#strength">
          <ItemContent>
            <ItemTitle>Evening strength</ItemTitle>
            <ItemDescription>A row that is a link: the whole row opens the class.</ItemDescription>
          </ItemContent>
        </a>
      </Item>
    </ItemGroup>
  );
}
