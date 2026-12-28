# ADR 2224: A special reason to pause is asked for and staff say yes

Status: accepted, 2026-12-27 (stage 162; [the spec](../stages/162-members-pause-themselves.md)).
Builds on ADRs [2100](2100-members-files-are-their-own-store.md) and
[2212](2212-leaving-is-a-record-with-one-last-day.md).

## Context

Gyms pause for an injury or a pregnancy outside their usual rules: longer or with no end, often free,
sometimes with a certificate. The reason is about somebody's health.

## Decision

1. **The business keeps one list of reasons**, records of an object the plan's pack names: a name, the
   longest pause or no set end, free or not, and whether proof is needed. It is the same for every plan.
2. **A member asks; staff answer.** The request is a row (`core_subscription_pause_ask`) with the reason,
   what they wrote and a private file as proof. The membership carries on until staff say yes, choosing
   the first and last day. The member can take it back.
3. **It is outside the yearly limit**, and of the plan's rules only money owed still applies.
4. **No set end** is a year at the provider, which takes no pause without one. The host moves it on each
   month until somebody ends it.
5. **Asked for while an ordinary pause runs**, it applies from staff's yes. The days before keep the
   plan's fee and count towards the year; those after are the reason's. Let off the fee once, a pause
   stays free.
6. **Who reads the reason**: the member, whoever pays for them, and staff with `subscriptions:manage`.
   Any other staff read only that it is paused and until when. The audit log leaves it out, and it goes
   when the person is erased, with the photo that proves it, whoever sent it.

## Consequences

- With "special reasons only", the member's button asks instead of pausing, and says what the reasons are.
