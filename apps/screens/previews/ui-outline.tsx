import {
  OutlineGroup,
  OutlineRow,
  OutlineSubRow,
  OutlineText,
} from "../../../blocks/ui-outline/outline.tsx";

export const width = 640;

export default function Preview() {
  return (
    <div className="flex flex-col gap-2 p-4">
      <OutlineGroup
        label="Warm-up"
        rows={<OutlineText text="Easy bike, 5 minutes; 2 × 10 band pull-aparts." />}
      />
      <OutlineGroup
        label="A"
        rows={
          <>
            <OutlineRow
              label="A1"
              title="Back squat"
              facts="4 × 5 at 70% · rest 3:00"
              state="selected"
            />
            <OutlineRow
              label="A2"
              title="Push-up"
              hasTag
              tag="3 levels"
              hasFacts={false}
              hasUnder
              under={
                <>
                  <OutlineSubRow label="L1" title="Incline push-up" facts="3 × 10" />
                  <OutlineSubRow label="L2" title="Push-up" facts="3 × 8" />
                  <OutlineSubRow label="L3" title="Deficit push-up" facts="3 × 6" />
                </>
              }
              hasNote
              note="Elbows in, chest to the floor."
              hasNoteFor
              noteFor="Members"
            />
            <OutlineRow label="A3" title="Plank" tone="check" facts="No sets" />
          </>
        }
      />
    </div>
  );
}
