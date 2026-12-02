import { useState } from "react";
import { EmptyState } from "../../../blocks/ui-empty-state/empty-state.tsx";
import {
  Queue,
  QueueMore,
  QueueRow,
  QueueRows,
  type QueueShown,
  QueueSwitch,
} from "../../../blocks/ui-queue/queue.tsx";
import { RowAction, useHeldAction } from "../../../blocks/ui-row-action/row-action.tsx";
import { Toaster } from "../../../blocks/ui-sonner/sonner.tsx";

export const width = 760;
// A final move held: the first packed order marked sent, its row struck through.
export const click = { role: "button", name: "Mark sent" };

interface Order {
  id: string;
  title: string;
  detail: string;
  state: "to_pack" | "packed";
  post?: boolean;
}

const ORDERS: Order[] = [
  {
    id: "ord_1041",
    title: "#1041 · Sam Ruiz · Chalk bag",
    detail: "Collect · 1 day",
    state: "to_pack",
  },
  {
    id: "ord_1044",
    title: "#1044 · Priya Nair · Club hoodie (L)",
    detail: "Post · today",
    state: "to_pack",
    post: true,
  },
  {
    id: "ord_1039",
    title: "#1039 · Lee Park · Gym bag",
    detail: "Post · 3 days",
    state: "packed",
    post: true,
  },
  {
    id: "ord_1040",
    title: "#1040 · Mia Wong · Club tee (S), Shaker",
    detail: "Post · 3 days",
    state: "packed",
    post: true,
  },
  {
    id: "ord_1043",
    title: "#1043 · Tom Hill · Lifting straps",
    detail: "Collect · today",
    state: "packed",
  },
];

const DONE = [
  { id: "ord_1038", title: "#1038 · Ana Costa · Club tee (M)", detail: "Sent yesterday" },
  { id: "ord_1037", title: "#1037 · Ben Shaw · Wrist wraps", detail: "Collected on Monday" },
];

const ok = async () => {};

function Row({ order }: { order: Order }) {
  const held = useHeldAction(order.id);
  const pending = held?.state === "held" || held?.state === "sending";
  const number = order.title.split(" · ")[0];
  return (
    <QueueRow
      title={order.title}
      detail={order.detail}
      held={pending}
      onOpen={() => {}}
      action={
        order.state === "to_pack" ? (
          <RowAction
            id={order.id}
            label="Mark packed"
            onAct={ok}
            undo={{ kind: "reverse", run: ok }}
            done={`Order ${number} packed`}
            undoLabel="Undo"
            pending={(s) => `Sending in ${s}s`}
            refusal={() => "This order could not be changed. Try again."}
          />
        ) : order.post ? (
          <RowAction
            id={order.id}
            label="Mark sent"
            onAct={ok}
            undo={{ kind: "hold" }}
            done={`Order ${number} marked sent`}
            undoLabel="Undo"
            undone="Not sent"
            pending={(s) => `Sending in ${s}s`}
            refusal={() => "This order could not be marked sent. Try again."}
            more={[{ label: "With tracking…", onSelect: () => {} }]}
            moreLabel="More ways to mark it sent"
          />
        ) : (
          <RowAction
            id={order.id}
            label="Mark collected"
            onAct={ok}
            undo={{ kind: "hold" }}
            done={`Order ${number} collected`}
            undoLabel="Undo"
            undone="Not collected"
            pending={(s) => `Sending in ${s}s`}
            refusal={() => "This order could not be changed. Try again."}
          />
        )
      }
    />
  );
}

export default function Preview() {
  const [shown, setShown] = useState<QueueShown>("waiting");
  const toPack = ORDERS.filter((o) => o.state === "to_pack");
  const packed = ORDERS.filter((o) => o.state === "packed");
  return (
    <div className="grid gap-6">
      {/* A whole queue: its count and order, the switch to what is done, a group for each state. */}
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-muted-foreground">
            {shown === "waiting" ? "5 orders waiting · Oldest first" : "2 orders done"}
          </p>
          <QueueSwitch
            className="ml-auto"
            value={shown}
            onValueChange={setShown}
            label="Show"
            waitingLabel="Waiting"
            doneLabel="Done"
          />
        </div>
        {shown === "waiting" ? (
          <>
            <Queue title="To pack · 2">
              <QueueRows>
                {toPack.map((order) => (
                  <Row key={order.id} order={order} />
                ))}
              </QueueRows>
            </Queue>
            <Queue title="Packed · 3">
              <QueueRows>
                {packed.map((order) => (
                  <Row key={order.id} order={order} />
                ))}
              </QueueRows>
            </Queue>
          </>
        ) : (
          <Queue>
            <QueueRows>
              {DONE.map((order) => (
                <QueueRow
                  key={order.id}
                  title={order.title}
                  detail={order.detail}
                  onOpen={() => {}}
                />
              ))}
            </QueueRows>
          </Queue>
        )}
      </div>

      {/* A queue cut short on a home: the first rows, then how many more. */}
      <Queue size="lg" title="5 orders to send" note="Oldest first">
        <QueueRows>
          <QueueRow
            title="#1039 · Lee Park · Gym bag"
            detail="Post · packed · 3 days"
            onOpen={() => {}}
          />
          <QueueRow
            title="#1040 · Mia Wong · Club tee (S), Shaker"
            detail="Post · packed · 3 days"
            onOpen={() => {}}
          />
        </QueueRows>
        <QueueMore>3 more</QueueMore>
      </Queue>

      {/* Nothing waits. */}
      <Queue
        size="lg"
        title="Faults to fix"
        empty={
          <EmptyState
            className="border-0"
            title="Nothing is waiting"
            description="A fault reported on a check shows here until it is fixed."
          />
        }
      />
      <Toaster position="bottom-left" />
    </div>
  );
}
