# ADR 2511: One yes for every automatic email

Status: accepted, 2027-01-02 (stage 191). Amends [ADR 0170](0170-automation-run-as-bindings.md) and
[ADR 0590](0590-routine-mail.md).

## Context

An automation may use a connection only after a person says so, one automation and one connection at a time
(ADR 0170). A gym's packs hold 44 automations that send email. A gym that had connected its address, and
had turned on "Send without approval" for every pack, still sent none of them: each waited for a yes on its
own page, and nothing said so. The screens went on promising "Everyone booked is emailed".

And an email about a class that repeats each week was held for approval whenever the class had no last day,
which is most of them: the last day had never been written, so nobody stood behind it, and the class's
times are worked out from it (ADR 0590).

## Decision

1. **`automation.bindConnections`** gives one org connection to several automations in one consent. It is an
   admin's, and a person's only, as giving one is. The person names the automations they were shown, so one
   that arrives in between is not given anything.
2. **Each consent is still recorded on its own automation,** and is withdrawn there by itself. A slot that
   already has a connection is left alone.
3. **It also starts an automation that stopped when its connection was taken away.** Giving one connection
   at a time still doesn't: there, a person resumes it after reading why it stopped.
4. **`routineMail.get` names the automations waiting for an address** (`unconnected`). Settings, Messages and
   Settings, Integrations say how many emails aren't being sent, list them, and ask once.
   One that somebody turned off, or took the connection from, isn't named: that was their answer, and it is
   started again on its own page.
5. **A field nobody ever wrote needs nobody behind it.** Where a copied or worked-out value rests on a field
   that is empty and has no mark, that field counts as a default. One that somebody emptied keeps their
   mark, so an AI that clears a field still has its email held.
6. **Why a class was cancelled, taken from a closure, keeps the closure's mark,** as a class's title keeps
   its series'.

## Consequences

Classes made before this release keep the marks they have: an email about one is held until someone
approves it, or until the class has been. Classes are made 58 days ahead, so this passes by itself.
