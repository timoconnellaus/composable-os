# @composable-os/gatekeeper-text

The text message gatekeeper's provider code, stage 30 step 3
([ADR 0672](../../docs/adr/0672-the-text-gatekeeper.md), and
[ADR 0673](../../docs/adr/0673-which-number-is-textable.md) for which number is textable). The
business sends its routine texts and checking codes from its own number, through **its own** text
provider account: we never resell texts.

Since stage 73 step 5 it is a module of the connections process
(`apps/runner/src/connections/modules/text.ts`, ADR 1310 decision 17), not a Worker: the
`cos-gatekeeper-text` Worker, its `TextEvents` and `FakeTextLedger` Durable Objects and its Workers
tests are deleted. This package keeps the provider interface, the fake provider, the webhook's
route, the words' rules and the types, with no Worker imports.

- **Only the host sends a text.** Its routine messages and its phone check each reach the
  gatekeeper through a queue the host opened for that purpose (`hostPurpose`: `routine-mail`,
  `phone-check`). Every other caller (a person, an extension, an automation's own call, the
  assistant, MCP, Code Mode) is refused, not reviewed.
- **The provider's keys are the connections process's settings only**; web, worker and extension
  code never see them.

One provider interface (`TextProvider` in [`src/provider.ts`](src/provider.ts)) and, in this
release, the fake provider only (development and tests). A real provider (Telnyx is planned and
parked) is one more module in `TEXT_PROVIDERS` and the `TEXT_PROVIDER` setting; nothing in the host
changes.

## Exports

| Export | What it is |
| --- | --- |
| `./provider` | `TextProvider`, `providerFor` and the settings a provider reads. |
| `./fake` | The fake provider, its webhook's signature (`signFakeWebhook`) and its phones (`fakeTextLedger()`: what it "sent" and the codes, held in memory in the process; development and tests only). |
| `./routes` | The webhook's route as a plain request and answer (`handleRequest`). |
| `./text`, `./kinds`, `./queue-class`, `./errors` | The words' rules (shape, masking, STOP and HELP), the action kinds, which queue may call, and the apply errors core reads. |
| `./types` | The session's types ([`src/types.d.ts`](src/types.d.ts)), served by the gatekeeper's `types()`. |

What the Worker kept in its Durable Objects is now in the client's schema, under the sender
resource's own keys (`core_connection_state`): the delivery ids seen, each sent text's host key,
the numbers that replied STOP and when HELP was last answered (a SHA-256 under the connection's own
salt, never the number), the codes a number had today and the idempotency keys. Sends are
journalled in `core_connection_action`.

## Resource and session

One resource, **Sender number**, `text://sender` (binding name `TEXT`, session type `TextSession`,
hook type `TextEventHook`).

| Method | Queue | What it does |
| --- | --- | --- |
| `send({ to, text, business, idempotencyKey })` | `routine-mail` | One text, plain words of at most two segments to one number in international form. `text.routine` when the host decided it routine and it has routine shape (begins with the business's name, every link on the business's site); else `text.send`, reviewed by a person with the number partly masked. Neither is auto-approvable. |
| `startCheck({ to })` | `phone-check` | A checking code from the provider to `to`; three a day per number; refused to a number that replied STOP. |
| `check({ to, code })` | `phone-check` | Whether the code matches (each code checks once). |

At most 500 sends wait for a decision; a full pool refuses the send (the host's row stays ready).
An applied send to a number that replied STOP is refused before anything is sent.

## Routes

Under `BASE_URL`, `https://<host>/gatekeeper/text/*`, answered by the connections process (the
provider calls it).

| Route | Answer |
| --- | --- |
| `POST {base}/in/<provider>` | The configured provider's webhook only (any other `404`). `200 {"ok":true}` once stored, `{"duplicate":true}` for an event id seen before, `401` with a fixed reason for a bad signature, `405` not a POST, `413` over 64 KB. |

A verified receipt or reply is stored once under its id with a `connection-event` job, which
applies it to its row and number. A receipt reaches the host with the host's key
(`routine:<row id>`); STOP (and `STOPALL`,
`UNSUBSCRIBE`, `CANCEL`, `END`, `QUIT`, `OPTOUT`) and START (`UNSTOP`, `OPTIN`) change the stop list
here and reach the host; HELP (`INFO`) is answered with a fixed text naming the business, once a
day per number. Any other reply is dropped unread.

The fake's webhook body is `{ id, events: [{ type: "receipt", ref, status, costMinor? } | { type: "reply", from, text }] }`,
signed in the header `x-fake-signature: t=<unix seconds>,v1=<hex>` with HMAC-SHA256 over
`${t}.${body}` (`signFakeWebhook` in `src/fake.ts`).

## Vars and secrets

| Name | Kind | What |
| --- | --- | --- |
| `BASE_URL` | var (derived by `cos deploy`) | The public base, `https://<host>/gatekeeper/text`. |
| `TEXT_PROVIDER` | var (`product.ts`) | The provider module. Empty: none, and no text goes. `fake` only in an environment marked `live: false`. |
| `TEXT_SENDER_NUMBER` | var (`product.ts`) | The business's own number, international form. |
| `TEXT_FAKE_WEBHOOK_SECRET` | secret | The fake's signing secret. Without it the fake runs on localhost only. |

These are the connections process's settings. Stage 70 puts them on the box; a real provider's
keys are added with its module.
