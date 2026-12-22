import { ToCheck, ToCheckItem } from "../../../blocks/ui-to-check/to-check.tsx";

export const width = 560;

export default function Preview() {
  return (
    <div className="p-4">
      <ToCheck
        title="To check"
        value={2}
        items={
          <>
            <ToCheckItem
              where="Week 1, Mon A3"
              what="Plank has no sets"
              hasAction
              action="Add sets"
            />
            <ToCheckItem
              where="Week 2, Thu B1"
              what="“Cable row” is not in the exercise bank"
              hasAction
              action="Choose an exercise"
            />
          </>
        }
      />
    </div>
  );
}
