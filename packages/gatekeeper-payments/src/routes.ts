// The public routes, which the connections process answers at `/gatekeeper/payments/*` (stage 73
// step 4: web passes each request through unchanged, so a signature is checked where the secret
// is):
//
//   POST {base}/in/stripe       Stripe webhook
//   GET  {base}/back            where a payment made from a phone app ends (stage 171)
//   POST {base}/in/fake         fake provider webhook (fake only)
//   GET  {base}/fake/pay/:ref   the fake hosted page (fake only)
//   POST {base}/fake/pay/:ref   pay or cancel on the fake page (fake only)
//   GET  {base}/fake/reader/:ref   a fake card reader's screen (fake only)
//   POST {base}/fake/reader/:ref   tap a card, decline or cancel on it (fake only)
//
// Plain requests and answers, no runtime of their own: what a route reaches of a connection is
// the `Merchant` the process hands it.

import {
  type FakeLedger,
  type FakeSubscriptionStep,
  type FakeWebhookBody,
  fakePayPage,
  fakeReaderPage,
  verifyFakeWebhook,
} from "./fake.js";
import { formatMinor } from "./money.js";
import {
  baseUrl,
  fakeEnabled,
  fakeWebhookSecret,
  type PaymentsSettings,
  stripeAccount,
  stripeApiBase,
  stripeSecretKey,
  stripeWebhookSecret,
  type VerifiedWebhook,
} from "./provider.js";
import { signatureHeader } from "./signature.js";
import { StripeProvider, verifyStripeWebhook, withStripeTaxLines } from "./stripe.js";
import type { PaymentsEvent, PaymentsProviderName } from "./types.js";

/** A request as the route reads it: headers lower-case, the body's bytes. */
export interface PlainRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: Uint8Array;
}

export interface PlainResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

/** What a route reaches of the payments connection whose resource is one provider. */
export interface Merchant {
  /** The deployment's settings with the connection's own keys over them. */
  settings: PaymentsSettings;
  /**
   * Records one verified delivery: its events stored once under the provider's event id (one
   * id each, `<id>#<n>` when it carries more than one), each queued for delivery to the host.
   */
  receive(eventId: string, events: PaymentsEvent[]): Promise<{ duplicate: boolean }>;
  /** Counts a delivery whose signature did not verify. Nothing else is stored. */
  countRejected(): Promise<void>;
  /** Counts a verified subscription event not delivered (ADR 0485), by why. */
  countIgnored(why: "foreign" | "unreadable"): Promise<void>;
  /** The fake provider's books (the fake resource only). */
  ledger(): FakeLedger;
}

/** What the routes are given: the settings, and the bound resource of a provider, if any. */
export interface RouteDeps {
  settings: PaymentsSettings;
  merchant(provider: PaymentsProviderName): Promise<Merchant | null>;
}

/** The largest webhook body accepted; a larger one is answered 413. */
const MAX_BODY_BYTES = 256 * 1024;
/** The largest fake page form accepted. */
const MAX_FORM_BYTES = 16 * 1024;
/** Request headers read from a delivery: at most this many, each value at most this long. */
const MAX_HEADERS = 100;
const MAX_HEADER_VALUE = 8 * 1024;
const FAKE_REF = /^fcs_[A-Za-z0-9]{1,64}$/;
const FAKE_READER_REF = /^frd_[A-Za-z0-9]{1,64}$/;

function json(status: number, body: unknown, headers: Record<string, string> = {}): PlainResponse {
  return {
    status,
    body: JSON.stringify(body),
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  };
}

function text(status: number, body: string, headers: Record<string, string> = {}): PlainResponse {
  return { status, body, headers: { "content-type": "text/plain; charset=utf-8", ...headers } };
}

function methodNotAllowed(allow: string): PlainResponse {
  return json(405, { ok: false, error: "method not allowed" }, { allow });
}

const notFound = () => json(404, { ok: false, error: "not found" });

