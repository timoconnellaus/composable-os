// The parts checks' drawing of Popover, as its code link's template draws it: opening hours (stage 95).
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
} from "@composable-os/ui/components/popover";

export default function PopoverPreview({
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Popover open>
      <PopoverAnchor />
      <PopoverContent>
        <PopoverHeader>
          <PopoverTitle>{texts.title}</PopoverTitle>
          <PopoverDescription>{texts.description}</PopoverDescription>
        </PopoverHeader>
      </PopoverContent>
    </Popover>
  );
}
