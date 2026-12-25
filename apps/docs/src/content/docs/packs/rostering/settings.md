---
title: "Rostering: settings"
sidebar:
  label: "Settings"
  order: 6
editUrl: false
---

Settings are typed, edited in Settings → Extensions. They are about the place `team` of the menu. A setting that is a person's to change waits for a person when anyone else changes it.

| Setting | Type | Label | Default | Limits | Description |
| --- | --- | --- | --- | --- | --- |
| `offerCutoffMinutes` | `number` | Offers close (minutes before a shift) | `60` | min 0; max 1440; a person's to change | A shift can be offered and taken in the app until this many minutes before it starts; then its offer lapses and whoever rosters reassigns it. |
| `uncoveredDays` | `number` | Warn about shifts with nobody on them (days ahead) | `14` | min 1; max 62; a person's to change | Whoever rosters hears of shifts with nobody on them this many days ahead, every morning and at once when one becomes uncovered. |
| `dutyHorizonDays` | `number` | Duty shifts are made (days ahead) | `56` | min 7; max 120; a person's to change | How far ahead each duty series' shifts are made: 56 days is eight weeks. |
| `payPeriod` | `select` | Pay period | `"fortnightly"` | one of weekly, fortnightly, monthly; a person's to change | How long each pay period is. Totals are made per period, for payroll. |
| `payPeriodStart` | `text` | A pay period starts on (weekly or fortnightly) |   | a person's to change | The date one pay period starts, YYYY-MM-DD (it fixes the weekday). Until it is set, nothing is totalled. |
| `payPeriodDay` | `number` | A monthly pay period starts on day | `1` | min 1; max 28; a person's to change | The day of the month each monthly pay period starts, 1 to 28. |
| `recordsTime` | `boolean` | Staff record the time they work | `false` | a person's to change | Staff start and finish their time in the app, or enter it afterwards, and whoever rosters approves what differs from the roster. Off: nobody records time. |
| `matchMinutes` | `number` | Time that matches the roster (minutes either way) | `5` | min 0; max 30; a person's to change | Recorded time that starts and finishes within this many minutes of its shift is approved on its own; the rest waits for whoever rosters. Exact minutes are always kept. |
| `enterDays` | `number` | Time can be entered afterwards (days back) | `14` | min 0; max 62; a person's to change | How many days back staff may enter time they forgot to record. Earlier time is entered for them by whoever rosters. |
| `finishMissingHours` | `number` | A finish is missing (hours after the shift ends) | `4` | min 1; max 24; a person's to change | Time started on a shift and not finished this many hours after the shift ends (14 hours after it started, with no shift) is marked as missing its finish, and the person is asked to enter it. No finish is ever made up. |
| `recordedFrom` | `text` | Pay counts recorded hours from |   | a person's to change | From this date (YYYY-MM-DD), staff paid by the hour are paid from the hours they recorded and had approved; a shift with nothing recorded counts its rostered time and is flagged for review. Leave it empty to pay from the roster. It must be after the last locked pay period ends. |
| `certificateRule` | `select` | When a certificate is out of date | `"warn"` | one of warn, block; a person's to change | What happens when someone without a certificate they need is put on work that needs it. Work they already have stays theirs, and is listed so you can find a stand-in. |
| `certificateRemindFirst` | `number` | First reminder (days before a certificate ends) | `60` | min 1; max 365; a person's to change | Its holder and whoever rosters are reminded this many days before it ends. |
| `certificateRemindLast` | `number` | Last reminder (days before a certificate ends) | `14` | min 1; max 365; a person's to change | They are reminded again this many days before it ends. |
