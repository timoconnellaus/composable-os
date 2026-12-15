# @composable-os/gatekeeper-microsoft

Outlook calendars for the host: a staff member connects their Microsoft 365 account, picks one of
its calendars, and its meetings sync onto the timelines of the people and organisations in them.
Read only: nothing is written to the calendar.

Since stage 73 step 8 (ADR 1310 decisions 17, 29 and 36) it is a module of the connections process
(`apps/runner/src/connections/modules/calendar.ts`), not a Worker. The vendored Microsoft 365
gatekeeper (`cos-gatekeeper-microsoft`: Outlook mail, SharePoint and OneDrive, and its calendar) is
deleted with its Durable Objects, configuration and Workers tests; this package is our own small
calendar gatekeeper's provider code, with no Worker imports.

- **Tokens are the connection's, sealed.** The account's tokens are sealed in
  `core_connection_secret` with the connections process's key and opened only there.
- **Expiry.** When Microsoft refuses the refresh token, the connection is marked expired and sync
  stops until its owner reconnects. Microsoft has no per-app revocation of a refresh token, so a
  disconnect forgets the tokens.
- **Private events stay private.** An event marked private or confidential keeps only its times;
  sync leaves it out.

## Exports

| Export | What it is |
| --- | --- |
| `./calendar` | Microsoft's sign-in (authorization code with PKCE, refresh) and Microsoft Graph's calendar reads (calendars, the calendar view of a window, one event; times in UTC), over an injected `fetch`. |
| `./types` | The agent-facing types ([`src/types.d.ts`](src/types.d.ts)), served by the gatekeeper's `types()`. |
| `./configurator/calendar` | The calendar picker (`listCalendars` through the gatekeeper's `configure()`). |

## Settings

| Name | What it is |
| --- | --- |
| `MICROSOFT_CALENDAR_CLIENT_ID` | The host's Entra ID app for calendars. Without it and the secret, Outlook calendars are not offered. |
| `MICROSOFT_CALENDAR_CLIENT_SECRET` | Its secret. Read by the connections process only. |
| `MICROSOFT_CALENDAR_TENANT` | Who may sign in: a tenant id or domain, `organizations`, or `common` (the default: work, school and personal accounts). |

The app's redirect address is `<host>/gatekeeper/microsoft/callback` (on a host of many clients,
under `COS_CALLBACK_HOSTNAME`). The scopes asked for are `offline_access`, `openid`, `email`,
`User.Read` and `Calendars.Read`.

## The resource

`https://outlook.office.com/calendar/<calendarId>`, one calendar; `default` names the account's own
when binding. Its session (`OutlookCalendarSession`) lists calendars, lists the events of a window
(at most 366 days, 2,500 events) and reads one event; each read is an observation.

## Tests

`test/calendar.test.ts` (Node) covers the provider code; the connect flow, sync, expiry and
reconnect run end to end in `apps/runner/test/connections-calendar.test.ts` against a fake
Microsoft (`apps/runner/test/calendar-fakes.ts`).
