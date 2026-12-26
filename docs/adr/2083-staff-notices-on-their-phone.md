# ADR 2083: Staff choose which notices reach their phone

Status: accepted (owner, 2026-12-25, with the gym app plan). Stage 148 step 1. Amends ADR
[0172](0172-notification-delivery.md) (the channels a notice goes by) and stage
[30](../stages/30-notifications.md)'s staff notices.

## Context

Staff notices go to the app, email and Slack by each person's own choice. Stage 30 added push as a
fourth channel, with quiet hours of each person's own.

## Decision

- **A column, Phone, in Settings, Notifications**, for each type of notice, off until the person ticks
  it. It shows only where alerts are set up. It goes to every phone they are signed in on.
- **The business's quiet hours, not one's own.** They hold every staff alert. A second pair of times for
  each person can come when someone asks for it.
- **The words are the type and the notice's title**, never its body. A notice only a person may read
  (ADR 0643) says "You have a new notice".
- **A notice older than twelve hours is not sent**, so a phone does not fill after an outage.
- It uses the claim ledger as email and Slack do, with a state `waiting` while quiet hours last.

## Not here

Counts on Today that a pack works out as the page is drawn (orders to send, faults) are not notices, so
nothing tells a phone about them. One becomes choosable when its pack sends a notice for it.
