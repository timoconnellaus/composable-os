---
title: "Gatekeepers"
sidebar:
  label: "All gatekeepers"
  order: 0
editUrl: false
---

Extension code runs with no network of its own. External access goes only through gatekeepers: Workers that hold the credentials, check every call against a typed contract and put each outbound change through the approval queue where it needs one. An extension asks for a gatekeeper as a host module by name.

| Gatekeeper | Host module | Worker | What it is |
| --- | --- | --- | --- |
| [accounting](/reference/gatekeepers/accounting/) |   |   | The accounting contract every accounting gatekeeper implements: its types, input checks, action descriptions, a fake accounting system and the conformance suite, run as a module of the connections process. |
| [configurator-ui](/reference/gatekeepers/configurator-ui/) |   |   | The authoring API gatekeeper resource-configurator modules import (type-only stubs from cloudflare-os packages/configurator-ui). The upstream sandbox runtime and frame build are not vendored. |
| [doors](/reference/gatekeepers/doors/) |   |   | The business's own doors: the interface a lock company's module fills in, and a made-up company with a clock, run as a module of the connections process. |
| [email](/reference/gatekeepers/email/) | `email` |   | Inbound email: the mailbox rules, the parser and the agent-facing types, run as a module of the connections process (mail arrives through Amazon SES receiving). Vendored from cloudflare-os. |
| [email-send](/reference/gatekeepers/email-send/) | `email-send` |   | Email sending through Amazon SES: the message rules, the SES transport, the calendar file, the agreement copy and the sender configurator, run as a module of the connections process. |
| [google](/reference/gatekeepers/google/) | `google` |   | Google Calendar: Google's OAuth and the Calendar API's reads, run as a module of the connections process. |
| [microsoft](/reference/gatekeepers/microsoft/) | `microsoft` |   | Outlook calendars: Microsoft's sign-in and Microsoft Graph's calendar reads, run as a module of the connections process. |
| [payments](/reference/gatekeepers/payments/) |   |   | Payments through a provider's hosted page: the provider code (Stripe and the fake provider), its routes and guards, run as a module of the connections process. |
| [push](/reference/gatekeepers/push/) |   |   | Alerts to the business's own phone app: the provider interface, the fake provider, and one real provider that reaches both phone platforms, run as a module of the connections process. |
| [text](/reference/gatekeepers/text/) |   |   | Text messages through the business's own text provider account: the provider interface, the fake provider, the webhook route and the words' rules, run as a module of the connections process. |
| [webhook](/reference/gatekeepers/webhook/) | `webhook` |   | Inbound webhooks: verifies each provider's signature and delivers typed events to the event log, as a module of the connections process. |
