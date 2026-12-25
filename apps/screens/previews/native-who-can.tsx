import { Screen } from "../../../blocks/native-base/screen.tsx";
import { WhoCanStep } from "../../../blocks/native-who-can/who-can-step.tsx";
import { student, whoHooks } from "./data/who-can.ts";

export default function Preview() {
  return (
    <Screen>
      <WhoCanStep
        asked={student}
        hooks={whoHooks}
        back="Unlimited"
        onBack={() => {}}
        onGiven={() => {}}
      />
    </Screen>
  );
}
