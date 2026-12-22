# @composable-os/gatekeeper-email-send

The outbound email gatekeeper's rules: email through
[Amazon SES](https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_SendEmail.html) in Sydney
(stage 71, ADR 1310 decision 22). It is ours, not vendored. Every email is an approval-queue
action, and nothing is sent until the host applies that action. See
`docs/stages/06-integrations.md`, "Own outbound gatekeepers".

Since stage 73 step 6 it is a module of the connections process
(`apps/runner/src/connections/modules/email-send.ts`, ADR 1310 decision 17), not a Worker: the
`cos-gatekeeper-email-send` Worker, its `EmailSendGatekeeper` Durable Object and its Workers tests
are deleted (the tests are ported to `apps/runner/test/email-send-module-*.test.ts`). This package
keeps the message's shape, the sender's domain, consent and stop links, the calendar file, the
agreement's copy, the quote and invoice attachment, the SES transport, the configurator and the types, with no Worker imports.

## Shape

- **Vendor**: display name "Email sending", auto-provisioned (no connect flow).
- **Resource**: one grantable type, **Sender address**, with URL pattern
  `email-send://sender/:address`. The address is URL-encoded, e.g.
  `email-send://sender/crm%40example.com`. A sender is allowed on a host of one business when its
  domain is in `ALLOWED_SENDER_DOMAINS`; on a host of many, only on the client's own verified
  sender domains (`COS_SENDER_DOMAINS` in the client's environment), checked at bind, send and
  apply.
- **Configurator**: the spec module `@composable-os/gatekeeper-email-send/configurator/sender`
  (`src/configurator/sender-configurator-ui.tsx`, written against
  `@composable-os/gatekeeper-configurator-ui`): a text input for the address, whose `resourceUrl`
  builds the URL above, and the allowed domains from the gatekeeper.

## Session API (`EmailSendSession`, types in `src/types.d.ts`)

```ts
send(message: {
  to: string[]; cc?: string[]; bcc?: string[];   // 1–50 recipients in total, plain addresses
  subject: string;                                // one line, ≤ 998 chars
  text?: string; html?: string;                   // at least one; each ≤ 32 KiB
  replyTo?: string;
  relatedRecords?: string[];                      // ≤ 20 CRM ids, provisional ones (per_pending_…) fine
  purpose?: "follow_up" | "news_and_offers";      // what it is for, for consent (ADR 0678)
}): Promise<{ status: "pending" | "sent"; id: number; dropped?: number }>;
listSent(): Promise<Array<{ id: number; to: string[]; subject: string;
  status: "pending" | "sent" | "rejected"; sentAt?: string }>>;
getSender(): Promise<string>;
```

Every input is validated explicitly (zod, strict objects, bounded sizes). We use no `@validateRpc`
decorators, because the CRM app's Vite dev server does not transform them. `listSent()` calls
`authorizeObservation()` before it returns. It shows sends still awaiting approval as `pending`
(simulation from the action journal), then the last 200 sent or rejected ones.

**Consent to be contacted** (ADR 0678): before a caller's email is queued (any queue that is not
one of the host's own, and not mail only to colleagues), the gatekeeper asks the host
(`contactCheck` on the approval queue, `src/consent.ts`) with every recipient and the declared
`purpose`. The host leaves out who may not be contacted (the receipt's `dropped` counts them, never
who) and refuses with `recipient_stopped` when nobody is left. A send with a purpose takes `to`
only; each recipient gets their own copy, ending with their own stop link. The journal keeps only
who gets one: the host makes the links when it applies the send (`applyStoppable(action, links)`,
a gatekeeper method beside `apply`), they are held only while it is sent, and a stoppable send
applied without them is refused. They are never in the approval's words, `listSent()` or the
receipt. A queue that cannot answer (an older host) still has the host's own check at submit,
but a send with a purpose is refused there, as its stop links cannot be made.

A message may carry `invoice` (ADR 1630): the values of a quote, an invoice or a credit note, which
the gatekeeper checks and draws as a PDF when the send is applied (`quote.pdf`, `invoice.pdf`,
`credit-note.pdf`). Only a session whose queue is the host's invoices mail (`hostPurpose()` answers
`invoices`) may send one, as one recipient and plain text; every other queue is refused, as for
`agreement`. The rule is in `src/invoice.ts`, the values' checks in `src/validate.ts`.

One more session method is the host's alone and is not in the agent-facing types:
`scrubAgreementCopy({ key })` (ADR 0646). Only a session whose queue is the host's agreements mail
(`hostPurpose()` answers `agreements`) may call it, with a copy's key
(`agreement-copy:<acceptance id>`), once the acceptance was erased. It drops every journal record
of that copy (waiting, failed, or a submission in flight), refuses any later send under the key or
a retry's, and blanks the recipients and subject of its history lines. It returns counts only.
Every other queue is refused.

