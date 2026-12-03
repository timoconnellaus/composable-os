import { Button } from "@composable-os/ui/components/button";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import {
  Queue,
  QueueMore,
  QueueRow,
  QueueRows,
  type QueueShown,
  QueueSwitch,
} from "@composable-os/ui/components/queue";
import { createHeldQueue, RowAction } from "@composable-os/ui/components/row-action";
import { InboxIcon } from "lucide-react";
import { useState } from "react";
import { definePart } from "../../src/define.ts";
import { Toasts } from "../../src/fake/act.tsx";

// QueueRow and stage 86's WorkRow (ui/work-row) draw much the same row: they may become one part.
const open = () => {};
const words = {
  done: "Order marked sent",
  undoLabel: "Undo",
  undone: "Order not sent",
  pending: (seconds: number) => `Sending in ${seconds}s`,
  refusal: () => "This order was already sent by someone else. Refresh to see it.",
};

/** A queue of its own per drawing, held for an hour so a held row stays held while it is looked at. */
function heldQueue(ids: string[]) {
  const queue = createHeldQueue({ page: { onHide: () => () => {} } });
  for (const id of ids) queue.hold(id, 3600, async () => {});
  return queue;
}

const ORDERS = [
  { id: "1039", title: "#1039 · Jess Tan · Club tee (M)", detail: "Post · 3 days" },
  { id: "1040", title: "#1040 · Sam Okafor · Shaker", detail: "Collect at the desk · 2 days" },
  { id: "1041", title: "#1041 · Priya Raman · Resistance band, Chalk bag", detail: "Post · 1 day" },
];

function Orders({ held = [], refuse = false }: { held?: string[]; refuse?: boolean }) {
  const [queue] = useState(() => heldQueue(held));
  const [shown, setShown] = useState<QueueShown>("waiting");
  return (
    <>
      <Queue
        title="3 orders waiting"
        note="Oldest first"
        action={
          <QueueSwitch
            value={shown}
            onValueChange={setShown}
            label="Show"
            waitingLabel="Waiting"
            doneLabel="Done"
          />
        }
      >
        <QueueRows>
          {ORDERS.map((order) => (
            <QueueRow
              key={order.id}
              title={order.title}
              detail={order.detail}
              held={held.includes(order.id)}
              onOpen={open}
              action={
                <RowAction
                  id={order.id}
                  label="Mark sent"
                  queue={queue}
                  undo={{ kind: "hold" }}
                  onAct={async () => {
                    if (refuse) throw new Error("conflict");
                  }}
                  {...words}
                />
              }
            />
          ))}
        </QueueRows>
        <QueueMore>
          <Button variant="link" size="inline">
            3 more
          </Button>
        </QueueMore>
      </Queue>
      <Toasts />
    </>
  );
}

export default definePart({
  name: "Queue",
  source: "packages/ui/src/components/queue.tsx",
  category: "Day's work",
  scenarios: {
    "Orders waiting": () => <Orders />,
    "One held, to undo": {
      render: () => <Orders held={["1040"]} />,
      note: "The held row is struck through and its action counts down.",
    },
    "Refused when pressed": {
      render: () => <Orders refuse />,
      note: "Press Mark sent: the refusal shows under the button.",
    },
    "A slice's home queue": () => (
      <Queue title="6 memberships in trouble" size="lg" note="Past due first">
        <QueueRows>
          <QueueRow title="Jess Tan" detail="Unlimited · past due" onOpen={open} />
          <QueueRow title="Sam Okafor" detail="10-class pack · unpaid" onOpen={open} />
        </QueueRows>
      </Queue>
    ),
    "Long words": () => (
      <Queue title="1 order waiting" note="Oldest first">
        <QueueRows>
          <QueueRow
            title="#1042 · Bartholomew Alexander-Fitzgerald Montgomery-Smythe · Club tee (XXL), Lifting straps, Resistance band set"
            detail="Post to the gym's second address, care of the front desk · 12 days"
            onOpen={open}
            action={<Button size="sm">Mark sent</Button>}
          />
        </QueueRows>
      </Queue>
    ),
    "Read, not pressed": () => (
      <Queue title="2 waiting">
        <QueueRows>
          <QueueRow title="Jess Tan" detail="Waiver to sign" />
          <QueueRow title="Sam Okafor" />
        </QueueRows>
      </Queue>
    ),
    "Nothing waiting": () => (
      <Queue
        title="Orders to send"
        empty={
          <EmptyState
            icon={InboxIcon}
            title="Nothing to send."
            description="New orders show here as they come in."
          />
        }
      />
    ),
  },
});
