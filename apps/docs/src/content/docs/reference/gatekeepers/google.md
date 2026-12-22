---
title: "google"
description: "Google Calendar: Google's OAuth and the Calendar API's reads, run as a module of the connections process."
editUrl: false
---

Google Calendar: Google's OAuth and the Calendar API's reads, run as a module of the connections process.

|  |  |
| --- | --- |
| Package | `@composable-os/gatekeeper-google` |
| Host module | `google` |
| Deployed as a Worker | no |
| Source | [packages/gatekeeper-google](https://github.com/timoconnellaus/composable-os/tree/main/packages/gatekeeper-google) |

## The contract

The types extension code sees (`packages/gatekeeper-google/src/types.d.ts`):

```ts
// The agent- and host-facing types of the Google calendar gatekeeper, served by its `types()`.
// Self-contained: no imports.

/** A calendar of the connected Google account. */
export interface GoogleCalendarInfo {
  /** Google's calendar id (the account's own calendar's id is its address). */
  id: string;
  name: string;
  /** Whether it is the account's own calendar. */
  primary: boolean;
  timeZone?: string;
  /** The account's role on it: `owner`, `writer`, `reader`. */
  accessRole?: string;
}

/** A date (an all-day event; the end is exclusive) or an instant. */
export type GoogleCalendarTime =
  | { kind: "date"; date: string }
  | { kind: "dateTime"; dateTime: string; timeZone?: string };

/** An event of the bound calendar. A private one keeps only its times and `private: true`. */
export interface GoogleCalendarEvent {
  id: string;
  title: string;
  start: GoogleCalendarTime;
  end: GoogleCalendarTime;
  status: "confirmed" | "tentative" | "cancelled";
  private?: true;
  location?: string;
  /** Only when asked for (`includeDescriptions`). */
  description?: string;
  htmlLink?: string;
  attendees?: { email: string; displayName?: string; organizer?: true }[];
  organizer?: { email: string; displayName?: string };
}

/** One Google calendar, read only. Every read is an observation the host records. */
export interface GoogleCalendarSession {
  /** The calendars the account can read. */
  listCalendars(): Promise<GoogleCalendarInfo[]>;
  /**
   * The events of [timeMin, timeMax) (ISO times), recurring events as their occurrences, in
   * start order; at most `maxResults` (default and most 2,500). The window is at most 366 days.
   */
  listEvents(options: {
    timeMin: string;
    timeMax: string;
    includeDescriptions?: boolean;
    maxResults?: number;
  }): Promise<GoogleCalendarEvent[]>;
  getEvent(eventId: string): Promise<GoogleCalendarEvent>;
}
```
