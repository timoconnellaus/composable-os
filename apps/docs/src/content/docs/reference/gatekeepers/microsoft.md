---
title: "microsoft"
description: "Outlook calendars: Microsoft's sign-in and Microsoft Graph's calendar reads, run as a module of the connections process."
editUrl: false
---

Outlook calendars: Microsoft's sign-in and Microsoft Graph's calendar reads, run as a module of the connections process.

|  |  |
| --- | --- |
| Package | `@composable-os/gatekeeper-microsoft` |
| Host module | `microsoft` |
| Deployed as a Worker | no |
| Source | [packages/gatekeeper-microsoft](https://github.com/timoconnellaus/composable-os/tree/main/packages/gatekeeper-microsoft) |

## The contract

The types extension code sees (`packages/gatekeeper-microsoft/src/types.d.ts`):

```ts
// The agent- and host-facing types of the Outlook calendar gatekeeper, served by its `types()`.
// Self-contained: no imports.

/** A calendar of the connected Microsoft 365 account. */
export interface OutlookCalendarInfo {
  /** Graph's calendar id; `default` names the account's own calendar in a link. */
  id: string;
  name: string;
  /** Whether it is the account's own calendar. */
  primary: boolean;
}

/** An event of the bound calendar, its times ISO instants in UTC. */
export interface OutlookCalendarEvent {
  id: string;
  start: string;
  end: string;
  allDay?: true;
  cancelled?: true;
  /** A private or confidential event keeps only its times and this. */
  private?: true;
  subject?: string;
  /** The start of its notes, as Outlook shows them in a list. */
  preview?: string;
  location?: string;
  webLink?: string;
  organizer?: { address: string; name?: string };
  attendees?: { address: string; name?: string }[];
}

/** One Outlook calendar, read only. Every read is an observation the host records. */
export interface OutlookCalendarSession {
  /** The calendars the account has. */
  listCalendars(): Promise<OutlookCalendarInfo[]>;
  /**
   * The events of [start, end) (ISO times), recurring events as their occurrences, in start
   * order; at most `maxResults` (default and most 2,500). The window is at most 366 days.
   */
  listEvents(options: {
    start: string;
    end: string;
    maxResults?: number;
  }): Promise<OutlookCalendarEvent[]>;
  getEvent(eventId: string): Promise<OutlookCalendarEvent>;
}
```
