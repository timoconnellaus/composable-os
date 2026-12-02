# ADR 1082: Times are the business's: the page's zone, and the date and time pickers

Status: accepted, 2026-12-02. From two independent reviews of every staff screen that day (UI rule
U34, test 9: "nothing on the screen is about how the system works: no time zones"). Builds on
ADRs [0167](0167-first-run-setup-wizard.md) (the organisation's time zone),
[0460](0460-time-zones-on-records.md) (a record's own zone) and
[0424](0424-blocks-as-built.md) (blocks and the web base layer), and on issue #577 (one definition
of how money, dates and times read).

## Context

The display helpers (`packages/sdk/src/display.ts`) worded a moment in the zone a call named, and
in the device's when it named none. Most of the staff app named none, so a time was shown as the
machine holding the browser kept it: on the demo gym, whose zone was UTC, a workshop from 1:00 pm
to 4:00 pm read "12:00 am to 3:00 am" on a laptop in Sydney. Where a screen did name the zone, it
then explained itself ("Times are in UTC", "by the end of this day (UTC)"). Dates and times were
entered in the browser's own `dd/mm/yyyy` and `--:--` boxes, in the device's zone, on 26 screens.

## Decision

1. **A page has one zone, the business's, and the helpers read it.** `setDisplayZone(zone)` says
   which zone a page's times are in; `formatClock`, `formatDay`, `formatDayTime`, `dateIn`,
   `todayIn` and the rest use it whenever a call names no zone, and `displayZone()` returns it
   (the device's until a page has said). The staff app says it once, in the signed-in layout,
   from the session (`getSession` returns the organisation's zone), so every screen, block and
   helper is right without being passed anything, and a new screen cannot forget.
2. **A zone a call names still wins:** a record's own zone (an event held elsewhere, ADR 0460), a
   shift's, a located class's.
3. **It is never kept in a Worker.** A host serves many businesses from one isolate ([ADR 0617](0617-module-state-per-client-and-the-creator-checked-video-host.md)),
   so `setDisplayZone` does nothing there (`navigator.userAgent` is `Cloudflare-Workers`), and
   host code names the zone on every call, as it did. It is listed in `scripts/module-state.mjs`.
4. **No zone is said to staff.** No "Times are in …", no "(UTC)", no zone's id. The exceptions
   are the places a zone is chosen (Settings → General, the setup wizard, a record's own zone
   field, the automation zone) and an event held somewhere else, which says the place
   ("Bangkok time") when its clock differs from the business's.
5. **A day and a time are picked, and read in words.** One shared part,
   `date-time-picker` (`packages/ui`, `ui-date-time-picker` in the base layer): `DatePicker`,
   `TimePicker`, `DateTimePicker` ("Wed 2 Dec, 6:00 pm"), `DateRangePicker` (either end open) and
   `DateTimeRangePicker` (a start and an end, with "All day"). A day is pressed on a month; a time
   is pressed from a list or typed as people write one ("6pm", `parseClock`). A moment is given
   to the caller as an ISO instant, worked out in the page's zone (`momentIn`), so no screen
   converts a wall clock itself.
6. **The lint holds both.** `scripts/check-shared-parts.mjs` refuses an `<input>` (or the shared
   `Input`) of type date, time, datetime-local, month or week in a web block or the app.
   `scripts/check-display.mjs` refuses, in screen code: the device's clock (`getHours()`,
   `setDate()` and the rest), the device's zone as where times are shown (`viewerTimeZone()`), a
   day or a time sliced off `toISOString()`, and a zone named to the reader.
7. **The base layer may import the typed client's runtime** (`@composable-os/client`), the one
   package of ours a client app has too, so a shared part words a day as every screen does
   rather than keeping a second set of month names. `blocks/web-base.mjs` allows that import and
   no other of ours.

## Why

- A gym's 6:00 am class is at 6:00 am. Where the owner's laptop is today is not part of it.
- A default that is right is the only rule that holds across 95 files and the next one written.
  Passing a zone to each call had been the rule since issue #577 and most calls did not.
- Module state in the browser is one page's; in a Worker it would be another business's, which is
  why the Worker case is refused in the function itself and not left to the caller.
- The browser's date boxes read as the device's locale wants, cannot say "all day", and differ on
  every platform. The owner's rule is that a primitive is shared and added when missing.

## Consequences

- The zone is read once per navigation with the session (one more settings read).
- A page rendered in the Worker (the first paint) words a time in UTC until the browser draws it;
  almost every time is read by a query in the browser, after the zone is known.
- The generic record form picks a `datetime` field in the business's zone, also on a record with
  a zone of its own (an event held elsewhere): its own screens name its zone, the generic form
  does not yet.
- A whole-day deadline (an order's balance due) is still kept as the end of that day in UTC, so
  east of UTC it passes some hours into the next morning. The screen no longer says "(UTC)"; when
  the deadline is kept is the host's, and unchanged here.
- Native blocks still type a date and a time as text: the picker is a web part. They no longer
  say "Times are in …".
- A client app says its own zone the same way (`setDisplayZone`) once it knows the business's;
  until it does, its times are the device's, as before.
