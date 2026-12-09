// The parts checks' preview of RowAction (design/tools/parts-styles.mjs, parts-pictures.mjs): the part
// with what its design's variant holds.
import { RowAction } from "../../../packages/ui/src/components/queue.tsx";

export default function Preview({ values }: { values: Record<string, string> }) {
  return (
    <RowAction
      touch={values.touch === "true"}
      state={values.state as "ready" | "done"}
      label="Mark sent"
      result="Order marked sent"
      undoLabel="Undo"
    />
  );
}
