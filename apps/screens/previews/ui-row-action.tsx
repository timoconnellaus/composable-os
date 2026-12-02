import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "../../../blocks/ui-item/item.tsx";
import { RowAction, useHeldAction } from "../../../blocks/ui-row-action/row-action.tsx";
import { Toaster } from "../../../blocks/ui-sonner/sonner.tsx";

export const width = 760;
// A final move held: the first order marked sent, its row pending and "Undo" in the toast.
export const click = { role: "button", name: "Mark sent" };

const ORDERS = [
  {
    id: "ord_1039",
    title: "#1039 · Lee Park · Gym bag",
    sub: "Post · packed · 3 days",
    post: true,
  },
  {
    id: "ord_1040",
    title: "#1040 · Mia Wong · Club tee (S), Shaker",
    sub: "Post · packed · 3 days",
    post: true,
  },
  {
    id: "ord_1041",
    title: "#1041 · Sam Ruiz · Chalk bag",
    sub: "Collect · to pack · 1 day",
    pack: true,
  },
  {
    id: "ord_1042",
    title: "#1042 · Jess Tan · Club tee (M)",
    sub: "Post · packed · 2 days",
    post: true,
  },
  { id: "ord_1043", title: "#1043 · Tom Hill · Lifting straps", sub: "Collect · packed · today" },
];

function Row({ order }: { order: (typeof ORDERS)[number] }) {
  const held = useHeldAction(order.id);
  const pending = held?.state === "held" || held?.state === "sending";
  const ok = async () => {};
  return (
    <Item size="sm" className="rounded-none border-b last:border-b-0">
      <ItemContent className={pending ? "text-muted-foreground line-through" : undefined}>
        <ItemTitle>{order.title}</ItemTitle>
        <ItemDescription>{pending ? "Marked sent" : order.sub}</ItemDescription>
      </ItemContent>
      <ItemActions>
        {order.post ? (
          <RowAction
            id={order.id}
            label="Mark sent"
            onAct={ok}
            undo={{ kind: "hold" }}
            done={`Order ${order.title.split(" · ")[0]} marked sent`}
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
            label={order.pack ? "Mark packed" : "Ready to collect"}
            onAct={ok}
            undo={{ kind: "reverse", run: ok }}
            done="Marked packed"
            undoLabel="Undo"
            pending={(s) => `Sending in ${s}s`}
            refusal={() => "This order could not be changed. Try again."}
          />
        )}
      </ItemActions>
    </Item>
  );
}

export default function Preview() {
  return (
    <div className="h-[620px]">
      <ItemGroup className="rounded-xl border">
        {ORDERS.map((order) => (
          <Row key={order.id} order={order} />
        ))}
      </ItemGroup>
      <Toaster position="bottom-left" offset={{ bottom: 340, left: 230 }} />
    </div>
  );
}
