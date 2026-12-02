import { Button } from "@composable-os/ui/components/button";
import {
  Item,
  ItemActions,
  ItemButton,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@composable-os/ui/components/item";
import { CalendarIcon, ChevronRightIcon, DumbbellIcon } from "lucide-react";
import { Fragment } from "react";
import { definePart } from "../../src/define.ts";

const PICTURE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#c4a77d"/><rect x="6" y="18" width="28" height="4" fill="#333"/><rect x="6" y="12" width="5" height="16" fill="#333"/><rect x="29" y="12" width="5" height="16" fill="#333"/></svg>',
)}`;

const CLASSES = [
  ["Strength", "Tuesday 6:00am, Coach Priya"],
  ["Mobility", "Tuesday 12:15pm, Coach Sam"],
  ["Olympic lifting", "Wednesday 5:30pm, Coach Bartholomew"],
] as const;

export default definePart({
  name: "Item",
  source: "packages/ui/src/components/item.tsx",
  category: "Layout and data",
  scenarios: {
    "Variants and sizes": () => (
      <div className="flex flex-col gap-3 p-4">
        {(["default", "outline", "muted"] as const).map((variant) =>
          (["default", "sm"] as const).map((size) => (
            <Item key={`${variant}-${size}`} variant={variant} size={size}>
              <ItemContent>
                <ItemTitle>
                  {variant}, {size}
                </ItemTitle>
                <ItemDescription>Strength, Tuesday 6:00am</ItemDescription>
              </ItemContent>
            </Item>
          )),
        )}
      </div>
    ),
    "Icon and image media": () => (
      <div className="flex flex-col gap-3 p-4">
        <Item variant="outline">
          <ItemMedia variant="icon">
            <CalendarIcon />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>Next class</ItemTitle>
            <ItemDescription>Strength, Tuesday 6:00am</ItemDescription>
          </ItemContent>
        </Item>
        <Item variant="outline">
          <ItemMedia variant="image">
            <img src={PICTURE} alt="" />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>Back squat</ItemTitle>
            <ItemDescription>5 sets of 5 at 80%</ItemDescription>
          </ItemContent>
        </Item>
      </div>
    ),
    "Long title": {
      note: "titles don't truncate",
      render: () => (
        <div className="p-4">
          <Item variant="outline">
            <ItemMedia variant="icon">
              <DumbbellIcon />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>
                Strength and conditioning for beginners with Coach Bartholomew, every Tuesday and
                Thursday
              </ItemTitle>
              <ItemDescription>
                Bring a water bottle and a towel. Members on a class pack use two credits for this
                class because it runs for ninety minutes.
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button size="sm">Book</Button>
            </ItemActions>
          </Item>
        </div>
      ),
    },
    "Actions in a list": () => (
      <div className="p-4">
        <ItemGroup>
          {CLASSES.map(([title, when], i) => (
            <Fragment key={title}>
              {i > 0 ? <ItemSeparator /> : null}
              <Item>
                <ItemContent>
                  <ItemTitle>{title}</ItemTitle>
                  <ItemDescription>{when}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Button variant="outline" size="sm">
                    Cancel
                  </Button>
                  <Button size="sm">Check in</Button>
                </ItemActions>
              </Item>
            </Fragment>
          ))}
        </ItemGroup>
      </div>
    ),
    "ItemButton: plain, pressed, disabled": () => (
      <div className="flex flex-col gap-2 p-4">
        <ItemButton>
          <ItemContent>
            <ItemTitle>Unlimited</ItemTitle>
            <ItemDescription>$189 a month</ItemDescription>
          </ItemContent>
          <ChevronRightIcon className="size-4" />
        </ItemButton>
        <ItemButton aria-pressed>
          <ItemContent>
            <ItemTitle>10-class pack</ItemTitle>
            <ItemDescription>$220, valid for three months</ItemDescription>
          </ItemContent>
          <ChevronRightIcon className="size-4" />
        </ItemButton>
        <ItemButton disabled>
          <ItemContent>
            <ItemTitle>Founding member</ItemTitle>
            <ItemDescription>No longer offered</ItemDescription>
          </ItemContent>
        </ItemButton>
      </div>
    ),
    "As a link": {
      note: "a link via asChild: does it get the touch height?",
      render: () => (
        <div className="p-4">
          <Item asChild variant="outline" size="sm">
            <a href="#member">
              <ItemContent>
                <ItemTitle>Jordan Price</ItemTitle>
                <ItemDescription>Unlimited, joined January</ItemDescription>
              </ItemContent>
              <ChevronRightIcon className="size-4" />
            </a>
          </Item>
        </div>
      ),
    },
  },
});
