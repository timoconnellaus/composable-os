// The gift cards people have bought (stage 155; giftCard.list), on the credit page and on the order
// that bought one: who each is for, whether it was sent, what is left, and Send again, which makes
// a new code and stops the old one (giftCard.resend). The code itself is never shown.
import { formatDay } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@composable-os/ui/components/table";
import { Link } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { formatDate } from "#/lib/format";
import { formatMoney } from "#/lib/money";
import { OperationCallError } from "#/lib/operations";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { useCreditAccess } from "./access.ts";

export type GiftCard = CoreOutput<"giftCard.list">["items"][number];

/** Where a gift card is up to, in words. */
export function giftCardStatus(card: GiftCard): string {
  if (card.state === "unpaid") return `Not paid for. Sends on ${formatDay(card.sendOn)} once it is`;
  if (card.state === "void") return "Refunded";
  if (card.mail === "failed") return "The email did not go. Send it again";
  if (card.mail === "cancelled") return "Not sent: the address was erased";
  if (card.mail === "sent") return card.sentAt ? `Sent ${formatDate(card.sentAt)}` : "Sent";
  if (card.mail === "sending") return "Being sent";
  return `Sends on ${formatDay(card.sendOn)}`;
}

export function GiftCardsTable({ cards, withOrder }: { cards: GiftCard[]; withOrder: boolean }) {
  const { gives } = useCreditAccess();
  const [sending, setSending] = useState<GiftCard | null>(null);
  return (
    <>
      <Table aria-label="Gift cards">
        <TableHeader>
          <TableRow>
            <TableHead>For</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead className="text-right">Left</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Use by</TableHead>
            {withOrder && <TableHead>Order</TableHead>}
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {cards.map((card) => (
            <TableRow key={card.id} data-cos="row:giftCard">
              <TableCell className="max-w-64">
                <span className="block truncate font-medium">{card.toName ?? "Erased"}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[card.toEmail, card.fromName ? `from ${card.fromName}` : null]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatMoney(card.amount, card.currency)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {card.state === "unpaid" ? "" : formatMoney(card.left, card.currency)}
              </TableCell>
              <TableCell>{giftCardStatus(card)}</TableCell>
              <TableCell>{card.useBy ? formatDay(card.useBy) : ""}</TableCell>
              {withOrder && (
                <TableCell>
                  <Link
                    to="/orders/$id"
                    params={{ id: card.orderId }}
                    className="font-medium hover:underline"
                  >
                    Open order
                  </Link>
                </TableCell>
              )}
              <TableCell>
                {gives && card.state === "live" && card.left > 0 && (
                  <div className="flex justify-end">
                    <Button size="sm" variant="outline" onClick={() => setSending(card)}>
                      {card.sentAt ? "Send again" : "Send now"}
                    </Button>
                  </div>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {sending && <ResendDialog card={sending} onClose={() => setSending(null)} />}
    </>
  );
}

function ResendDialog({ card, onClose }: { card: GiftCard; onClose: () => void }) {
  const resend = useOpMutation("giftCard.resend", { invalidates: ["giftCard.", "approval."] });
  const [waits, setWaits] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const toEmail = String(new FormData(event.currentTarget).get("toEmail") ?? "").trim();
    try {
      const sent = await resend.mutateAsync({ id: card.id, toEmail });
      toast.success(`On its way to ${sent.toEmail}`);
      onClose();
    } catch (err) {
      if (err instanceof OperationCallError && err.code === "pending_approval") setWaits(true);
      else setError(errorMessage(err));
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-cos="dialog:giftCard.resend">
        <DialogHeader>
          <DialogTitle>
            {waits ? "Waiting for an admin" : card.sentAt ? "Send it again" : "Send it now"}
          </DialogTitle>
          <DialogDescription>
            {waits
              ? `Nothing has been sent${card.sentAt ? ", and the old code still works" : ""}.`
              : `It goes within a minute${card.sentAt ? " with a new code. The old code stops working" : ""}.`}
          </DialogDescription>
        </DialogHeader>
        {waits ? (
          <div className="grid gap-4">
            <p className="text-sm" role="status">
              This sends the card to a different address, so an admin approves it first.{" "}
              <Link to="/approvals" className="font-medium underline underline-offset-4">
                Open Approvals
              </Link>
            </p>
            <DialogFooter>
              <Button onClick={onClose}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <Form onSubmit={onSubmit} className="grid gap-4">
            <Field need="required" missing="Add an email address" className="grid gap-2">
              <FieldLabel htmlFor="gift-card-email">Email</FieldLabel>
              <Input
                id="gift-card-email"
                name="toEmail"
                type="email"
                autoComplete="off"
                defaultValue={card.toEmail ?? ""}
              />
            </Field>
            {error && <FieldError>{error}</FieldError>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={resend.isPending}>
                {resend.isPending ? "Sending…" : "Send"}
              </Button>
            </DialogFooter>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The gift card an order bought, on the order's page; nothing for any other order. */
export function OrderGiftCards({ orderId }: { orderId: string }) {
  const cards = useOp("giftCard.list", { orderId });
  if (!cards.data?.items.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Gift card</CardTitle>
      </CardHeader>
      <CardContent>
        <GiftCardsTable cards={cards.data.items} withOrder={false} />
      </CardContent>
    </Card>
  );
}
