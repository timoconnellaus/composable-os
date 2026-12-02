# ADR 1082: The act depths, the queue and the library, as built

Status: accepted, 2026-12-02. Built in stage 86 step 1 (the foundations,
[spec](../stages/86-slices-and-roles.md) Parts A, F and G). Carries out [ADR 1080](1080-slices-object-roles-and-words-in-files.md)
decisions 1 and 3.

## Context

ADR 1080 decided that an object's role decides its screens and that an item is handled in place,
on a sheet, on an expanded sheet or on its page. It left the declaration, its checks and the
shared parts to the build. The owner agreed the screens in an interview with mockups on
2026-12-02: Today shows each slice's waiting items with their action; the sheet holds one action;
the expanded sheet adds the item's sections and its page link.

## Decision

### 1. An object declares its role, and the check holds it to it

`ObjectSpec.role` is `sold`, `scheduled`, `work`, `library`, `setup` or `log` (`packages/sdk/src/roles.ts`).
`validateManifest` (so `cos ext check` and install) refuses, naming the object and the rule:

- no role;
- `sold` without `sellable` on it or on a `partOf` child;
- `work` without a queue, or whose queue waits on a state that does not exist or is final. A
  work object queues on its `states`, or on its `stages` (stage types such as `open`, or stage
  keys: a deal), or, with neither, on a select named by `queue.field` (a lead's status);
- `library` without a title field; `setup` with a queue;
- `log` with a place or a settings list, with nothing showing it on its parent or the person, or
  with a `byHand` that has no `on`;
- `partOf` that is not a required or read-only relation to an object of the same pack, or a
  `partOf` object with a place;
- `act` naming an unknown tool or move, a sheet field its tool does not take, or a `when` on a
  field or option the object does not have.

`navigation: "settings"` is a warning for one release (`validateManifest` returns `warnings` beside
`issues`; `cos ext check` prints them and does not fail), then refused. A stored manifest with no
role still loads and is read as `setup` (`objectRole`). Sold objects whose stage 84 editor is not
built are listed in `SOLD_WAITING_FOR_EDITOR`, which only shrinks; they keep today's screens.
`packages/core/test/object-roles.test.ts` holds every pack object's role and form in one table.

### 2. `act`: the depths an object is handled at

```ts
act: {
  inPlace: [{ tool: "markPacked", when: { state: "to_pack" } }, { tool: "markSent", when: { kind: "post", state: "packed" }, final: true }],
  sheet: { tool: "markSent", fields: ["tracking"], final: true },
  expanded: { tabs: ["overview", "history"] },
}
```

- An action is a pack tool (its record input named by `record`, else the input named after the object, `<object>Id`) or a
  state `move`. Its `when` matches the record's values; the first that matches is the row's.
- **Undo** (U20): a move with a reverse move is undone by it; a tool names its `undo`. A `final`
  action (or a move the states mark final) is **held** five seconds with "Undo" in a toast and
  the row struck through, then made; undone, it is never sent; a held action is sent at once
  when the page hides.
- The sheet's fields map to the tool's inputs by name or by `input`, as a `byHand.tool` form's do.
- An object with no `act` opens its page: the rare case (U30).

### 3. The shared parts

- **`RowAction`** (`packages/ui`, block `ui-row-action`): one button on a row, optionally split
  with "▾" for the sheet; a refusal shows on the row. The held queue is the page's
  (`heldActions`), so a held action outlives its row.
- **`ItemSheet`** (`packages/ui`, block `ui-item-sheet`): a 420px side sheet on a laptop, a bottom
  sheet on a phone, holding one action's fields and its button. Expanded (⤢), it is two thirds of
  the screen (full screen on a phone), with the item's sections as tabs, the action at the foot and
  "Open <object> page" at the top.
- The parts hold no words of their own: every label comes from the caller's message file.

### 4. The queue and the library, drawn from the role

- **The queue** (a `work` object; Today's slice groups, a slice's home and its list): opens on
  the waiting states, oldest first unless `queue.order` says otherwise, each row with its action
  in place, a count over what waits, the done ones behind a filter. Today shows a slice's first
  three waiting rows, then "N more".
- **The library** (a `library` object, and a `sold` object's catalogue): search, a filter with
  counts for each select, relation and boolean field, thumbnails, duplicate, archive and "Used
  in". **Archive** is a host-kept `archivedAt` the reconciler adds to every library and sold
  object's table (no core migration), set by `record.archive` and cleared by `record.unarchive`;
  `record.list` hides archived records unless asked, so pickers drop them, and customers and the
  public never read them, while a customer keeps their own records and what those point to.
- A `setup` object gets the generic list, in its slice's settings. A `log` gets no tab and no New
  button: it is made where it shows, by its `byHand.on` form ("Add a guest" on an event).

## Consequences

- A new object cannot ship without deciding what it is for.
- Slice steps build designed screens on these parts and declarations; a slice that finds the
  parts or the checks wrong changes them in a shared-part PR first, never in its pack.

## Amended 2026-12-02: the second review

Built in the same step, after ADR 1080's amendment of that day:

- **A sixth role, `scheduled`** (`OBJECT_ROLES`): a class and an appointment. The check asks for
  `calendar` (the field its time is in) and refuses a `queue`. Its list opens on the week
  calendar, on today (the generic list's calendar, asked for through the list's defaults; the
  table is `?vt=table`). The calendar with its roll is a pattern (U35) the coach's hour builds.
  A duty shift stays `work` until the Team step decides it.
- **`heldBy`: a thing a person holds.** A membership and a pass name their relation to the person
  (`heldBy: "person"`). The mark sits on a `log` object, as `partOf` is a mark and not a role:
  the object has no tab and no list of its own, and the check asks that a record tab or panel
  shows it on the person. A held object may declare a `queue` for the ones in trouble (a
  membership past due or unpaid, the soonest to stop first); a product may name it as a slice's
  `home.queue`, so it shows on Today and the slice's home. Each row is named by the person, its
  sheet opens the person's page, and a search hit opens the person at the tab that lists it. A
  queue on any other log is refused.
- **The menu cap is per role.** The product check counts the places of a slice each role's menu
  names (`MAX_MENU_PLACES`, five, besides Home and the settings link), so a slice may hold more
  places than one person sees (Gym holds a coach's My shifts beside the owner's four). The
  sidebar lists five and puts anything over under "More", opened in place: places an addition
  adds, or a pack role that has no menu of its own.
- **Every tick is yours** (the owner's review, pin 3): a day's checklist stays with its group,
  and someone who manages checklists ticks as themselves. The "Ticking as" picker and its reason
  are gone from the screen, and migration 1750 lets the database take a manager's own tick
  (ADR 0651, amended); `checklist.dayTick` still takes `for` until the Team step.

## Amended 2026-12-02: the calendar with its roll, and a queue's own screen (step 2)

Stage 86 step 2 (the coach's hour) builds the `scheduled` role's screen:

- The calendar with its roll (U35) is a pack's designed screen built from the shared parts
  `WeekCalendar`, `WorkRow`, `WorkGroup`, `WorkSummary` and `Tick` (`packages/ui`, blocks
  `ui-week-calendar`, `ui-work-row`, `ui-tick`). Bookings' classes are the worked example
  (`bookings/timetable`, `bookings/classList`).
- A queue's own screen (the Shop's orders to send, `shop/orders`) is built from the `Queue` part,
  `RowAction`, `Thumbs` and `ItemSheet`. Where a slice's home lists a queue and one of its places
  holds a screen of the queue's pack, "See all" and Today's "N more" open that screen.
