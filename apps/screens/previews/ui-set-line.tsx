import { SetCell, SetLine } from "../../../blocks/ui-set-line/set-line.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-col gap-3">
      <SetLine
        hasSet
        set="1"
        cells={
          <>
            <SetCell className="min-w-0 flex-1" hasLabel label="Reps" value="5" />
            <SetCell
              className="min-w-0 flex-1"
              hasLabel
              label="Weight"
              value="67.5"
              hasUnit
              unit="kg"
            />
          </>
        }
      />
      <SetLine
        hasSet
        set="2"
        cells={
          <>
            <SetCell
              className="min-w-0 flex-1"
              state="editing"
              value="4"
              name="Reps, set 2"
              whole
            />
            <SetCell className="min-w-0 flex-1" value="67.5" hasUnit unit="kg" />
          </>
        }
      />
    </div>
  );
}
