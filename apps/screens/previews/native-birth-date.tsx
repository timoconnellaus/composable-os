import { Screen } from "../../../blocks/native-base/screen.tsx";
import { BirthDateStep } from "../../../blocks/native-birth-date/birth-date-step.tsx";
import { leosDate } from "./data/ages.ts";

export default function Preview() {
  return (
    <Screen>
      <BirthDateStep
        asked={leosDate}
        hooks={{ useGiveBirthDate: () => ({ mutateAsync: async () => ({}) }) }}
        back="Little Movers"
        onBack={() => {}}
        onGiven={() => {}}
      />
    </Screen>
  );
}
