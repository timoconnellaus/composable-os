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
| [accounting](/reference/gatekeepers/accounting/) |   |   | The accounting contract every accounting gatekeeper implements: its types, input checks, action descriptions, the shared session, a fake accounting system and the conformance suite. |
| [booking-system](/reference/gatekeepers/booking-system/) |   |   | The read-only booking-system contract every booking-system gatekeeper implements: its types, input checks, the shared session, a fake booking system and the conformance suite. |
| [configurator-ui](/reference/gatekeepers/configurator-ui/) |   |   | The authoring API gatekeeper resource-configurator modules import (type-only stubs from cloudflare-os packages/configurator-ui). The upstream sandbox runtime and frame build are not vendored. |
| [email](/reference/gatekeepers/email/) | `email` |   | Inbound email: the mailbox rules, the parser and the agent-facing types, run as a module of the connections process (mail arrives through Amazon SES receiving). Vendored from cloudflare-os. |
| [email-send](/reference/gatekeepers/email-send/) | `email-send` |   | Email sending through Amazon SES: the message rules, the SES transport, the calendar file, the agreement copy and the sender configurator, run as a module of the connections process. |
| [google](/reference/gatekeepers/google/) | `google` | yes | Gatekeeper Worker for Google Workspace (Gmail, Calendar, Drive, Docs, Sheets, Slides, Chat, BigQuery). Vendored from cloudflare-os. |
| [interface](/reference/gatekeepers/interface/) |   |   | The Cloudflare OS gatekeeper RPC interface (vendored from workshop-shared/src/gatekeeper.ts). |
| [kit](/reference/gatekeepers/kit/) |   |   | Building blocks for gatekeepers: connect-flow, credential, action, observation, and simulation primitives. Vendored from cloudflare-os. Not a deployable Worker. |
| [mcp](/reference/gatekeepers/mcp/) | `mcp` | yes | Gatekeeper Worker that connects any MCP server an admin supplies. Vendored from cloudflare-os. |
| [microsoft](/reference/gatekeepers/microsoft/) | `microsoft` | yes | Gatekeeper Worker for Microsoft 365 (SharePoint and OneDrive, Outlook mail, Outlook Calendar). Vendored from cloudflare-os. |
| [observability](/reference/gatekeepers/observability/) |   |   | The structured Worker logger the vendored gatekeepers log through (a subset of cloudflare-os packages/observability). |
| [payments](/reference/gatekeepers/payments/) |   |   | Payments through a provider's hosted page: the provider code (Stripe and the fake provider), its routes and guards, run as a module of the connections process. |
| [slack](/reference/gatekeepers/slack/) | `slack` | yes | Gatekeeper Worker for Slack (workspaces, conversations and threads). Vendored from cloudflare-os. |
| [slack-post](/reference/gatekeepers/slack-post/) | `slack-post` | yes | Gatekeeper Worker that posts Slack messages and DMs with a bot token, each post an approval-queue action. Shares the Slack app with the vendored read-only Slack gatekeeper. |
| [text](/reference/gatekeepers/text/) |   |   | Text messages through the business's own text provider account: the provider interface, the fake provider, the webhook route and the words' rules, run as a module of the connections process. |
| [webhook](/reference/gatekeepers/webhook/) | `webhook` |   | Inbound webhooks: verifies each provider's signature and delivers typed events to the event log, as a module of the connections process. |
| [websearch](/reference/gatekeepers/websearch/) | `websearch` | yes | Gatekeeper Worker for web search through Workers AI's websearch() and AI Gateway. Vendored from cloudflare-os. |
| [zoominfo](/reference/gatekeepers/zoominfo/) | `zoominfo` | yes | Gatekeeper Worker for ZoomInfo (GTM API: lookup, search, enrich, Copilot, usage). Vendored from cloudflare-os. |
