# Integrations

How the CRM reaches external services, how to deploy and enable a gatekeeper, and how to test the
whole thing by hand. Design: [ADR 0007](adr/0007-integrations-are-gatekeepers.md),
[ADR 0050](adr/0050-integration-host-and-connections.md) and ADRs
[0110](adr/0110-integration-host-per-connection.md) to
[0114](adr/0114-own-gatekeepers-pickers-and-host-modules.md).

## The pieces

- **Gatekeepers** are in `packages/gatekeeper-*`: Workers, or since stage 73 modules of the
  connections process (`webhook`, `payments`, `text`, `email-send`, `email`, `google`,
  `microsoft` so far). Vendored from Cloudflare OS: `slack` (read-only), `mcp`, `email`
  (inbound), `zoominfo`, `websearch`. Ours: `email-send`, `slack-post`, `webhook`, `payments`,
  `text`, and the calendars `google` and `microsoft` (stage 73 step 8, in place of the vendored
  Google Workspace and Microsoft 365 Workers). Each has a README with its resources, session API, action
  kinds, vars and secrets.
- **cos-runner** binds each deployed gatekeeper as `GATEKEEPER_<NAME>` (to the Worker's
  `GatekeeperVendor` entrypoint) and runs one **integration host** Durable Object per connection.
- **cos-app** proxies `https://<crm-origin>/gatekeeper/<name>/*` to the gatekeeper (OAuth
  redirects, connect pages, Pub/Sub and Graph pushes, webhooks) and serves `/connect/handoff`.
- **Settings → Platform → Integrations**: admins enable gatekeepers; people connect personal connections,
  admins org ones; resources are picked with the gatekeeper's own picker.

## Deploying a gatekeeper

1. Deploy its Worker: `pnpm --filter @composable-os/gatekeeper-<name> exec wrangler deploy` (vendored ones
   run their `build` first: `capnweb-validate` writes the validated entrypoint).
2. Set its secrets (`wrangler secret put …`, listed in its `wrangler.jsonc` and README) and its
   `BASE_URL` var to `https://<crm-origin>/gatekeeper/<name>` (the OAuth redirect URI to register
   with the provider is under it, e.g. `…/gatekeeper/slack/oauth`).
3. Bind it to cos-runner (before stage 68; since then the runner runs on Node, its config is
   the test-only `wrangler.test.jsonc`, and stage 73 brings connections to AWS): add to `apps/runner/wrangler.jsonc` `services`
   `{ "binding": "GATEKEEPER_<NAME>", "service": "cos-gatekeeper-<name>", "entrypoint": "GatekeeperVendor" }`
   (for example `GATEKEEPER_EMAIL_SEND` → `cos-gatekeeper-email-send`), and deploy cos-runner.
