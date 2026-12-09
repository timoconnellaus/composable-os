// The parts checks' preview of Native / StepTrack: the track with the design's three steps in it.
import { Step, StepTrack } from "../../../blocks/native-base/step-track.tsx";

export default function Preview() {
  return (
    <StepTrack
      steps={
        <>
          <Step state="done" />
          <Step state="current" />
          <Step state="planned" />
        </>
      }
    />
  );
}
