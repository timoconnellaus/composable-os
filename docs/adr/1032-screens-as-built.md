# ADR 1032: Screens as built: pairing, views and a screen's own choice

Status: accepted, 2026-12-09 (stage 83 step 4). Builds ADR
[1030](1030-live-updates-screens-and-the-live-session.md) decisions 7 and 8 and the owner's
decision of 2026-12-09 (the stage 83 spec's decision 15: the TV keeps its remote), and records what
building them decided that the spec left open. Amends ADR
[0781](0781-a-device-as-a-caller-the-device-audience-and-device-roles.md) rule 4 (its note of this
date) and uses ADR [0780](0780-the-enrolled-device.md)'s credential unchanged. The spec is
[`docs/stages/83-live-session-tv-and-app.md`](../stages/83-live-session-tv-and-app.md).

## Context

ADR 1030 makes a TV an enrolled device of a new use, `screen`, paired by a code it shows, showing
one view a pack declares, set by staff. On 2026-12-09 the owner added that the first gym's coaches
keep running the TV from its remote: choosing the program, paging through it, running the timer.
Left to the build: how a pairing becomes an ADR 0780 device without a second credential path, what
a view's arguments are, how a screen's own choice is kept from reaching a person, and how the
screen hears that what it shows changed.

## Decision

1. **Pairing makes an ordinary device row.** `screen.pairStart` (public, desk origin only) keeps
   a pairing (`core_screen_pairing`, migration 1630): the HMACs of a 6-character code the TV shows
   and of a 256-bit secret the TV keeps in an HttpOnly cookie (`__Host-cos-screen-pairing`), a
   keyed hash of its network address (never the address, and no user agent: stage 23 criterion
   14), and 10 minutes. `screen.pair { code, name }` (`users:manage`, a person only) makes a
   `core_device` row of use `screen` whose enrolment code hash is the pairing secret's own HMAC,
   and marks the pairing. The TV's next `screen.pairPoll` claims that row exactly as `/enrol`'s
   `device.claim` does (the same guard row), so rotation, clones, lapsing, revoking and the notices
   are ADR 0780's, unchanged. Pairings per address are limited (10 in 10 minutes); five wrong codes
   in 10 minutes lock the admin out for 10 minutes (`core_screen_pair_lock`). `device.enrol`
   refuses the `screen` use, `device.claim` refuses a screen's row, and a screen stays a screen
   (migration 1630's trigger: no change of use to or from it).
2. **What a screen shows is on its device row:** `showing_view`, `showing_args` (JSON),
   `showing_by` (a user's id, or the screen's own id when it chose) and `showing_at`.
3. **A view's arguments are its read tool's input.** A pack declares `screenViews: { <name>: {
   label, description?, block, read, selfSelect? } }`; the host parses the arguments with the read
   tool's own input schema and keeps the parse, as canonical JSON. *Deviation from the spec*,
   which listed `args` (zod) on the view: a second schema would have to agree with the tool's
   input, and the tool's is the one the screen's call is checked against anyway.
4. **The device check for a screen** (`devices/caller.ts`): a device of use `screen` reaches
   `device.heartbeat`, `screen.current` and `screen.select`, and a pack tool open to `device`
   only when it is the read of the view the screen shows and the call's input, as canonical JSON,
   equals the arguments it shows. Everything else is `forbidden` (rule `screen_view`), audited as
   the device's, its input not kept. A device holding a role reaches none of the screen calls, and
   a screen none of a role's tools.
5. **A screen's own choice: `selfSelect`, about no one person.** A view may declare
   `selfSelect: true`; the screen may then put it on itself with `screen.select { view, args }`
   (device, `hostInternal`), its arguments parsed and the change announced as `screen.show`'s.
   The contract check (`screenViewIssues` in `@composable-os/sdk`) refuses `selfSelect` on a
   view whose read tool's input or output names a person: a property, at any depth, whose name
   matches `person|people|client|member|customer|contact|patient|user`. `screen.select` refuses
   a view without it (`screen_self_select`) and any `deviceId` but the screen's own
   (`screen_own`). Point 4 holds whichever way the view was chosen.
6. **A view's read tool:** of the declaring pack, open to `device` only, risk `read`, naming a
   permission of the pack that no staff role, grant or restriction holds; no `personApproves`,
   `humanOnly`, record action, `anyStaff`, core permission or lifted limits. Its permission needs
   no device role: the screens showing the view hold it. Only a shipped pack declares views
   (`cos ext check` and install refuse a runtime one, `outside_audience`).
7. **The screen's live topic** is `screen.device=<id>`, not a record's field: `screen.current`
   (device, `live: true`) grants it with `ctx.live.watchScreen` (host code only), and
   `screen.show` and `screen.select` announce it through `ctx.live.relay`.
8. **Staff:** `screen.show { deviceId, view, args }` and `screen.list` need the new core
   permission `screens:control` (admins; grantable). Both are on MCP and the HTTP contract.
9. **The desk origin** serves `/screen` beside `/enrol`, the pairing calls, and a screen's
   calls as a device (`screen.current`, `screen.select`, `x.<pack>.<tool>`).

## Consequences

- Migration 1630 rebuilds `core_device` (SQLite cannot widen a CHECK), as migration 1740 rebuilt
  `core_agent_job`, and remakes its triggers and indexes as 1130 made them.
- The `/screen` page of this step pairs and names what is shown. The views' blocks, the live
  socket on the TV, the remote's keys and Settings → Screens (where an admin types the code; until
  then `screen.pair` is an operation without a screen of its own) are step 5's.
- The core permission namespace `screens` (`screens:upload`, ADR 0961, and now
  `screens:control`) is reserved from pack ids, so step 5's general pack cannot take the id
  `screens` as the spec names it: it needs another id, or a decision.
- A view's arguments may name a person (a staff-chosen client view): erase must clear a screen
  showing an erased person. No shipped view names one yet; step 15 (`programs.client`) brings it.

## Considered

- **A separate screen credential:** a second thing to rotate, revoke and audit. Refused for ADR
  0780's.
- **Pairing by an admin's code typed on the TV** (as `/enrol`): a remote typing 10 characters.
  Refused, as the spec says.
- **Judging "names a person" by a declared flag on the view:** a pack could leave it out. A check
  of the read's own schemas holds whatever the pack says; a view it wrongly refuses drops
  `selfSelect` and is put on the screen by staff.

## Note, 2026-12-09: the TV shell (stage 83 step 6)

The client template's `apps/tv-android` (`cos create --with-tv`) is the screen's shell on an
Android TV or Google TV: a WebView loading the desk origin's `/screen` and holding nothing of its
own but the page's cookies (the pairing cookie, then ADR 0780's credential). What building it
decided:

