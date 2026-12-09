import { TimelineEntry } from "../../../blocks/ui-timeline/timeline.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-col">
      <TimelineEntry
        what="Quote sent"
        meta="Mon 7 Dec · Sam Example"
        hasBody
        body="Q-1042, $1,840.00"
      />
      <TimelineEntry
        kind="attention"
        what="Customer asked for a change"
        meta="Tue 8 Dec · Alex Example"
      />
      <TimelineEntry what="Visit booked" meta="Wed 9 Dec · Office" />
    </div>
  );
}
