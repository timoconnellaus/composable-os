// The parts checks' preview of BoardColumn (design/tools/parts-styles.mjs, parts-pictures.mjs): the part
// with what its design's variant holds.
import { BoardCard, BoardColumn } from "../../../packages/ui/src/components/board.tsx";

export default function Preview(_: { values: Record<string, string> }) {
  return (
    <BoardColumn
      label="Label"
      value={3}
      cards={
        <BoardCard
          className="self-stretch"
          title="Hot water system leaking at the base"
          line="17 Albermarle Street, Newtown"
          fact1="WO-48213"
          fact2="Limit $500"
        />
      }
    />
  );
}
