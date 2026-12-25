import { BirthDateStep } from "../../../blocks/web-birth-date/birth-date-step.tsx";
import { leosDate } from "./data/ages.ts";

export const width = 420;

export default function Preview() {
  return (
    <BirthDateStep
      asked={leosDate}
      hooks={{ useGiveBirthDate: () => ({ mutateAsync: async () => ({}) }) }}
      onGiven={() => {}}
      onCancel={() => {}}
    />
  );
}
