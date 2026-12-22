# ADR 1388: Writes kept on the device until they reach the host

Status: accepted, 2026-12-22 (built as [stage 105](../stages/105-stock-and-stocktakes.md) step 5,
on the owner's order of that day for the first trades customer: stocktaking with poor signal on
site).

## Context

A stocktake is counted in a shed or the back of a van, and a visit is marked done in a basement.
Until now every write a screen made went to the host at once and was lost, with its words, when
the phone had no signal. The client had no place to keep one.

## Decision

1. **An outbox in the typed client** (`createOutbox`, `packages/client`). A screen hands it a
   write; it is stored on the device at once and sent when the host can be reached, oldest first.
   It has no React and no storage of its own: the app gives it somewhere to keep text
   (AsyncStorage on a phone, localStorage in a browser) and the call that sends one write.
2. **Every kept write carries its own id, which the operation takes as its idempotency key.** A
   write sent twice changes nothing. An operation with no such key is not put in an outbox.
3. **The host still judges every write when it arrives.** What is kept is the call's input and
   nothing the host decides. A write the host refuses stays on the device with the host's words
   until the person dismisses it, and is not sent again. Only the host's own judgement is a
   refusal (`isRefusal`: its envelope with a 4xx status, other than one that asks to sign in or
   to wait; an outbox may name more, as the Stock pack does for a tool's refusal). Anything else
   (no signal, an answer cut off, a 5xx, an expired session, a bug) keeps the write to be sent
   again, and the writes behind it wait their turn.
4. **One storage key for each signed-in person and host.** The app names it. Nobody's phone sends
   another person's writes.
5. **Only writes whose order does not change what others may do are kept.** A count of a part is
   kept. Starting and finishing a stocktake are not: they change what a place holds and who else
   may count, so they need the host, and the screen says so.
6. **A screen that keeps writes also keeps the reads it draws them on** (the stocktake as the host
   last answered it), in the same storage, and shows them only when the host could not be reached.
   A refusal is never replaced by the device's copy, and neither is a read still under way or
   the host's answer that there is nothing. The reads are kept under the same person and host as
   the writes, and are emptied when the person signs out.
7. **The device first.** A write is stored before it is shown as kept; one that cannot be stored
   is not kept, and the screen says so.

## Consequences

- The Stock pack's phone screens keep counts this way when the app gives them `kept` (an outbox
  and storage); without it they send each count at once, as before.
- A kept write holds what the person typed, on their device, until it is sent or dismissed. It is
  not encrypted beyond what the device does for an app's own storage.
- A count kept for a long time arrives with the time it was counted on the phone's clock; the
  count tools already clamp that to the stocktake's own span.
- Jobs' on the way, on site and done can use the outbox once each takes an id of its own; they do
  not yet.
- The app sends what waits when a counting screen opens and after each count. Sending when the
  phone regains signal with no screen open is the app's to wire (`outbox.flush()`), and is not
  built.
