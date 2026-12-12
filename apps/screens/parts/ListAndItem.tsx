// The parts checks' preview of ListAndItem (design/tools/parts-styles.mjs, parts-pictures.mjs): the part
// with what its design's variant holds.
import { ListAndItem } from "../../../packages/ui/src/components/list-and-item.tsx";

export default function Preview({ values }: { values: Record<string, string> }) {
  return (
    <ListAndItem
      listWidth={values.listWidth as "wide" | "narrow" | "full"}
      list={
        <span className="text-xs text-muted-foreground">The list: QueueGroup with WorkRow</span>
      }
      item={
        <span className="text-xs text-muted-foreground">
          The open item: PaneHeading or PartyCard, what was said and done, MessageDraft
        </span>
      }
    />
  );
}
