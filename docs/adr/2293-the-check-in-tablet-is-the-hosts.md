# ADR 2293: The check-in tablet is the host's own

Status: accepted, 2026-12-25 (stage 169). Changes
[ADR 0781](0781-a-device-as-a-caller-the-device-audience-and-device-roles.md) (device roles) and
stage [51](../stages/51-kiosk-check-in.md), steps 4 and 6.

## Context

Stage 51 planned a device role declared by Bookings, with tools of its own that find a person, choose
their class and tick it. A visit is now the host's, may have nothing booked, and asks a question only
the host can answer.

## Decision

1. **One device role is the host's own:** `host.checkin`. An admin picks it when enrolling a tablet in
   Settings, Devices. No pack can take its name: `host` is a reserved extension id.
2. **It reaches one operation**, `visit.arrive`, beside every device's heartbeat. The operation finds
   the person ([ADR 0783](0783-a-persons-code-the-rotating-app-code-cards-and-the-pin.md)), asks whether
   they may come in, records the visit and ticks what they have booked, as the host.
3. **It answers with a first name and what they have booked, or "Please see the desk".** It lists
   nobody, and says "Not found" the same way for everyone it does not know.
4. **The desk's own page shows it** (`/desk` on the desk origin). A code is read by the camera where the
   browser can read codes, or by a scanner that types like a keyboard. The desk origin's pages may use
   the camera; no other page may.
5. A tablet stands at the main location until a device has a location of its own. Get in never
   offers a tablet at another.

## Consequences

- Bookings declares no check-in role and no tools for it. The role works with any pack whose records
  book a person.
- Safari on an iPad cannot read codes from the camera by itself. There, people use a scanner or their
  name and PIN.

## Note (2026-12-26): a tablet beside a door (stage 190)

A code or a card held up to the tablet opens the doors marked for it, for a person who may come in. A name and
a PIN open none ([ADR 2503](2503-a-person-opens-a-door-never-an-ai.md)). The tablet's answer says whether the
door opened, never why not.