function headerRecord(headers: Record<string, string>): Record<string, string> {
  const record: Record<string, string> = {};
  let count = 0;
  for (const [name, value] of Object.entries(headers)) {
    if (++count > MAX_HEADERS) break;
    record[name.toLowerCase()] = String(value).slice(0, MAX_HEADER_VALUE);
  }
  return record;
}

function header(request: PlainRequest, name: string): string | null {
  return request.headers[name] ?? null;
}

/** The path below the base URL's path, or undefined when the request is outside it. */
function relativePath(settings: PaymentsSettings, pathname: string): string | undefined {
  const basePath = new URL(baseUrl(settings)).pathname.replace(/\/+$/, "");
  if (basePath === "") return pathname;
  if (!pathname.startsWith(`${basePath}/`)) return undefined;
  return pathname.slice(basePath.length);
}

/** Serves every public route. */
export async function handleRequest(
  request: PlainRequest,
  deps: RouteDeps,
): Promise<PlainResponse> {
  const { settings } = deps;
  const path = relativePath(settings, new URL(request.url).pathname);
  if (path === undefined) return notFound();
  if (path === "/in/stripe") {
    const merchant = await deps.merchant("stripe");
    return merchant ? handleInbound(request, merchant, "stripe") : notFound();
  }
  if (path === BACK_TO_APP_PATH) {
    if (request.method !== "GET") return methodNotAllowed("GET");
    return {
      status: 200,
      body: BACK_TO_APP_PAGE,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "x-frame-options": "DENY",
        "content-security-policy":
          "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      },
    };
  }
  if (!fakeEnabled(settings)) return notFound();
  if (path === "/in/fake") {
    const merchant = await deps.merchant("fake");
    return merchant ? handleInbound(request, merchant, "fake") : notFound();
  }
  // No route reads the ledger: on a staging host on the public internet it would show every
  // checkout, its return address (a guest's order link, with its token) and its amount.
  if (path.startsWith("/fake/pay/")) {
    const ref = path.slice("/fake/pay/".length);
    if (!FAKE_REF.test(ref)) return notFound();
    const merchant = await deps.merchant("fake");
    if (!merchant) return notFound();
    if (request.method === "GET") return showFakePage(merchant, ref);
    if (request.method === "POST") return submitFakePage(request, merchant, ref);
    return methodNotAllowed("GET, POST");
  }
  if (path.startsWith("/fake/reader/")) {
    const ref = path.slice("/fake/reader/".length);
    if (!FAKE_READER_REF.test(ref)) return notFound();
    const merchant = await deps.merchant("fake");
    if (!merchant) return notFound();
    if (request.method === "GET") return showFakeReader(merchant, ref);
    if (request.method === "POST") return submitFakeReader(request, merchant, ref);
    return methodNotAllowed("GET, POST");
  }
  if (path.startsWith("/fake/portal/")) {
    if (request.method !== "GET") return methodNotAllowed("GET");
    // The fake customer portal: inert. It shows nothing from the ledger and changes nothing.
    return {
      status: 200,
      body: FAKE_PORTAL_PAGE,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "x-frame-options": "DENY",
        "content-security-policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      },
    };
  }
  return notFound();
}

/** Where a payment page opened from a phone app sends the buyer when it is done with (stage 171). */
const BACK_TO_APP_PATH = "/back";

/** The address of that page. It knows nothing of the payment: only the host says what became of it. */
export function backToAppUrl(settings: PaymentsSettings): string {
  return `${baseUrl(settings)}${BACK_TO_APP_PATH}`;
}

const BACK_TO_APP_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Go back to the app</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 0; padding: 4rem 1.5rem; text-align: center; line-height: 1.5; }
  h1 { font-size: 1.4rem; margin: 0 0 0.5rem; }
  p { max-width: 24rem; margin: 0 auto; }
</style>
</head>
<body>
<h1>Go back to the app</h1>
<p>Close this page. The app shows whether your payment went through.</p>
</body>
</html>`;

const FAKE_PORTAL_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Fake customer portal</title></head>
<body><p>A development stand-in for the provider's customer portal: the card, billing details and
past invoices would be here. Nothing can be cancelled or changed on it.</p></body></html>`;

