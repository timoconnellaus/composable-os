import {
  PlanCell,
  PlanColumn,
  PlanGrid,
  PlanHead,
  PlanRow,
  PlanTop,
} from "../../../blocks/ui-plan-grid/plan-grid.tsx";

export const width = 720;

const weeks = ["Week 1", "Week 2", "Week 3", "Week 4"];

export default function Preview() {
  return (
    <div className="p-4">
      <PlanGrid
        rows={
          <>
            <PlanTop
              cells={
                <>
                  <PlanHead label="Base" />
                  <PlanHead label="Build" />
                </>
              }
            />
            <PlanTop cells={weeks.map((w) => <PlanColumn key={w} label={w} />)} />
            <PlanRow
              label="A1"
              title="Back squat"
              cells={
                <>
                  <PlanCell value="4 × 5" hasSecond second="70%" />
                  <PlanCell state="same" value="4 × 5" hasSecond second="70%" />
                  <PlanCell state="selected" value="5 × 3" hasSecond second="80%" />
                  <PlanCell value="5 × 3" hasSecond second="85%" />
                </>
              }
            />
            <PlanRow
              label="A2"
              title="Plank"
              cells={
                <>
                  <PlanCell value="3 × 30 s" />
                  <PlanCell state="same" value="3 × 30 s" />
                  <PlanCell state="check" value="No sets" />
                  <PlanCell state="none" value="–" />
                </>
              }
            />
          </>
        }
      />
    </div>
  );
}
