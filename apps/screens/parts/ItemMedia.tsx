// The parts checks' drawing of ItemMedia (stage 95): the design's calendar mark, bare or on its
// tile, or a picture (any picture: the check knows a sample photo differs).
import { ItemMedia } from "@composable-os/ui/components/item";
import { CalendarIcon } from "lucide-react";

const PHOTO =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#a3a3a3"/></svg>',
  );

export default function ItemMediaPreview({
  values,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  if (values.variant === "image")
    return (
      <ItemMedia variant="image">
        <img src={PHOTO} alt="" />
      </ItemMedia>
    );
  return (
    <ItemMedia variant={values.variant === "icon" ? "icon" : "default"}>
      <CalendarIcon className="size-4" />
    </ItemMedia>
  );
}
