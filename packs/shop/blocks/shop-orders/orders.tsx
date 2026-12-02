// Orders to send, for staff (stage 86 step 2; the queue pattern, U35): the paid orders left to
// pack, post or hand over, oldest first. Over them, how many wait and how long the oldest has.
// Each order is one row: its goods' picture, the buyer, what to pack, how it gets there and how
// long it has waited, with the next thing to do as a button on the row (U30): "Mark packed"
// (taken back by Undo), then "Mark sent" or "Ready to collect", then "Collected", each of those
// held five seconds with Undo because nothing leads back from it (U20). "Mark sent" also opens a
// sheet for the courier and tracking number; pressing a row opens the same sheet on the whole
// order. A day's-work screen (docs/screen-standards.md, D1 to D5).
//
// It holds no rule. Which orders wait, what is in them, which moves a shipment may make and who
// made one first when two people press at once are the host's: a move it did not make is said on
// the row, in the pack's words. Every word is the pack's message file's (U32).
import { formatDay, type Glossary, type Translate, translator } from "@composable-os/client";
import {
  daysWaiting,
  mediaPath,
  messages,
  nextStep,
  type OrderMoved,
  type OrderStep,
  type OrderToSend,
  oldestWait,
  type ShopHooks,
} from "@composable-os/pack-shop/client";
import { useMemo, useState } from "react";
import overrides from "../../messages/shop.ts";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { Queue, QueueRow, QueueRows } from "../ui-queue/queue.tsx";
import { act, RowAction, useHeldAction } from "../ui-row-action/row-action.tsx";
import { Skeleton } from "../ui-skeleton/skeleton.tsx";
import { Thumbs } from "../ui-thumbs/thumbs.tsx";

type Hooks = Pick<
  ShopHooks,
  | "useOrdersToSend"
  | "useMarkPacked"
  | "useUndoPacked"
  | "useMarkSent"
  | "useMarkReady"
  | "useMarkCollected"
>;

type Words = Translate<typeof messages>;

/** A move the host did not make: someone else moved the order first. */
class NotMoved extends Error {
  constructor(readonly state: string | null) {
    super("not moved");
  }
}

/** The host's answer to a move, or the refusal the row shows. */
function made(answer: OrderMoved): void {
  if (!answer.moved) throw new NotMoved(answer.shipment.state);
}

/** The groups, in the order the work is done. */
const GROUPS = [
  { state: "to_pack", title: "orders.group.pack" },
  { state: "packed", title: "orders.group.packed" },
  { state: "ready", title: "orders.group.ready" },
] as const;

const STEP_LABEL = {
  pack: "orders.act.pack",
  send: "orders.act.send",
  ready: "orders.act.ready",
  collected: "orders.act.collected",
} as const satisfies Record<OrderStep, keyof typeof messages>;

const STEP_DONE = {
  pack: "orders.done.pack",
  send: "orders.done.send",
  ready: "orders.done.ready",
  collected: "orders.done.collected",
} as const satisfies Record<OrderStep, keyof typeof messages>;

/** The words on a held row. Packing is never held (it is undone by its reverse). */
const STEP_PENDING = {
  pack: "orders.pending.send",
  send: "orders.pending.send",
  ready: "orders.pending.ready",
  collected: "orders.pending.collected",
} as const satisfies Record<OrderStep, keyof typeof messages>;

function buyerOf(t: Words, order: OrderToSend): string {
  return order.buyer ?? t("orders.guest");
}

/** "2 × Club tee (M), Shaker". */
function goodsWords(t: Words, order: OrderToSend): string {
  if (!order.lines.length) return t("orders.noLines");
  return order.lines
    .map((line) => t("orders.line", { quantity: line.quantity, name: line.name }))
    .join(", ");
}

/** "Post", "Collect at The front desk". */
function deliveryWords(t: Words, order: OrderToSend): string {
  if (order.kind !== "collect") return t("orders.kind.post");
  return order.collectAt
    ? t("orders.kind.collectAt", { place: order.collectAt })
    : t("orders.kind.collect");
}

function Pictures({ order, max }: { order: OrderToSend; max: number }) {
  return (
    <Thumbs
      max={max}
      images={order.lines.map((line, index) => ({
        key: `${index}`,
        src: line.picture ? mediaPath(line.picture.media, 96) : null,
      }))}
      fallback={
        <span className="text-sm font-medium uppercase">
          {(order.lines[0]?.name ?? order.buyer ?? "–").slice(0, 1)}
        </span>
      }
    />
  );
}

/** What a row's and a sheet's buttons do, from the pack's hooks. */
function useMoves(shop: Hooks, refresh: () => void) {
  const packed = shop.useMarkPacked();
  const unpacked = shop.useUndoPacked();
  const sent = shop.useMarkSent();
  const ready = shop.useMarkReady();
  const collected = shop.useMarkCollected();
  const then = async (move: Promise<OrderMoved>) => {
    try {
      made(await move);
    } finally {
      refresh();
    }
  };
  return {
    pack: (id: string) => then(packed.mutateAsync({ shipmentId: id })),
    unpack: (id: string) => then(unpacked.mutateAsync({ shipmentId: id })),
    send: (id: string, with_?: { courier?: string; tracking?: string }) =>
      then(sent.mutateAsync({ shipmentId: id, ...with_ })),
    ready: (id: string) => then(ready.mutateAsync({ shipmentId: id })),
    collected: (id: string) => then(collected.mutateAsync({ shipmentId: id })),
  };
}

