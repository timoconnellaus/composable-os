# ADR 0991: The host's built-in mail on a host of many clients

Status: accepted, 2026-11-30 (`feat/fleet-builtin-host-mail`). Builds on ADRs
[0456](0456-the-hosts-sign-in-mail.md) (the sign-in kind),
[0616](0616-secrets-and-addresses-per-client.md) ("Email sending per client") and
[0618](0618-the-operators-commands-for-a-host-of-many-clients.md) (`cos client sender`). No
migration.

## Context
On a host of many clients (a fleet), a new client could email nothing until its admin did four
things in three places, none linked to the next: (1) turn on and connect "Email sending" for the
org (Settings → Integrations), (2) bind a sender `email-send://sender/<address>` on a domain the
operator verified, (3) choose that connection as "The host's mail" (Settings → Users,
`customer.settings` `emailConnectionId`), (4) let the `email.signin` kind apply without review
(`outbound.setAutoApprove`). Found on real staging: confusing, and until all four were done nobody
could sign in by code. The owner decided (2026-11-30) that on a fleet, email for sign-in works with
no admin setup once the operator has verified a sender domain for the client.

## Decision
- **A built-in sender, kept by the host, not a connection anyone made.** When a fleet client has a
  verified sender domain (`cos client sender verify`, the registry's `registry_sender_domains`),
  its host's mail goes from `no-reply@<domain>` (the first verified domain, sorted). The runner
  keeps it in that client's integration host object `con_host_mail`
  (`apps/runner/src/integrations/host-mail.ts`, `IntegrationHost.ensureHostMail`): the email-send
  gatekeeper's account and the sender bound exactly as `connection.bindResource` binds one, so the
  gatekeeper checks the domain against the client's verified ones at bind, send and apply as for
  any sender (ADR 0616). The domain comes only from the client's own environment
  (`COS_SENDER_DOMAINS`), never from a caller. The runtime's `hostMail()` (an optional method of
  the `IntegrationRuntime` port, reached by cos-app over the runner's RPC) makes it or binds the
  sender wanted now, and answers the sender and its resource, or why there is none, or null on a
  single-client deployment. A sender no longer wanted stays bound, so an action waiting for
  approval on it is refused cleanly by the gatekeeper at apply rather than failing on a missing
  facet. Host code asks only while no connection is chosen (`hostMailSenderInUse`); the settings
  screen asks always, to show it.
- **Why not rows the operator writes into the client's database.** The operator's commands touch
  the registry only (ADR 0618); writing a connection and settings into a client's database would
  put the operator into the client's own records and policy, and leave rows that drift from the
  registry when the domain is unverified. Kept by the runner from the client's environment, the
  sender follows the registry by construction.
- **No row in `core_integration_connection`.** So no operation (`connection.*`, `integration.call`),
  no Code Mode call, notification delivery, routine mail, tool, extension or AI can name it: all
  of them resolve a connection by its row. The id `con_host_mail` is never one `newId` makes (a
  ULID), and `customer.settings.update` refuses it as a choice (it cannot resolve). Defence in
  depth: the integration host refuses an ordinary `call` on it from anyone but the system user. A
  person is refused too: a person's outbound action applies at once under every preset, and
  nobody at the client set this address up.
- **Used while no human admin has chosen a connection.** `customerCodeTarget` and
  `signInMailState` take the built-in sender (`hostMailSenderInUse`) and use it only when
  `emailConnectionId` is null. An admin who connects their own address chooses it on Settings →
  Users and it wins; choosing "<address> (set up by your host)" again stores null and comes back.
- **The approval policy: the operator's verified domain stands for the sign-in kind's switch on the
  built-in sender, until a human admin sets it.** Through `con_host_mail` only, and only for the
  queue `callAsHost` opens with purpose `sign-in` (`hostSignInDefault`, set by the integration
  host), a sign-in kind the gatekeeper gave (its fixed templates, word for word, ADR 0456) is
  treated as switched on while its `core_outbound_kind` row has no `updated_by`, that is, while no
  human admin has called `outbound.setAutoApprove` on it either way (migration 0491 and the
  gatekeeper's first sight leave it unset). An admin who turns it off is obeyed, on the built-in
  sender as anywhere; one who turns it on has set it too. The approval policy and the deploy-time
  floor still decide as for any kind: under Cautious, or a floor that reviews automations' outbound
  sends, no code goes and sign-in by code says why. `signInKindApplies` is the one rule, read by the
  gate (`submitOutbound`) and by the readiness (`signInMailState`, which adds `byHost`), and
  `outbound.kinds` shows the kind on, "turned on by your host".
- **Unverify or remove stops it.** At the next registry check (up to `REGISTRY_REFRESH_MS`), the
  client's environment has no domain: `hostMail()` answers "your host has not set up email for
  this business yet (ask your provider)", which sign-in readiness and the settings say, and no
  host mail is sent; the gatekeeper refuses any send or apply through the old sender (it re-reads
  the domains), so an invite that was waiting for approval is refused when approved and nothing
  goes out. Verified again, the host's mail is back with nothing for an admin to do.
- **What goes out at once, and what waits.** Only the sign-in codes (the fixed templates), and only
  under the Balanced policy where the floor allows automations' outbound sends. Everything else
  the host sends from the built-in sender is an ordinary send by the system user and waits for a
  person's approval each time, unless an admin lets that kind apply: staff and practitioner
  invites, and a declined erase request, which the host sends itself on the built-in sender
  (`hostMailCall`) rather than as the staff member who declined it (on an admin's own connection
  it is still sent as that staff member, as before), because its reason is free text.
- **Replies.** `no-reply@` has no inbox. The settings say so ("Nobody can reply to it: it has no
  inbox"); the host's mail sets no Reply-To, as before; the one host email that asked for a reply
  (a declined erase request) says to contact the business instead when it goes from the built-in
  sender (`eraseDeclinedEmail(reason, false)`).
- **The settings say what is true (U9, U17, U18).** On a fleet, Settings → Users' "The host's mail"
  says "Sign-in emails go from no-reply@… (set up by your host). Nobody can reply to it: it has no
  inbox", or, with no domain, "Your host has not set up email for this business yet. Ask your
  provider", never an empty dropdown; it shows "Send from" only when there is another connection
  to choose. The sign-in switch shows "Turned on by your host when it set up this email". Settings →
  Integrations names "Your host's mail" above the org connections, with where to choose an address
  of one's own. A readiness problem on the built-in sender names no deployment setting
  (`APPROVAL_FLOOR`, Settings → Integrations).
- **A single-client deployment is unchanged.** `hostMail()` answers null there (no `COS_CLIENT_ID`),
  so there is no built-in sender, no default, and every screen and rule is as before.

## Why the operator's verification may stand for the switch
- ADR 0456 kept the switch with a human admin because a sign-in code is mail to an address someone
  typed, and loosening approval policy is a human admin's (AGENTS.md). The rule's purpose is that
  no AI, extension or automated path loosens policy. The decision here is still a human's: the
  operator verifying the client's domain, which is a deliberate, per-client act outside the
  product, with the client's agreement that the host sets its email up. Nothing an AI, an extension,
  an MCP client or an operation does can make a built-in sender or set `hostSignInDefault`: the
  first comes only from registry rows the operator writes (`registry-senders`, unreachable from
  Worker code, ADR 0616), the second only from the integration host's own sign-in queue on that
  object.
- What it covers is the narrowest send there is: the host's fixed sign-in templates, one recipient,
  plain text, to the address that asked, from the client's own verified domain. Every other email
  from the built-in sender (an invite, a declined erase request) is an ordinary send and waits for
  review as before.
- **The trade-off, plainly.** A fleet client's sign-in codes now go out without any of its own
  admins having said yes, from the first day. A client admin who wants every code reviewed must
  turn the switch off (after which nobody can sign in by code, since a reviewed code is never sent,
  ADR 0455) or choose Cautious. The client cannot stop its host from setting its email up; only
  from sending codes through it without review. The alternative, one obvious step on the card,
  was rejected by the owner's decision that sign-in must work from day one with no admin setup;
  the first admin signs in by the setup link (ADR 0618) and needs no mail, but every later staff
  member and every customer does.

## Proof
`packages/core/test/host-mail.test.ts` (the rule `signInKindApplies`; the gate applying a sign-in
code at once only with the flag, only for the sign-in kind as the gatekeeper marked it, obeying an
admin's off, still under Cautious and the floor; where the host's mail goes from; readiness and its
words; `customer.settings.get`'s `hostMail`; `outbound.kinds`'s `byHost`; the id refused as a
choice; no runner round trip while a connection is chosen) and
`apps/runner/test-two-clients/host-mail.test.ts` (through the real integration host and the real
email-send gatekeeper on a fleet: a client with only `cos client sender add` and `verify` sends a
customer's code at once from `no-reply@` its domain with no Reply-To; the same words over the
ordinary call wait; a person, assistant, MCP or automation caller is refused; an invite waits and
is sent once approved; a declined erase request waits for approval as the system's send, then goes
from `no-reply@` asking for no reply; an admin's own connection wins, a code through it waits
(never the host's default), and null comes back; an admin's off stops codes; each client's is its
own; none on a single-client deployment; unverified, no sender, the words a client can act on,
nothing sent, and an invite that was waiting refused at approval by the gatekeeper with nothing
sent; verified again, back).

## Consequences
- `cos client sender verify` is now the whole set-up of a fleet client's sign-in mail; the fleet
  staging check's step 4 asserts the client's settings show `no-reply@<domain>` once verified and
  nothing once unverified (a real send needs a domain onboarded to Email Sending, which the check
  does not have).
- Which verified domain is used when a client has several is the first sorted; a choice of address
  or local part is not offered. A client wanting a reply-able address connects one of its own.
- Not built: an e2e of the fleet path (the e2e harness runs one client); the two-client suites
  stand for it.
