// A buyer without an account reaches the host through the HTTP surface (stage 23,
// `/api/v1/op/<name>`), as the public: no session, no server function. The operations decide
// what a guest may see and do (stage 25): the order's token opens one order, the host prices it,
// and only the payment provider's confirmation marks anything paid.
import type { CoreInput, CoreOutput, OperationErrorCode } from "@composable-os/core";

/** What a guest call answers: never a thrown error. */
export type GuestResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: OperationErrorCode; message: string } };

async function op<T>(name: string, input: unknown): Promise<GuestResult<T>> {
  const response = await fetch(`/api/v1/op/${name}`, {
    method: "POST",
    credentials: "omit",
    headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
    body: JSON.stringify(input),
  });
  const body = (await response.json().catch(() => ({}))) as {
    data?: T;
    error?: { code?: OperationErrorCode; message?: string };
  };
  if (response.ok && "data" in body) return { ok: true, data: body.data as T };
  return {
    ok: false,
    error: {
      code: body.error?.code ?? "internal",
      message: body.error?.message ?? "Something went wrong. Try again in a moment.",
    },
  };
}

/** The guest's order, opened with its token (order.view). */
export function guestOrder({ data }: { data: { id: string; token: string } }) {
  return op<CoreOutput<"order.view">>("order.view", data);
}

/** Opens the payment provider's page for the guest's order; the buyer comes back here. */
export async function guestPay({
  data,
}: {
  data: { id: string; token: string; amount?: number };
}): Promise<GuestResult<{ url: string; amount: number }>> {
  const back = new URL(`/order/${encodeURIComponent(data.id)}`, window.location.origin);
  back.searchParams.set("token", data.token);
  const result = await op<CoreOutput<"order.checkout">>("order.checkout", {
    ...data,
    returnUrl: back.toString(),
  });
  return result.ok
    ? { ok: true, data: { url: result.data.url, amount: result.data.amount } }
    : result;
}

/** What is left to pay on the guest's order, with any gift card on it taken off (order.toPay). */
export function guestToPay({ data }: { data: { id: string; token: string } }) {
  return op<CoreOutput<"order.toPay">>("order.toPay", data);
}

/** Uses a gift card's code on the guest's order (order.applyGiftCard). */
export function guestUseGiftCard({ data }: { data: { id: string; token: string; code: string } }) {
  return op<CoreOutput<"order.applyGiftCard">>("order.applyGiftCard", data);
}

/** Takes the gift cards off the guest's order again (order.removeGiftCard). */
export function guestRemoveGiftCard({ data }: { data: { id: string; token: string } }) {
  return op<CoreOutput<"order.removeGiftCard">>("order.removeGiftCard", data);
}

/** Starts an order for one record as a guest, and answers its id and token. */
export async function guestStart({
  data,
}: {
  data: {
    object: string;
    recordId: string;
    quantity: number;
    email: string;
    pay: "full" | "deposit";
  };
}): Promise<GuestResult<{ id: string; token: string }>> {
  const result = await op<CoreOutput<"order.start">>("order.start", {
    lines: [{ object: data.object, id: data.recordId, quantity: data.quantity }],
    pay: data.pay,
    email: data.email,
  });
  if (!result.ok) return result;
  if (!result.data.token) {
    return { ok: false, error: { code: "internal", message: "The order has no link" } };
  }
  return { ok: true, data: { id: result.data.id, token: result.data.token } };
}

// --- A quote or an invoice, by its emailed link (stage 35 step 8, ADR 1640) -----------------------

export type GuestQuote = CoreOutput<"quote.view">;
export type GuestInvoice = CoreOutput<"invoice.view">;

/** The quote its link's token opens (quote.view). */
export function guestQuote({ data }: { data: { quoteId: string; token: string } }) {
  return op<GuestQuote>("quote.view", data);
}

/** Accepts the quote as its customer, with the terms agreed to (quote.accept). */
export function guestAcceptQuote({
  data,
}: {
  data: {
    quoteId: string;
    token: string;
    versionId: string;
    typedName: string;
    signature?: unknown;
  };
}) {
  return op<CoreOutput<"quote.accept">>("quote.accept", data);
}

/** Declines the quote as its customer, with a reason when one is given (quote.decline). */
export function guestDeclineQuote({
  data,
}: {
  data: { quoteId: string; token: string; reason?: string };
}) {
  return op<CoreOutput<"quote.decline">>("quote.decline", data);
}

/**
 * The invoice a link opens (invoice.view): by its own link's token, or with `quoteId` by the
 * token of the quote whose acceptance issued it as its deposit invoice.
 */
