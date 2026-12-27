# ADR 2081: A text waits until the app's alert was taken or not

Status: accepted (owner, 2026-12-25, with the gym app plan). Stage 148 step 1, migration 2280. Amends
ADR [0670](0670-routine-messages-text-and-push-on-the-routine-mail-path.md) (decision 2, "text only
without the app").

## Context

"Text only without the app" saves a business the price of a text to someone its app reaches. ADR 0670
dropped the text as soon as a push row was ready. A push can still fail after that: the app was deleted,
the phone's owner turned alerts off, the platform was down. That person heard nothing.

## Decision

- With the setting on, a text whose message also has a push is written `waiting`, with the push's row
  in `after_push_id`. Nothing sends it while the push is undecided.
- **Taken by at least one phone**: the text is not sent (`no_channel`, "reached by push"), also when
  another of their phones could not be reached in the ten minutes.
- **Anything else** (no phone left, refused, failed, denied, turned off): the text is asked the one
  question again, `contactDecision`, and goes now, waits for quiet hours, or is dropped with why.
- A person past their twenty alerts in a day gets no text instead: they have heard plenty.
- The minute step sends pushes first and then texts, so the wait is about a minute, and never more than
  the ten minutes a push is retried for.

"Taken" means the phone platform took it. Neither platform says that a phone showed an alert, so a
phone that is off counts as reached. Its email went as well.

## Consequences

- A business with the setting off sends both, as before.
- A text costs at most one more read and one more write.