4. Set cos-runner's `APP_ORIGIN` var to the CRM's public origin (a fallback; the app passes the
   request's origin).
5. In Settings → Platform → Integrations, an admin enables it. Until then nobody can connect it.

Slack: the vendored `slack` gatekeeper and our `slack-post` share one Slack app (`CLIENT_ID`,
`CLIENT_SECRET`); register both redirect URLs (`…/gatekeeper/slack/oauth`,
`…/gatekeeper/slack-post/oauth`). Connecting Slack runs both consents in the same popup.

Email sending (a module of the connections process since stage 73 step 6): verify the sending
domain in Amazon SES in Sydney, and set `ALLOWED_SENDER_DOMAINS` (and `INTERNAL_DOMAINS` for the
auto-approvable `email.internal` kind) on the connections process. SES is called with the box's
role. On a host of many clients each client's verified sender domains come from its environment
(`COS_SENDER_DOMAINS`) instead.

Receiving mail (the `email` gatekeeper, stage 73 step 6): Amazon SES in Sydney receives for the
domain in `EMAIL_RECEIVE_DOMAIN`. Its receipt rule stores each message in the deployment's bucket
under `inbound-mail/` and notifies an SNS topic (`EMAIL_SNS_TOPIC_ARN`) with an HTTPS subscription
to `https://<crm-origin>/gatekeeper/email/in/ses`; the connections process confirms the
subscription itself. Each received message reaches the host's ingest as a synced mailbox's mail.
Offered on a host of one business only. Stage 70 sets up the rule, the topic and the role's
permissions.

Calendars (stage 73 step 8): Google's and Microsoft's are modules of the connections process, read
only, so there is no Worker to deploy. Register an OAuth client with each provider, its redirect
address `https://<crm-origin>/gatekeeper/google/callback` (or `…/microsoft/callback`; under
`COS_CALLBACK_HOSTNAME` on a host of many clients), and give the connections process its id and
secret: `GOOGLE_CALENDAR_CLIENT_ID` and `GOOGLE_CALENDAR_CLIENT_SECRET`, or
`MICROSOFT_CALENDAR_CLIENT_ID`, `MICROSOFT_CALENDAR_CLIENT_SECRET` and, to limit who signs in,
`MICROSOFT_CALENDAR_TENANT` (default `common`). Without them the vendor is not offered. A person
connects their account, picks a calendar (`primary` or `default` is their own), and turns on
calendar sync; when the provider stops accepting the account's tokens the connection shows
expired until they reconnect. The packages' READMEs list the scopes.

Sync needs no extra setup: choose a mailbox and calendar on the connection. Email bodies go to the
R2 bucket `cos-blobs`, which `wrangler deploy` creates by name.

Payments (stage 25, ADR 0429): a module of the connections process since stage 73 step 4, so
there is no Worker to deploy. Enable Payments and create the org connection, set the business's
Stripe keys on it through its configurator (`connection.configure`, method `setStripeKeys`, with
`secretKey`, `webhookSecret` and, for a connected account, `account`: sealed, never shown again),
register `https://<crm-origin>/gatekeeper/payments/in/stripe` as a Stripe webhook endpoint, then
bind the Stripe payment account. On a host of one business the connections process's own
`STRIPE_*` settings stand in until the connection has keys. The test-mode run
by hand is [`payments-stripe-runbook.md`](payments-stripe-runbook.md). Local dev and e2e run the
gatekeeper with its fake provider (a hosted page at `/gatekeeper/payments/fake/pay/<ref>`).

Text messages (stage 30, ADR 0672; a module of the connections process since stage 73 step 5):
set `TEXT_PROVIDER` and `TEXT_SENDER_NUMBER` (and the provider's keys) on the connections process,
register `https://<crm-origin>/gatekeeper/text/in/<provider>` as the provider's webhook for receipts
and replies, then enable Text messages and bind the sender number (`text://sender`). Only the host's routine messages and phone checks send a text. This release has
the fake provider only (development, tests and staging); a real provider module is added with the
first business's own account.

## Automations and connections

- **Webhook and sync triggers.** An automation with `trigger: { type: "webhook", endpoint }` runs
  for each verified delivery to that endpoint (create an org `webhook` connection, bind the
  endpoint, give the sender its secret). `trigger: { type: "syncEvent", event: "email.received" }`
  runs when sync writes an email linked to a known person or organisation. cos-runner's minute cron
  picks them up, so a run starts within about a minute (ADR 0173). Private activities never
  trigger anything.
- **Run-as.** An automation can declare `connections: [{ id: "mailbox", gatekeeper: "email-send",
  purpose: "…" }]` and call `ctx.gatekeeper("email-send").call("mailbox", …)`. It waits until a
  person binds `mailbox` to a connection they own (or an admin to an org connection) on the
  approval screen or the automation page; it then acts as that connection's owner, and its
  outbound actions are reviewed like any other. Disconnecting the connection, expired credentials
  or deactivating its owner pauses the automation and tells the admins (ADR 0170).
- **Only what is offered.** `ctx.gatekeeper("<name>")` answers only for a gatekeeper the host
  offers the business (Settings, Integrations shows which are available). Any other is refused at the
  call with the reason, and an extension written in the workspace that declares its module fails
  its check and install (`not_offered`).

## Local development

`pnpm dev` (and the e2e suite) sets `INTEGRATIONS_FAKE_PROVIDER=true` (`apps/app/node/dev.mjs`, with
the fake payment provider and the Turnstile test secret; `apps/runner/.dev.vars` may override it),
which offers **Fake provider (development)**: a fake OAuth consent page, a mailbox, a calendar and
an outbox, all inside cos-runner. Seed its mailbox with
`POST /gatekeeper/fake/seed/<address>` `{ "messages": [...], "events": [...] }` and see what its
outbox really sent with `GET /gatekeeper/fake/sent/<address>`. It is never offered when the var is
not `"true"`.

The dev server also runs **Fake books (development)** (`cos-gatekeeper-accounting-fake`, stage 61,
ADR 0880): fake accounting books behind the accounting contract, with invented accounts, tax rates
and contacts. An admin connects it for the org and binds `accounting-fake://books/<name>`; each name
is its own set of books. It is bound only in development and cos-runner's tests, never deployed.

It also runs **Fake booking system (development)** (`cos-gatekeeper-booking-system-fake`, stage
65, ADR 0920): an invented site behind the read-only booking-system contract, with people,
memberships and passes, a timetable of classes 7 days back and 28 ahead, bookings and staff. An
admin connects it for the org and binds `booking-system-fake://site/<name>`; each name is its own
site. It is bound only in development and cos-runner's tests, never deployed.

## Manual end-to-end check (needs a human)

Stage 6 acceptance criterion 8 needs real Google and Microsoft test accounts, which automated tests
never use. **Status: not yet run; needs a human with test tenants.** Since stage 73 step 8 Google
and Microsoft are calendars only (read only): steps 2 to 7 below shrink to connecting each, picking
its calendar, turning on calendar sync, checking meetings with people in the CRM appear, and a
reconnect after removing the app's access in the account's settings; Gmail, Outlook mail and the
sends are gone. Steps, with a screenshot of
each into `docs/stages/assets/stage-6-manual/`:

1. Deploy `cos-gatekeeper-google` and `cos-gatekeeper-microsoft` with OAuth clients for test
   tenants, bind them, enable them.
2. As a member, connect Google (personal). Pick "All Gmail" and the primary calendar in the
   pickers. Set the sharing level to *full*, turn on sync for both.
3. Check that mail with a person already in the CRM appears on their timeline within a few minutes
   (snippet, "Show full email"), meetings appear, an internal-only thread does not, and a message
   from an unknown sender appears in Suggested contacts after the second message.
4. Mark one synced email private; check another user no longer sees it or finds it in search.
5. Change the sharing level to *metadata*; new mail shows subject and participants only.
6. Ask Claude over MCP to send an email through Gmail (`integration_call`, `send`); check it waits
   in Approvals with the gatekeeper's preview, approve it, and see it in Gmail's Sent folder.
7. Repeat 2–5 with Microsoft 365 (Outlook mail and calendar), and approve an `outlook.send`.
8. Disconnect both; check the provider shows the grant revoked.
