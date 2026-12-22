import { QueueGroup, WorkRow } from "../../../blocks/ui-queue/queue.tsx";

export const width = 640;

export default function Preview() {
  return (
    <QueueGroup
      label="Not contacted"
      count={2}
      rows={
        <>
          <WorkRow
            className="self-stretch"
            divider={false}
            title="Hot water system leaking at the base"
            hasLine
            line="12 Example Road, Sampletown"
            hasFact1
            fact1="Order received 8:12 am"
          />
          <WorkRow
            className="self-stretch"
            title="Toilet cistern runs constantly"
            hasLine
            line="3 Sample Street, Sampletown"
            hasFact1
            fact1="Order received 7:48 am"
          />
        </>
      }
    />
  );
}
