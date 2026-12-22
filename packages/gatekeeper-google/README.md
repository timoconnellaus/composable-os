# @composable-os/gatekeeper-google

Google Calendar for the host: a staff member connects their Google account, picks one of its
calendars, and its meetings sync onto the timelines of the people and organisations in them. Read
only: nothing is written to the calendar.

Since stage 73 step 8 (ADR 1310 decisions 17, 29 and 36) it is a module of the connections process
(`apps/runner/src/connections/modules/calendar.ts`), not a Worker. The vendored Google Workspace
gatekeeper (`cos-gatekeeper-google`: Gmail, Drive, Docs, Sheets, Slides, Chat, BigQuery and its
calendar) is deleted with its Durable Objects, configuration and Workers tests; this package is our
own small calendar gatekeeper's provider code, with no Worker imports.

- **Tokens are the connection's, sealed.** The account's tokens are sealed in
  `core_connection_secret` with the connections process's key and opened only there. Web, worker,
  extension code and anyone reading the database never see them.
- **Expiry.** When Google refuses the refresh token (the person removed the app's access), the
  connection is marked expired and sync stops until its owner reconnects.
- **Private events stay private.** An event marked private or confidential keeps only its times;
  sync leaves it out.

## Exports

| Export | What it is |
| --- | --- |
| `./calendar` | Google's OAuth (consent page, code and refresh token calls, revoke) and the Calendar API's reads (calendars, events of a window, one event), over an injected `fetch`. |
| `./types` | The agent-facing types ([`src/types.d.ts`](src/types.d.ts)), served by the gatekeeper's `types()`. |
| `./configurator/calendar` | The calendar picker (`listCalendars` through the gatekeeper's `configure()`). |

## Settings

| Name | What it is |
| --- | --- |
| `GOOGLE_CALENDAR_CLIENT_ID` | The host's Google OAuth client (a "Web application" client) for calendars. Without it and the secret, Google Calendar is not offered. |
| `GOOGLE_CALENDAR_CLIENT_SECRET` | Its secret. Read by the connections process only. |

The client's redirect address is `<host>/gatekeeper/google/callback` (on a host of many clients,
under `COS_CALLBACK_HOSTNAME`). The scopes asked for are `openid`, `email` and
`https://www.googleapis.com/auth/calendar.readonly`.

## The resource

`https://calendar.google.com/calendar/<calendarId>`, one calendar; `primary` names the account's own
when binding. Its session (`GoogleCalendarSession`) lists calendars, lists the events of a window
(at most 366 days, 2,500 events) and reads one event; each read is an observation.

## Tests

`test/calendar.test.ts` (Node) covers the provider code; the connect flow, sync, expiry and
reconnect run end to end in `apps/runner/test/connections-calendar.test.ts` against a fake Google
(`apps/runner/test/calendar-fakes.ts`).
