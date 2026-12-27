import { HealthScreen } from "../../../blocks/native-health/health-screen.tsx";
import { healthParts, needsLetter } from "./data/health.ts";

const parts = healthParts(needsLetter);

/** A yes on the health form: the letter to send before they can train. */
export default function Preview() {
  return <HealthScreen {...parts} back="Account" onBack={() => {}} />;
}
