// The parts check's preview of RowAction (design/tools/parts-a11y.mjs): the part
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