type Moves = ReturnType<typeof useMoves>;

/** A refusal in the pack's words: who moved it first is the host's answer. */
function refusalWords(t: Words, error: unknown): string {
  if (error instanceof NotMoved) return t("orders.refused.changed", { state: error.state ?? "" });
  return t("orders.refused.failed");
}

/** The next thing to do with an order, as the shared row action. */
function StepAction({
  t,
  order,
  moves,
  onSheet,
}: {
  t: Words;
  order: OrderToSend;
  moves: Moves;
  /** Opens the sheet for the courier and tracking number. */
  onSheet?: () => void;
}) {
  const step = nextStep(order);
  if (!step) return null;
  const buyer = buyerOf(t, order);
  return (
    <RowAction
      id={order.id}
      label={t(STEP_LABEL[step])}
      onAct={() => moves[step](order.id)}
      undo={
        step === "pack"
          ? { kind: "reverse", run: () => moves.unpack(order.id) }
          : // Nothing leads back from sent, ready or collected: held, then made.
            { kind: "hold" }
      }
      done={t(STEP_DONE[step], { buyer })}
      undone={t("orders.undone", { buyer })}
      undoLabel={t("orders.undo")}
      pending={(seconds) => t(STEP_PENDING[step], { seconds })}
      refusal={(error) => refusalWords(t, error)}
      {...(step === "send" && onSheet
        ? {
            more: [{ label: t("orders.act.sendWith"), onSelect: onSheet }],
            moreLabel: t("orders.act.moreSend"),
          }
        : {})}
    />
  );
}

function OrderRow({
  t,
  order,
  moves,
  onOpen,
}: {
  t: Words;
  order: OrderToSend;
  moves: Moves;
  onOpen: (expanded: boolean) => void;
}) {
  const held = useHeldAction(order.id);
  const days = daysWaiting(order.waitingSince);
  const detail = [
    goodsWords(t, order),
    deliveryWords(t, order),
    days === null ? null : t("orders.waited", { days }),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <QueueRow
      data-order={order.id}
      media={<Pictures order={order} max={1} />}
      title={buyerOf(t, order)}
      detail={detail}
      held={held?.state === "held" || held?.state === "sending"}
      onOpen={() => onOpen(true)}
      action={<StepAction t={t} order={order} moves={moves} onSheet={() => onOpen(false)} />}
    />
  );
}

