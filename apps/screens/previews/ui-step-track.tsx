import { Step, StepTrack } from "../../../blocks/ui-step-track/step-track.tsx";

export const width = 560;

export default function Preview() {
  return (
    <div className="p-4">
      <StepTrack
        steps={
          <>
            <Step state="done" number="1" name="Tuck" />
            <Step state="current" number="2" name="Advanced tuck" />
            <Step state="planned" number="3" name="Straddle" />
            <Step state="covered" number="4" name="Full" />
          </>
        }
      />
    </div>
  );
}