export function guestInvoice({ data }: { data: { id: string; token: string; quoteId?: string } }) {
  return op<GuestInvoice>("invoice.view", data);
}

/**
 * Opens the payment provider's page for what the invoice owes; the customer comes back to the
 * page they left (the invoice's, or the quote's for its deposit invoice).
 */
export async function guestPayInvoice({
  data,
}: {
  data: { id: string; token: string; quoteId?: string };
}): Promise<GuestResult<{ url: string }>> {
  const path = data.quoteId
    ? `/quote/${encodeURIComponent(data.quoteId)}`
    : `/invoice/${encodeURIComponent(data.id)}`;
  const back = new URL(path, window.location.origin);
  back.searchParams.set("token", data.token);
  const result = await op<CoreOutput<"invoice.checkout">>("invoice.checkout", {
    ...data,
    returnUrl: back.toString(),
  });
  return result.ok ? { ok: true, data: { url: result.data.url } } : result;
}

// --- Signing for a child, by the link in the email (stage 163, ADR 2232) --------------------------

export type GuestSigning = CoreOutput<"signing.view">;

/** What the link asks a parent or guardian to sign (signing.view). */
export function guestSigning({ data }: { data: { id: string; token: string } }) {
  return op<GuestSigning>("signing.view", data);
}

/** Signs for the child, with what was agreed to of each document shown (signing.sign). */
export function guestSign({
  data,
}: {
  data: {
    id: string;
    token: string;
    typedName: string;
    relationship: string;
    agreements: {
      versionId: string;
      typedName?: string;
      signature?: unknown;
      answers?: unknown;
    }[];
  };
}) {
  return op<CoreOutput<"signing.sign">>("signing.sign", data);
}

// --- A guest's own link: staff's (stage 178, ADR 2381), or their place's (stage 183, ADR 2433) -----

/** What somebody reads and signs from the link emailed to them (agreement.link.view). */
export function guestWaiver({ data }: { data: { id: string; token: string } }) {
  return op<CoreOutput<"agreement.link.view">>("agreement.link.view", data);
}
export type GuestWaiver = CoreOutput<"agreement.link.view">;

/** Signs everything on it, once (agreement.link.sign). */
export function guestSignWaiver({ data }: { data: CoreInput<"agreement.link.sign"> }) {
  return op<CoreOutput<"agreement.link.sign">>("agreement.link.sign", data);
}

export type GuestPlace = CoreOutput<"guest.view">;

/** What the place is, who booked it and what is still to sign (guest.view). */
export function guestPlace({ data }: { data: { id: string; token: string } }) {
  return op<GuestPlace>("guest.view", data);
}

/** Signs for themselves, having said they are 18 or over (guest.sign). */
export function guestSignPlace({ data }: { data: CoreInput<"guest.sign"> }) {
  return op<CoreOutput<"guest.sign">>("guest.sign", data);
}

// --- A guest somebody brings, by the link of that one visit (stage 181, ADR 2412) ------------------

export type GuestVisit = CoreOutput<"guest.visit">;

/** Who brings them, to what, when and where, and what is still asked of them (guest.visit). */
export function guestVisit({ data }: { data: { id: string; token: string } }) {
  return op<GuestVisit>("guest.visit", data);
}

/** "I'm coming", with who they are and what they signed (guest.visit.confirm). */
export function guestComing({ data }: { data: CoreInput<"guest.visit.confirm"> }) {
  return op<CoreOutput<"guest.visit.confirm">>("guest.visit.confirm", data);
}

/** The door's code, while they may come in, or why not (guest.visit.code). */
export function guestDoorCode({ data }: { data: { id: string; token: string } }) {
  return op<CoreOutput<"guest.visit.code">>("guest.visit.code", data);
}

// --- A friend of a member, from the member's link (stage 189, ADRs 2490 and 2492) -------------------

export type FriendPage = CoreOutput<"friend.page">;

/** Who sent the link, and what it gives: for joining, or a free visit (friend.page). */
export function friendPage({ data }: { data: { code: string } }) {
  return op<FriendPage>("friend.page", data);
}

/** Leaves who they are, so that joining later counts for both (friend.join). */
export function friendJoin({ data }: { data: CoreInput<"friend.join"> }) {
  return op<CoreOutput<"friend.join">>("friend.join", data);
}

/** Takes the free visit the link gives (friend.visit). */
export function friendVisit({ data }: { data: CoreInput<"friend.visit"> }) {
  return op<CoreOutput<"friend.visit">>("friend.visit", data);
}
