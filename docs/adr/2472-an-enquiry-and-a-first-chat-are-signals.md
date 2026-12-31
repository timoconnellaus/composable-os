# ADR 2472: An enquiry and a first chat are signals

Status: accepted, 2026-12-27 ([stage 187](../stages/187-free-class-and-first-weeks.md)). Extends
[ADR 0802](0802-journey-signals-declared-by-shipped-packs-recorded-in-the-write.md) and
[ADR 1370](1370-pipelines-follow-ups-and-campaigns.md).

## Context

A card on a board was made by staff, or by a booking. Somebody who sent the website's form or wrote in the
app was in an inbox, and on no board until staff put them there.

## Decision

1. **Forms declares `forms.enquired`**: answers to a form whose kind is enquiry. A signal may now say which
   choice of a field it is for (`only`), so a survey makes none. Answers kept as spam make none until a
   person says they aren't spam.
2. **The host says `chat.started`** when somebody who hasn't joined writes to the business for the first time.
   It is the host's own signal (`journeys/host-signals.ts`), as no pack holds a chat. What was heard says who,
   and nothing of what they wrote.
3. **A pipeline waits for either as for any signal.** A person has one card on a pipeline, so a form sent
   twice, or a form and then a chat, makes one.
4. **Who is told is the pipeline's "New cards go to"**, which starts as the owner.

## Consequences

- A gym already running keeps its pipelines. The change is in what a new one starts from.
- A member who sends the enquiry form gets a card too: they asked something.
