# ADR 2192: Alerts for a chat

Status: accepted, 2026-12-26 (stage 159). Adds to the phone alerts of stage 148 and amends
[ADR 0621](0621-the-staffed-behaviour-and-the-time-claim.md) and
[ADR 0414](0414-pack-tools-run-as-the-customer.md) (operations only a pack's tool reaches).

## Context

A message is no use if nobody knows it came. But a chat can have 200 people and say forty things in
an evening, and an alert on a locked phone is read by whoever is beside it.

## Decision

1. **The host picks who is told, one person at a time, by asking what their own app would ask:** can
   this person read this message now? The pack may only take people away (whoever muted the chat, or
   wants replies alone). It cannot add one. So a person who was blocked, left, or is a child is told
   nothing.
2. **An alert says the chat's name and who wrote, and never the words.** The words are the host's,
   so there is nothing to approve and nothing a pack can put in one.
3. **They go as every other alert does:** the same phones, quiet hours, retries, log, and the
   person's own off switch. One alert waits for each chat, so the end of quiet hours says once that
   there is something new.
4. **They have their own limit, 50 a person a day.** A busy chat never uses up the alerts a
   cancelled class needs (20 a day).
5. **Each person chooses for each chat:** every message, only replies to them, or none. A muted chat
   still counts what is new.
6. **`automationsToo`.** Telling people is done after the message is saved, by the pack's
   automation. A staff operation that only a pack's tool may reach (`toolOnly`) may now say that a
   step of a pack's automation reaches it too. `circle.tell` and `circle.whoJoins` say so. A person,
   an AI and MCP still find neither.

## Consequences

- At most 500 people are told of one message.
- A private chat's alert is the same kind: "New message from Tess".
- Nothing here was tried on a real phone (stage 148 waits for a gym's keys).

## Considered

- **The words in the alert.** Easier to follow, but anyone near the phone reads them, and a blocked
  or removed message could not be called back.
- **A setting for each kind in Settings, Messages.** The choice belongs to each person and each chat.
