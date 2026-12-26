# ADR 2483: What the business said is kept for people to read

Status: accepted, 2026-12-26 (stage 188; [the spec](../stages/188-tell-members-about-a-change.md)).
Builds on ADR [2480](2480-telling-people-about-a-change-is-a-purpose-of-its-own.md).

## Context

A message is easy to miss. The person who missed it asks at the desk, and staff want to know who has read
it before they send it again.

## Decision

1. **"What's changed" is a section of My account**, on the website and in the phone app, once there is
   something in it: what they were told in the last year, and what everyone was told about hours, rules and
   classes, so that somebody who joined since can read it. Never who else was told, and never anyone
   else's price.
2. **Opened means opened there, signed in.** No picture or link in an email counts anybody. The staff
   screen says that reading the email isn't counted.
3. **Send again goes only to those who haven't opened it**, at most once a day.
4. A pressed phone alert opens the notice it was about.

## What was not chosen

- Counting opened emails. It needs a hidden picture in every message, and mail apps get it wrong.

## Consequences

- "Opened by 20 of 53" is lower than the number who read it.
- Erasing a person removes their rows. A notice's count then has one fewer.
