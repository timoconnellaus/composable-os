# ADR 2503: A person opens a door, never an AI

Status: accepted, 2026-12-26 (stage 190). Builds on [ADR 2293](2293-the-check-in-tablet-is-the-hosts.md).

## Decision

1. **Four things open a door:** a member in the app (`me.door.open`), a card, fob or code at the door, a
   check-in code held up to the tablet by a door marked for it, and a member of staff (`door.open`).
2. **None is open to an AI**, MCP, an automation or a pack. Neither is anything that gives a key, says who a
   door is for or turns one on. They are never queued: a door that opens after somebody approved it opens
   for nobody.
3. **In the app** the host asks "may they come in" as the button is pressed, for that door. It asks where
   the phone is too, and refuses with "Move closer to the door" when it is further than the door says. A
   phone that is unsure where it is gets that much more room, up to 50 metres. A door with no position isn't offered. The position is used for that one answer: it is in no table, log
   or audit row.
4. **At the tablet** only a code or a card opens a door. A name and a PIN check someone in and open
   nothing. The person is judged as for a door nobody watches.
5. **Staff** need the permission to check people in. It is kept with their name, and is no visit: they may
   be letting in a delivery.

6. **An app says it opens doors** (`mobile.app.doors` in `product.ts`) before it is built to ask where a
   phone is. It asks at the first press, never as it opens.

## Consequences

- A phone can give a false position, so nearness is there to stop a mistake. What keeps people out is who
  may come in.
- With no internet the app opens nothing. A card, a fob or a code does.
