# ADR 2223: A pause moves a contract's end by the days paused

Status: accepted, 2026-12-27 (stage 162; [the spec](../stages/162-members-pause-themselves.md)).
Builds on ADR [2211](2211-a-contract-ends-by-carrying-on-moving-or-stopping.md).

## Decision

1. **When a pause starts, the contract's end moves later by the days asked for**, counted in the
   business's calendar, on a plan that says so. A 3 week pause moves it 21 days, whatever the clocks do.
2. **The end it had is kept on the pause.** Coming back early or making it longer works the new end out
   from that one, so nothing drifts.
3. **What happens at the contract's end moves with it**: a plan that stops, and a price it moves to.
4. Leaving reads the contract's end where it always did (ADR 2212), so a fee for leaving counts the
   payments up to the new one.

## Consequences

- With no set end, how much later is known when the pause is over, whether it started so or was made so.
- A pause asked for and not started has moved nothing. The screen says what the end will be.
- A special reason adds to a contract as any pause does.
