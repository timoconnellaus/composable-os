import { BoardCard, BoardColumn } from "../../../blocks/ui-board/board.tsx";

export const width = 320;

export default function Preview() {
  return (
    <BoardColumn
      label="Contacted"
      value={2}
      cards={
        <>
          <BoardCard
            className="self-stretch"
            title="Hannah Weiss"
            line="Call back Thursday after 5 pm"
            fact1="Phone call · 1 day"
            fact2="SO"
          />
          <BoardCard
            className="self-stretch"
            title="Samir Qureshi"
            line="Emailed prices"
            fact1="Website form · 5 days"
            fact2="TL"
            hasAttention
            attention="Quiet 5 days"
          />
        </>
      }
    />
  );
}
