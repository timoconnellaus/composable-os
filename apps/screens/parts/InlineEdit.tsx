// The parts checks' preview of InlineEdit (design/tools/parts-styles.mjs, parts-pictures.mjs): the
// part with room around it. The edge it gains when pointed at or typed in is drawn outside its
// place (so the words beside it do not move), and a part at the page's corner has no outside.
import { InlineEdit } from "@composable-os/ui/components/inline-edit";

export default function InlineEditPreview({ values }: { values: Record<string, string> }) {
  return (
    <div className="p-1">
      <InlineEdit
        label="Program name"
        size={values.size as "title" | "text"}
        state={values.state === "editing" ? "editing" : "rest"}
        value="Value"
      />
    </div>
  );
}