/** The whole order, as the expanded sheet shows it: what to pack, who for and how it goes. */
function OrderDetails({ t, order }: { t: Words; order: OrderToSend }) {
  return (
    <div className="grid gap-4">
      <section className="grid gap-2" aria-label={t("orders.sheet.items")}>
        <h3 className="text-sm font-medium">{t("orders.sheet.items")}</h3>
        {order.lines.length ? (
          <ul className="divide-y rounded-lg border">
            {order.lines.map((line, index) => (
              // An order's lines have no id here and never reorder while the sheet is open.
              // biome-ignore lint/suspicious/noArrayIndexKey: see above
              <li key={index} className="flex items-center gap-3 p-2">
                <Thumbs
                  images={[{ src: line.picture ? mediaPath(line.picture.media, 96) : null }]}
                  fallback={
                    <span className="text-sm font-medium uppercase">{line.name.slice(0, 1)}</span>
                  }
                />
                <span className="min-w-0 flex-1 text-sm break-words">{line.name}</span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {t("orders.sheet.quantity", { quantity: line.quantity })}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t("orders.noLines")}</p>
        )}
      </section>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div className="grid gap-0.5">
          <dt className="text-muted-foreground">{t("orders.sheet.buyer")}</dt>
          <dd>{buyerOf(t, order)}</dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="text-muted-foreground">{t("orders.sheet.delivery")}</dt>
          <dd>{deliveryWords(t, order)}</dd>
        </div>
        {order.waitingSince ? (
          <div className="grid gap-0.5">
            <dt className="text-muted-foreground">{t("orders.sheet.paid")}</dt>
            <dd>{formatDay(order.waitingSince, { weekday: "short" })}</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

/**
 * An order's sheet: for a packed order to post, the courier and tracking number and "Mark sent",
 * nothing more; expanded, the whole order with its next step at the foot.
 */
function OrderSheet({
  t,
  order,
  moves,
  expanded,
  onExpandedChange,
  onClose,
}: {
  t: Words;
  order: OrderToSend;
  moves: Moves;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onClose: () => void;
}) {
  const [courier, setCourier] = useState(order.courier ?? "");
  const [tracking, setTracking] = useState(order.tracking ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const step = nextStep(order);
  const sends = step === "send";
  const buyer = buyerOf(t, order);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const with_ = {
        ...(courier.trim() ? { courier: courier.trim() } : {}),
        ...(tracking.trim() ? { tracking: tracking.trim() } : {}),
      };
      await act({
        id: order.id,
        onAct: () => moves.send(order.id, with_),
        undo: { kind: "hold" },
        done: t("orders.done.send", { buyer }),
        undone: t("orders.undone", { buyer }),
        undoLabel: t("orders.undo"),
      });
      onClose();
    } catch (caught) {
      setError(refusalWords(t, caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ItemSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={buyer}
      description={[goodsWords(t, order), deliveryWords(t, order)].join(" · ")}
      closeLabel={t("orders.sheet.close")}
      // An order with nothing to ask opens on the whole order, and has nothing to collapse to.
      expanded={expanded || !sends}
      {...(sends ? { onExpandedChange } : {})}
      expandLabel={t("orders.sheet.expand")}
      collapseLabel={t("orders.sheet.collapse")}
      sections={[
        {
          key: "order",
          label: t("orders.sheet.section"),
          content: <OrderDetails t={t} order={order} />,
        },
      ]}
      {...(sends ? { actionTitle: t("orders.act.send") } : {})}
      footer={
        sends ? (
          <div className="grid gap-2">
            <Button className="w-full max-sm:h-11" disabled={busy} onClick={() => void send()}>
              {t("orders.act.send")}
            </Button>
            {error ? <FieldError>{error}</FieldError> : null}
          </div>
        ) : (
          <StepAction t={t} order={order} moves={moves} />
        )
      }
    >
      {sends ? (
        <div className="grid gap-4">
          <Field>
            <FieldLabel htmlFor="order-courier">{t("orders.sheet.courier")}</FieldLabel>
            <Input
              id="order-courier"
              value={courier}
              maxLength={80}
              autoComplete="off"
              onChange={(event) => setCourier(event.target.value)}
            />
            <FieldDescription>{t("orders.sheet.courierHelp")}</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="order-tracking">{t("orders.sheet.tracking")}</FieldLabel>
            <Input
              id="order-tracking"
              value={tracking}
              maxLength={200}
              autoComplete="off"
              onChange={(event) => setTracking(event.target.value)}
            />
          </Field>
        </div>
      ) : null}
    </ItemSheet>
  );
}

/** The orders to send, as the product's admin shows them: it is given the pack's hooks. */
export function OrdersToSend({ shop, glossary }: { shop: Hooks; glossary?: Glossary }) {
  const t = useMemo(
    () => translator(messages, { overrides, ...(glossary ? { glossary } : {}) }),
    [glossary],
  );
  const list = shop.useOrdersToSend();
  const moves = useMoves(shop, () => void list.refetch?.());
  const [opened, setOpened] = useState<{ id: string; expanded: boolean } | null>(null);

  if (list.isPending) {
    return (
      <div className="grid gap-2" role="status" aria-busy="true" aria-label={t("orders.loading")}>
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    );
  }
  if (list.error || !list.data) {
    return (
      <div className="grid justify-items-start gap-2">
        <FieldError>{t("orders.error")}</FieldError>
        <Button variant="outline" className="max-sm:h-11" onClick={() => void list.refetch?.()}>
          {t("orders.retry")}
        </Button>
      </div>
    );
  }
  const orders = list.data.shipments;
  if (!orders.length) {
    return <EmptyState title={t("orders.empty.title")} description={t("orders.empty.help")} />;
  }
  const oldest = oldestWait(orders);
  const open = opened ? orders.find((order) => order.id === opened.id) : undefined;
  return (
    <section className="grid gap-3" aria-label={t("orders.title")} data-testid="shop-orders">
      {/* How many wait and how long the oldest has, then a queue for each state, in work order. */}
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h2 className="text-lg font-semibold tracking-tight">
          {t("orders.count", { count: orders.length })}
        </h2>
        {oldest === null ? null : (
          <span className="text-sm text-muted-foreground">
            {t("orders.oldest", { days: oldest })}
          </span>
        )}
      </div>
      {GROUPS.map((group) => {
        const rows = orders.filter((order) => order.state === group.state);
        if (!rows.length) return null;
        return (
          <Queue
            key={group.state}
            title={t("orders.group.count", { group: t(group.title), count: rows.length })}
          >
            <QueueRows>
              {rows.map((order) => (
                <OrderRow
                  key={order.id}
                  t={t}
                  order={order}
                  moves={moves}
                  onOpen={(expanded) => setOpened({ id: order.id, expanded })}
                />
              ))}
            </QueueRows>
          </Queue>
        );
      })}
      {open && opened ? (
        <OrderSheet
          // A new order opened, or the same one after it moved on: its fields start again.
          key={`${open.id}/${open.state}`}
          t={t}
          order={open}
          moves={moves}
          expanded={opened.expanded}
          onExpandedChange={(expanded) => setOpened({ id: open.id, expanded })}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </section>
  );
}
