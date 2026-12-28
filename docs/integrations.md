# Integrations

How the CRM reaches external services, how to set up and enable a gatekeeper, and how to test the
whole thing by hand. Design: [ADR 0007](adr/0007-integrations-are-gatekeepers.md),
[ADR 0050](adr/0050-integration-host-and-connections.md) and ADRs
[0110](adr/0110-integration-host-per-connection.md) to
[0114](adr/0114-own-gatekeepers-pickers-and-host-modules.md), and [ADR 1314](adr/1314-connections-on-aws-as-built.md) for the connections process.

## The pieces

- **Gatekeepers** are in `packages/gatekeeper-*`, each a module of the connections process on our
  own gatekeeper interface (stage 73, [ADR 1314](adr/1314-connections-on-aws-as-built.md)), not a
  Worker: `email-send` and `email` (outbound and inbound mail), `webhook`, `payments`, `text`, and
  the calendars `google` and `microsoft`. Each has a README with its resources, session API,
  action kinds and settings. The Slack, Slack posting, MCP, ZoomInfo, web search, accounting and
  booking-system gatekeepers were deleted in stage 73 step 9: no product used them (ADR 1310
  decision 29).
- **The connections process** (`apps/runner/src/connections/`) alone holds the key to
  connections' credentials and calls providers with them. Web and worker reach it with a local
  call over a Unix socket; it keeps each connection's state, sealed credentials, action journal
  and inbound events in the client's schema.
- **Web** passes `https://<crm-origin>/gatekeeper/<name>/*` to the connections process unchanged
  (OAuth redirects, connect pages, provider webhooks) and serves `/connect/handoff`.
- **Settings → Platform → Integrations**: admins enable gatekeepers; people connect personal connections,
  admins org ones; resources are picked with the gatekeeper's own picker.

## Setting up a gatekeeper

There is nothing to deploy: each gatekeeper ships in the host image. Give the connections process
the settings its README lists, register the provider's redirect or webhook address under
`https://<crm-origin>/gatekeeper/<name>/`, and in Settings → Platform → Integrations an admin
enables it. Until then nobody can connect it. A gatekeeper whose settings are missing is not
offered.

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
client's part of the deployment's bucket (`email-bodies/`).

Payments (stage 25, ADR 0429): a module of the connections process since stage 73 step 4, so
there is no Worker to deploy. Enable Payments and create the org connection, set the business's
Stripe keys on it through its configurator (`connection.configure`, method `setStripeKeys`, with
`secretKey`, `webhookSecret` and, for a connected account, `account`: sealed, never shown again;
the call never waits for approval, so where people's writes are held it is refused and the keys
are kept nowhere),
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

Doors (stage 190, ADR 2500; a module of the connections process): the business's lock company, with its own
key. Only a made-up company is built (`DOORS_PROVIDER=fake`), which runs on localhost or with
`DOORS_FAKE_SECRET` and never on a live environment. A person enables Doors, connects it and binds the site
(`doors://site`), then turns each door on in Settings, Getting in, Doors. A real company needs a module that
can keep a list on the door's own controller and end an entry by itself.

Phone alerts (stage 148, ADR 2080; a module of the connections process): the business makes an Apple
push key (a `.p8` file) and a Google service account allowed to send messages for its app, both in its
own accounts. A person sets `PUSH_PROVIDER=direct`, `PUSH_APPLE_KEY`, `PUSH_APPLE_KEY_ID`,
`PUSH_APPLE_TEAM_ID`, `PUSH_APPLE_APP_ID` and `PUSH_GOOGLE_KEY` on the connections process, then enables
Phone alerts and binds the app (`push://app`). The process calls `api.push.apple.com`,
`oauth2.googleapis.com` and `fcm.googleapis.com` over port 443. Either platform may be left out. The app
itself needs `mobile.app.alerts` in `product.ts` and a new build
([app-publishing.md](app-publishing.md)). An admin then ticks App for each message in Settings,
Messages. Not tried on a real phone yet: send one to an iPhone and one to an Android phone first. A host
of many clients has no phone alerts yet.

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

The fake books and the fake booking system went with their gatekeepers in stage 73 step 9. A
gym's booking-system data comes in through the file source (`packages/booking-system`, the
`outside.*` operations).

## Manual end-to-end check (needs a human)

Stage 6 acceptance criterion 8 needs real Google and Microsoft test accounts, which automated tests
never use. **Status: not yet run; needs a human with test tenants.** Since stage 73 step 8 Google
and Microsoft are calendars only (read only): steps 2 to 7 below shrink to connecting each, picking
its calendar, turning on calendar sync, checking meetings with people in the CRM appear, and a
reconnect after removing the app's access in the account's settings; Gmail, Outlook mail and the
sends are gone. Steps, with a screenshot of
each into `docs/stages/assets/stage-6-manual/`:

1. Give the connections process OAuth clients for test tenants (the calendar settings above) and
   enable Google Calendar and Outlook calendar.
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
