// The parts checks' preview of RowAction (design/tools/parts-styles.mjs, parts-pictures.mjs): the part
// with what its design's variant holds, in a row's 14px words: its Undo is an inline button, which
// takes the size of the words around it.
import { RowAction } from "../../../packages/ui/src/components/queue.tsx";

export default function Preview({ values }: { values: Record<string, string> }) {
  return (
    <RowAction
      className="text-sm"
      touch={values.touch === "true"}
      state={values.state as "ready" | "done"}
      label="Mark sent"
      result="Order marked sent"
      undoLabel="Undo"
    />
  );
}
