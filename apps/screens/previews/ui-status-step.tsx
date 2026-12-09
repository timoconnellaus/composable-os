import { StatusStep } from "../../../blocks/ui-status-step/status-step.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-col">
      <StatusStep state="done" label="Booked" hasDetail detail="Mon 7 Dec, 9:14 am" />
      <StatusStep state="now" label="On the way" hasDetail detail="Sam is 20 minutes away" />
      <StatusStep state="next" label="Done" />
    </div>
  );
}