- **Its identity is `product.ts`'s `tv`** (`ids.android`, `name`, per environment), as the phone
  app's is `mobile.app`. The address is derived, never written: `https://desk.<the environment's
  hostname>/screen` (the desk origin `cos deploy` makes on a custom domain), or `tv.desk` /
  `tv.environments.<name>.desk` when the desk is elsewhere (a client of the shared host,
  `<id>-desk.<domain>`). Gradle cannot read TypeScript, so `cos client generate` writes
  `tv.properties` beside the app (as it writes the phone app's `brand.ts`) and `cos app check`
  refuses one that differs from `product.ts`, the template's `com.example` id, and an environment
  with no desk.
- **The remote reaches the page as DOM key events**, as the first gym's shell does: arrows, OK
  (Enter) and the media keys pass to the focused WebView; Back is held by the shell and sent as
  Escape on release, so the page decides what back means and it never leaves the app from the
  page's top level; holding Back for a second closes the app, and Home is the TV's.
- **A cached last frame instead of a blank page:** the shell keeps a half-size picture of what
  the page showed (10 s after each load, then every 5 minutes, in the app's own storage, never
  backed up) and puts it over the page while it loads or cannot be reached, with a small
  "Reconnecting…" mark on a failure. It is what the TV already showed, so it reveals nothing a
  person in the room could not see.
- **It is sideloaded, never published:** `pnpm tv:build` and `pnpm tv:install` over `adb`; a
  person makes and keeps its release key, and `cos app check` refuses a key in the repository.

## Note, 2026-12-09: step 5 as built

- **The pack is `signage`**, not `screens` (the core namespace, above). Its words stay general
  (ADR 0980); the place in the admin is still called Screens.
- **A view names its block's export** (`screenViews.<key>.export`) as well as the block, and the
  contract gains **`screenPage { block, export }`**: the page a screen draws, declared by at most
  one pack (Signage's `signage-tv`). The app's `/screen` mounts it with every declared view's
  component, collected at build time (`virtual:cos-screen-views`); with no page declared it keeps
  step 4's bare page.
- **A screen's settings** are core (`core_screen_settings`, migration 1631): its home view and
  arguments (checked as `screen.show` checks them), its quiet hours and the slides' interval, set
  by `screen.configure` (`screens:control`) and returned by `screen.list` and `screen.current`.
- **The remote** is the TV page's: the arrows, OK, Back and play map to a view's own keys first,
  then Back goes home. A view moving on (the next block, a timer started) is drawn at once and sent
  with `screen.select` 800 ms after the last press of a run, under the desk's 60 calls a minute.
- **The classes view is Bookings'** (`bookings.classes`), read through the new core operation
  `outside.classes`: the booking-system connection's timetable as last loaded from its file
  (stage 65), never who is booked or places left (decision 17).
- **Slides' pictures** are only the media library's (`/api/media/<id>`) or small `data:` pictures:
  serving the host's media on the desk origin is not built, so a slide's library picture does not
  show on a screen yet (issue #851).
- **A second slot, `over`** (migration 1880): a view that declares `over` (Signage's timer) runs
  over what a screen shows instead of replacing it, read as the showing is, and Back ends it to show
  the view under it again, as the first gym's TV does.
- **A screen offline never undoes staff:** `screen.current` returns a `version`, and the TV sends
  it as `basis` with a choice it made while offline; a basis the host has moved past is refused
  (`screen_moved`) and the TV takes the host's showing.
- **The business's logo** is the brand a screen shows on its home and idle views, from the host,
  as its name and accent are.
- **The class program as level lanes:** Programs' layout reads as lanes (`all`, `levels`, or
  `setup`: everyone has a target and a level differs only in its set-up), an empty `rx` is "no
  target here", and the view fits each block to the screen, splitting it into parts only when it
  cannot be read at the smallest type. Loaded through the operations, never the text shorthand.
- **Considered:** a slide editor through the generic record form. Refused: its HTML would be written
  without the check, so the field is read-only there and the Slides screen writes through the
  pack's checked tools.

## Amended 2026-12-11 (issue #851): a slide's library pictures on a screen

The desk origin still serves no media route. A slide's frame is sandboxed with no same origin, so a
request from it carries none of the screen's cookies (they are `SameSite=Strict` on the desk
origin), and a route there would have to decide who may have a picture with no credential at all.
Instead:

- **`screen.picture`** (core, `audiences: ["device"]`, one of `SCREEN_CORE`): a paired screen asks
  for one picture by its media id and is answered its bytes (base64) and type. Only a live picture
  (`kind` image, not a file, a video or one in the Trash) is answered; anything else is not found.
  It reaches any live picture of the library, as staff do: a screen is the business's own paired
  device, and a picture's id is only known from what the business published to its screens. The
  media store reaches the handler only on a device's call (`OutsideInvocationContext.media`).
- **The TV's page** (`signage-tv`) reads each picture a view's data names (`/api/media/<id>`) once,
  keeps a `data:` copy for as long as the page is open, and hands the copies to the views
  (`ScreenInfo.pictures`).
- **`slideDocument`** checks the slide as it is stored, then puts the copies in place of the host's
  addresses: a copy is never checked against the slide's length, and a refused slide is still drawn
  as its title alone. The slide's policy is unchanged (`img-src <desk origin> data:`).

Considered: signed picture addresses the frame loads from the desk origin (a credential in the
address, revoked with the device, more to keep); a `blob:` copy (an opaque-origin frame may not load
another origin's `blob:` address in browsers that partition them).