## Actions

| `actionKind.tag` | Label | `autoApprovable` | When |
| --- | --- | --- | --- |
| `email.send` | Send email | `false` | Any send with a recipient outside `INTERNAL_DOMAINS` |
| `email.internal` | Send email to colleagues | `true` | Every recipient's domain is in `INTERNAL_DOMAINS` |
| `email.signin` | Send sign-in codes | `true` | The host's own sign-in code (ADR 0456): the session's queue says `isHostSignInMail()` and the message is exactly the code template (`src/sign-in.ts`) |
| `email.routine` | Send members' routine email | `false` | A shipped pack's routine mail (ADR 0590): the session's queue answers `hostRoutineMail()` (only the host's `sendRoutineMail`, for a row it decided routine) and the message has routine shape: one recipient, plain text, no cc, bcc, reply-to or HTML, every link on the business's site (`src/routine.ts`). The host's gate, not an admin's switch, lets it apply |

`email.signin` is decided from the session's approval queue, which only the CRM's integration host
answers, for its own `callAsHost` with purpose `sign-in`: nothing in the message can claim it. A
send from any other session, or any message that differs from the template, is `email.send` or
`email.internal` as before.

`getAutoApprovableActions()` returns `[email.internal, email.signin]`. The description is a rendered preview
built with the kit's `buildDescription`:

- title `Send email: <subject>`
- fields From, To, Cc, Bcc, Reply-To, Subject, Body (plain text), HTML body (`syntax: "html"`) and
  Related records (so the host can find provisional CRM ids)
- `descriptionIsComplete: true` and `implementsRevert: false`

Agent text never goes into the prose.

Applying an action sends once, claimed in the journal (`core_connection_action`) before the send:

- Applying an id again is a no-op.
- If the process dies mid-send, the outcome becomes unknown and is never retried.
- An SES refusal (`MessageRejected`, an unverified MAIL FROM, a paused or suspended account, a
  request AWS did not let in, any other 4xx) fails terminally.
- SES's limits (`TooManyRequestsException`, `LimitExceededException`, a 429) are retryable.

Other errors are an unknown outcome, so the email is not resent. Resolution is serialized, and the
host applies in its own order. The gatekeeper does not block a later action behind an earlier
pending one, because an auto-approved internal email must not wait for an external one under
review. A rejection drops the email. Once a send is settled, its journal row keeps only what it
was (the class, the copy's key), never the message.

## Transport

`src/transport.ts` is the only code that touches the mail service: `sesTransport`, SES v2's
`SendEmail` (`POST https://email.ap-southeast-2.amazonaws.com/v2/email/outbound-emails`) with
`Content.Simple`, signed with SigV4 by `@composable-os/aws`. The structured send carries every
part of a message (from, to, cc, bcc, reply-to, subject, text, HTML, the two unsubscribe headers
and the attachments), so no MIME is built here. `SES_ERRORS` maps each error SES answers to what
it proves: refused, refused for now (a limit) or unknown; a 5xx or no answer is unknown. A
recipient on SES's suppression list is not an error: SES accepts the message and drops it for
that address. Sources, checked 2026-12-14:

- <https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_SendEmail.html>
- <https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_Message.html> (headers, attachments)

The keys are the connections process's own: the box's instance role, read by `@composable-os/aws`
from the instance metadata (or `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` where set). A
client's environment carries none; the module reads them from the process (`processVars`). With no
keys, a send is refused before anything leaves.

`test/ses.test.ts` is the transport's contract: the request it builds and the error table, against
recorded SES answers. The module's tests (`apps/runner/test/email-send-module-*.test.ts`) send
through `SES_FETCHER` (tests only) to a fake SES (`apps/runner/test/fake-ses.ts`), which also
answers the instance metadata as the box's role; no test calls SES.

## Configuration

| Var | Meaning |
| --- | --- |
| `ALLOWED_SENDER_DOMAINS` | Comma-separated sender domains. If empty, every sender is refused with a clear error. |
| `INTERNAL_DOMAINS` | Comma-separated colleague domains for `email.internal`. If empty, nothing is internal. |
| `SES_REGION` | SES's region; `ap-southeast-2` (Sydney) when empty. |

These are the connections process's settings. There are no public routes: the host reaches the
gatekeeper only through the connections process.

## Scripts

`pnpm typecheck` runs `tsgo`. `pnpm test` runs the package's own tests in Node (the transport, the
sender's address, the configurator's spec).
