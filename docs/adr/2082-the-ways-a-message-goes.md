# ADR 2082: The ways a message goes, and an alert that cannot wait for morning

Status: accepted (owner, 2026-12-25, with the gym app plan). Stage 148. Amends ADRs
[0670](0670-routine-messages-text-and-push-on-the-routine-mail-path.md) and
[0676](0676-quiet-hours-and-urgent-messages.md).

## Context

The gym app plan gives each kind of message three ticks, App, Email and Text, starting with the app and
email. It also says a cancelled class and a place that came free reach the phone at once. ADR 0676 let
an urgent message through quiet hours only when its moment came before they ended, so a class cancelled
at 9:30 pm for the next evening was heard of at 7 am.

## Decision

- **An urgent alert goes at once, whatever the hour.** `urgent` may be said of a kind or of one of its
  messages: Bookings says it of a cancelled class and of a place on the waiting list. **A text keeps
  ADR 0676's rule**: it makes a sound on every phone, where an alert follows what its owner set.
- **Email may be ticked off for an optional kind** (a reminder), kept as `email: false` beside its text
  and push. It is decided for each person, from what the app and the text will do for them: only an
  alert or a text on its way (going now, or waiting for morning) replaces the email. Someone who
  turned app alerts off, has no phone signed in, or whose alert is held or could not be made still gets
  the email. **An alert the phone platform refuses afterwards has no email behind it**: with a text
  ticked the text goes, without one the log says it failed. These are the kinds a person can do
  without, and a business that wants them sure keeps Email ticked. The host refuses it for a kind
  about something booked or paid for: that always goes by email while it is on.
- **A kind with no way left is off.** Settings, Messages shows ticks only; there is no second switch.
- **The app starts ticked, once, for a new business.** When an admin first lets a pack send without
  approval, each of its kinds that has alert words and no choice yet gets the app beside email, where
  alerts are set up and the zone for quiet hours is known. It is part of a person's own change: a
  product's setup still cannot turn sending on (ADR 1160).

## Consequences

- A business already sending keeps what it had, until an admin ticks something.
- Settings, Routine email is now called Messages. Its address stays `/settings/routine-email`.
- Each night's quiet hours still hold confirmations, changes and reminders on the app.
