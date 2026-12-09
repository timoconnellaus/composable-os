// The parts checks' preview of Queue (design/tools/parts-styles.mjs, parts-pictures.mjs): the part
// with what its design's variant holds.
import { Queue, QueueGroup, WorkRow } from "../../../packages/ui/src/components/queue.tsx";

const ROWS = [
  {
    title: "Hot water system leaking at the base",
    line: "17 Albermarle Street, Newtown · Inner West Property Co WO-48213",
    fact1: "Jack Morrison",
    fact2: "Limit $500",
    fact3: "Came in today",
  },
  {
    title: "Blocked shower drain",
    line: "5/212 Enmore Road, Enmore · Inner West Property Co WO-48190",
    fact1: "Sofia Rossi",
    fact2: "Limit $400",
    fact3: "Texted yesterday",
  },
];

export default function Preview(_: { values: Record<string, string> }) {
  return (
    <Queue
      groups={
        <QueueGroup
          className="self-stretch"
          label="Waiting on the tenant"
          count={3}
          rows={ROWS.map((row, i) => (
            <WorkRow key={row.title} className="self-stretch" divider={i > 0} {...row} />
          ))}
        />
      }
    />
  );
}
