# ADR 2080: Alerts to the business's own app: the push gatekeeper and the phones

Status: accepted (owner, 2026-12-25, with the gym app plan). Stage 148 step 1, migration 2280. Takes
the place of ADR 0674, a number stage [30](../stages/30-notifications.md) kept for this and never
used. Builds on ADRs [0670](0670-routine-messages-text-and-push-on-the-routine-mail-path.md),
[0672](0672-the-text-gatekeeper.md), [0455](0455-staff-invites-and-native-sign-in-by-tokens.md) and
[1310](1310-one-target-aws.md).

## Context

Routine messages have had push words, a row for each push and a consent register since stage 30, and
nothing that reaches a phone. Two questions were left open there: who carries the alert, and what the
host keeps about a phone.

## Decision

- **A gatekeeper of our own, `gatekeeper-push`**, a module of the connections process, with one
  provider interface. `direct` calls Apple's and Google's push services with the business's own keys;
  `fake` is for development, tests and staging. `PUSH_PROVIDER` picks one. No relay: a phone
  framework's own service would see every token and every word, and would be one more account to hold.
- **The keys are settings of the connections process only.** They are the business's own, set by a
  person, never in `product.ts`, a screen, the web server or the worker. A host of many clients offers
  no alerts until each client can have its own keys there: none goes on the operator's.
- **Only the host sends.** Its queues have a purpose, `push` for a routine message and `staff-push`
  for a staff notice. A person, an AI, an automation and an extension are refused. The approval policy
  is asked before each one and may stop it: a push is then `denied`, never left for a person, because
  an alert that waited for approval is old news.
- **A phone belongs to a sign-in.** `core_push_device` is one row per device session, deleted with it,
  so signing out, ending a session from another device, erasing and merging need no rule of their own.
  Only the app on that phone registers it (`me.phone.register`, `phone.register` for staff), over a
  call made with that session. The same phone signed in as someone else moves to them.
- **Once per phone.** The gatekeeper marks each phone under the host's key before it calls the
  platform. A phone that was told is skipped on a retry. One whose call was cut off may have been told,
  so it is not tried again. A platform that could not take the alert is tried each minute for ten
  minutes. A token is deleted
  only when the platform says that the app is gone, not for an answer that a wrong setting also gives.
- **Nothing private leaves.** The token is taken in and never given back: not in an answer, the audit,
  an export, a log or an error. Alert words are never logged and leave the row once it settles. The words
  themselves are fixed by the pack, with no slot marked private (ADR 0670), since anyone can read a
  lock screen.

## Considered

- **Tokens encrypted at rest**, as stage 30 proposed. Not done: a token reaches a phone only together
  with the business's keys, which are not in the database.
- **A phone kept on the person rather than the session.** Rejected: a phone someone signed out of would
  go on showing their bookings.

## Consequences

- An app takes alerts only when `product.ts` says so (`mobile.app.alerts`), because the iPhone app's id
  needs the ability switched on at Apple and the Android app needs Google's file. An app already in a
  store needs a new build.
- Migration 2280 adds a table and a column and widens two checks. It is marked breaking: once
  released, a rollback does not cross it.
- Not tried on a real phone. That waits for a business with its own keys.

## Amended 2026-12-26: Programs' alerts (stage 176)

A weekly update due, a coach's reply and a coach's message open the app's Training tab. A reply's alert
says that the coach replied, never what they wrote.