/**
 * Moves a fake subscription's schedule on by one step and delivers what the provider would send
 * (tests and development only: there is no route to it).
 */
export async function advanceFakeSubscription(
  merchant: Merchant,
  ref: string,
  step: FakeSubscriptionStep,
): Promise<FakeWebhookBody[]> {
  const result = await merchant.ledger().stepSubscription(ref, step);
  if (!result.ok) throw new Error(`The fake provider cannot ${step}: ${result.reason}.`);
  for (const body of result.deliveries) await deliverFakeEvent(merchant, body);
  return result.deliveries;
}

/** The Stripe client a route reads with (a payment's tax lines, a subscription's state). */
function stripeOf(settings: PaymentsSettings): StripeProvider {
  return new StripeProvider({
    secretKey: stripeSecretKey(settings),
    webhookSecret: stripeWebhookSecret(settings),
    apiBase: stripeApiBase(settings),
    account: stripeAccount(settings),
  });
}

/** `POST {base}/in/:provider`: one webhook delivery, verified before anything is stored. */
export async function handleInbound(
  request: PlainRequest,
  merchant: Merchant,
  provider: PaymentsProviderName,
): Promise<PlainResponse> {
  if (request.method !== "POST") return methodNotAllowed("POST");
  const declared = Number(header(request, "content-length") ?? "0");
  if (declared > MAX_BODY_BYTES || request.body.byteLength > MAX_BODY_BYTES) {
    return json(413, { ok: false, error: "payload too large" });
  }
  const { body } = request;
  const headers = headerRecord(request.headers);
  const nowSeconds = Math.floor(Date.now() / 1000);
  const { settings } = merchant;
  const verified: VerifiedWebhook =
    provider === "stripe"
      ? await verifyStripeWebhook(stripeWebhookSecret(settings), headers, body, nowSeconds)
      : await verifyFakeWebhook(fakeWebhookSecret(settings), headers, body, nowSeconds);
  if (!verified.ok) {
    if (verified.retry) return json(500, { ok: false, error: "try again" });
    await merchant.countRejected();
    return json(401, { ok: false, error: verified.reason });
  }
  const reads = verified.reads ?? [];
  if (verified.events.length === 0 && reads.length === 0) {
    return json(200, { ok: true, ignored: true });
  }
  let received = verified.events;
  if (provider === "stripe" && received.some((e) => e.kind === "payment" && e.tax)) {
    // Each line's tax is on the session's line items, not in the webhook: read it before storing.
    const client = stripeOf(settings);
    try {
      received = await Promise.all(
        received.map((event) => withStripeTaxLines(event, (ref) => client.taxLines(ref))),
      );
    } catch {
      return json(500, { ok: false, error: "try again" });
    }
  }
  if (provider === "stripe" && reads.length > 0) {
    // A subscription event is stored as a current read of the subscription (and its invoice),
    // made now with the pinned version, not as the event's own copy (ADR 0485).
    // Only a read that failed answers 500 (Stripe delivers it again). A subscription this host did
    // not start, or one in a shape it cannot read, is answered 200 and counted: retrying it would
    // never succeed, and Stripe disables an endpoint that keeps failing, one-off payments too.
    const client = stripeOf(settings);
    try {
      for (const read of reads) {
        const outcome = await client.readSubscriptionEvent(verified.eventId, read);
        if ("event" in outcome) received = [...received, outcome.event];
        else await merchant.countIgnored(outcome.ignored);
      }
    } catch {
      return json(500, { ok: false, error: "try again" });
    }
    if (received.length === 0) return json(200, { ok: true, ignored: true });
  }
  const { duplicate } = await merchant.receive(verified.eventId, received);
  return json(200, duplicate ? { ok: true, duplicate: true } : { ok: true });
}

/**
 * Delivers a fake provider event to the `/in/fake` route, in process, signed the way any delivery
 * must be, so the signature check runs on it too.
 */
export async function deliverFakeEvent(
  merchant: Merchant,
  payload: FakeWebhookBody,
): Promise<void> {
  const body = JSON.stringify(payload);
  const signature = await signatureHeader(
    fakeWebhookSecret(merchant.settings),
    body,
    Math.floor(Date.now() / 1000),
  );
  const response = await handleInbound(
    {
      url: `${baseUrl(merchant.settings)}/in/fake`,
      method: "POST",
      headers: { "content-type": "application/json", "x-fake-signature": signature },
      body: new TextEncoder().encode(body),
    },
    merchant,
    "fake",
  );
  if (response.status !== 200) {
    throw new Error(`The fake provider's delivery was answered ${response.status}.`);
  }
}

/**
 * The origin a checkout returns the buyer to, as recorded when the host opened it (the host
 * checks `returnUrl` against the deployment's listed sites, ADR 0429), for the page's
 * `form-action`: a browser holds a form's redirects to it, so the redirect back after Pay or
 * Cancel must be allowed, and nothing else.
 */
function returnOrigin(returnUrl: string): string | null {
  try {
    const url = new URL(returnUrl);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

async function showFakePage(merchant: Merchant, ref: string): Promise<PlainResponse> {
  const checkout = await merchant.ledger().getCheckout(ref);
  if (!checkout) return text(404, "Not found");
  const back = returnOrigin(checkout.returnUrl);
  return {
    status: 200,
    body: fakePayPage(checkout, formatMinor(checkout.amount, checkout.currency)),
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-frame-options": "DENY",
      "content-security-policy": `default-src 'none'; style-src 'unsafe-inline'; form-action 'self'${back ? ` ${back}` : ""}; frame-ancestors 'none'; base-uri 'none'`,
    },
  };
}

/**
 * A POST from another site: a named Origin that is not this page's, or Fetch metadata saying
 * cross-site or same-site. An `Origin: null` with same-origin metadata is this page's own form
 * under a withholding referrer policy. A request with neither (a script, a test) is let through:
 * this page is a development stand-in, and every browser sends one or the other on a form POST.
 */
function fromAnotherSite(request: PlainRequest): boolean {
  const own = new URL(request.url).origin;
  const origin = header(request, "origin");
  const site = header(request, "sec-fetch-site");
  if (origin && origin !== "null" && origin !== own) return true;
  if (site && site !== "same-origin" && site !== "none") return true;
  return origin === "null" && site !== "same-origin";
}

function formOf(request: PlainRequest): URLSearchParams | undefined {
  if (request.body.byteLength > MAX_FORM_BYTES) return undefined;
  return new URLSearchParams(new TextDecoder().decode(request.body));
}

async function submitFakePage(
  request: PlainRequest,
  merchant: Merchant,
  ref: string,
): Promise<PlainResponse> {
  if (fromAnotherSite(request)) return text(403, "Pay from the payment page itself");
  const form = formOf(request);
  if (form === undefined) return text(413, "Payload too large");
  const outcome = form.get("outcome");
  if (outcome !== "pay" && outcome !== "cancel") {
    return text(400, "outcome must be pay or cancel");
  }
  // The amount is the checkout's, as the host priced it: nothing in the form changes it.

  if (outcome === "cancel") {
    const checkout = await merchant.ledger().getCheckout(ref);
    if (!checkout) return text(404, "Not found");
    return redirect(checkout.returnUrl);
  }
  const country = form.get("country");
  if (country !== null && country !== "" && !/^[A-Z]{2}$/.test(country)) {
    return text(400, "country must be two upper-case letters");
  }
  const paid = await payFakeCheckout(merchant, ref, country || null);
  if (paid === "not_found") return text(404, "Not found");
  // Stripe requires the billing address when it calculates tax; so does the fake.
  if (paid === "needs_address") {
    return text(400, "A billing address is required: choose a country");
  }
  return redirect(paid.returnUrl);
}

/**
 * Pays a fake checkout as its page's Pay does, and delivers what the provider sends: a payment's
 * event, or a subscription's in the provider's order. Shared by the page and by the host's own
 * pretend checkout (`payPretendCheckout`, the demo's, ADR 1060's follow-up), on the fake provider
 * only.
 */
export async function payFakeCheckout(
  merchant: Merchant,
  ref: string,
  country: string | null,
): Promise<"not_found" | "needs_address" | { returnUrl: string }> {
  const paid = await merchant.ledger().pay(ref, null, country);
  if (!paid.found) return "not_found";
  if (paid.needsAddress) return "needs_address";
  const { checkout } = paid;
  if (paid.newlyPaid && paid.deliveries) {
    // A subscription checkout (ADR 0485): the subscription's events, in the provider's order.
    for (const body of paid.deliveries) await deliverFakeEvent(merchant, body);
  } else if (paid.newlyPaid) {
    await deliverFakeEvent(merchant, {
      // One id per checkout: a payment is confirmed once, however often it is delivered.
      id: `fevt_pay_${checkout.ref}`,
      type: "payment.succeeded",
      created: Math.floor(Date.now() / 1000),
      data: {
        orderId: checkout.orderId,
        checkoutRef: checkout.ref,
        amount: checkout.paidAmount ?? checkout.amount,
        currency: checkout.currency,
        paymentRef: checkout.paymentRef,
        ...(checkout.taxReport ? { tax: checkout.taxReport } : {}),
      },
    });
  }
  return { returnUrl: checkout.returnUrl };
}

/**
 * Moves a fake subscription's schedule on by one step and delivers what the provider sends (a
 * renewal, a failed charge): the host's pretend subscription (`stepPretendSubscription`), on the
 * fake provider only.
 */
export async function stepFakeSubscription(
  merchant: Merchant,
  ref: string,
  step: FakeSubscriptionStep,
): Promise<boolean> {
  const stepped = await merchant.ledger().stepSubscription(ref, step);
  if (!stepped.ok) return false;
  for (const body of stepped.deliveries) await deliverFakeEvent(merchant, body);
  return true;
}

function redirect(location: string): PlainResponse {
  return { status: 303, body: "", headers: { location, "cache-control": "no-store" } };
}

const FAKE_PAGE_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-frame-options": "DENY",
  "content-security-policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};

/**
 * A fake reader's screen (stage 50, ADR 0774): the payment on it now, if any. It shows the amount
 * and description only, as a reader's screen does, never the order or the buyer.
 */
async function showFakeReader(merchant: Merchant, ref: string): Promise<PlainResponse> {
  const ledger = merchant.ledger();
  const reader = await ledger.getReader(ref);
  if (!reader) return text(404, "Not found");
  const checkout = reader.action ? await ledger.getCheckout(reader.action.paymentRef) : null;
  const payment =
    checkout && checkout.status === "open"
      ? {
          description: checkout.description,
          amount: formatMinor(checkout.amount, checkout.currency),
        }
      : null;
  return { status: 200, body: fakeReaderPage(reader, payment), headers: FAKE_PAGE_HEADERS };
}

/**
 * Tap card, Decline or Cancel at a fake reader, from its own page. The amount is the one the host
 * presented: nothing in the form changes it. The outcome is delivered as the provider's signed
 * event; the page then shows the reader again.
 */
async function submitFakeReader(
  request: PlainRequest,
  merchant: Merchant,
  ref: string,
): Promise<PlainResponse> {
  if (fromAnotherSite(request)) return text(403, "Use the reader's own page");
  const form = formOf(request);
  if (form === undefined) return text(413, "Payload too large");
  const outcome = form.get("outcome");
  if (outcome !== "tap" && outcome !== "decline" && outcome !== "cancel") {
    return text(400, "outcome must be tap, decline or cancel");
  }
  const result = await merchant.ledger().readerOutcome(ref, outcome);
  if (!result.found) return text(404, "Not found");
  if (result.delivery) await deliverFakeEvent(merchant, result.delivery);
  return {
    status: 303,
    body: "",
    headers: { location: new URL(request.url).pathname, "cache-control": "no-store" },
  };
}
