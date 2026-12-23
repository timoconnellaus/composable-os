# Screen patterns and their slots

The named patterns of [U35](ui-rules.md) and, for each, the slots a pack's **binding** fills. This
file is the agreed list: the owner agrees every pattern, slot and option in it (ADR
[1120](adr/1120-declared-screen-patterns-and-bindings.md)). `pnpm lint` fails when the SDK's
binding types hold a pattern, slot or option this file does not list
(`scripts/check-screen-patterns.mjs`, stage 86 step 11).

- A **pattern** is one shared component, put together from the shared parts (`Queue`, `Library`,
  `RowAction`, `ItemSheet`, `WorkRow`, `WeekCalendar`, `Tick`, `Thumbs`; stage 86 steps 1 and 2).
  It owns the layout, the phone layout, undo, live updates, keyboard and screen-reader behaviour,
  loading and errors.
- A **binding** is a pack's declaration, on one object, of how it fills one pattern's slots
  (`ObjectSpec.bindings`). It is a design decision written as data, reviewed once by the owner.
- **What waits and what is done to it are already declared** on the object: `queue` (the waiting
  states and their order) and `act` (the action in place, the sheet, the expanded sheet), ADR
  1082. A binding does not repeat them. It declares what they leave out: what the screen shows
  and says.
- A **hand-written block** is the escape for a screen no pattern fits (the roster, the program
  builder). It is never the way round a missing slot for a screen that does fit.

## What every slot takes

A slot that shows something takes a **value**, one of:

1. a field of the object (`"description"`);
2. a field one relation away (`"item.location"`), never two;
3. a key of the row a pack's read tool returns (`read: "jobSummary"`, then `"nextVisit"`), for
   anything that is not a field (what is in an order, the next visit);
4. a built-in the pattern computes: `"age"` (since it was made), `"waiting"` (since it entered its
   state), `"stageAge"`, `"oldest"` as an order.

Each value is drawn by its type through the display helpers: a date in words, money as money, a
select by its label in plain text, a person by name, a picture as a picture. A binding never
chooses a format.

A slot that says something takes a **message key** of the pack's message file (stage 86 Part H).

What a screen does comes from the object's `act` (ADR 1082): a tool of the pack with fixed inputs
(`with`), or a state move, each with its undo. Two slots name actions outside `act`: `create` and
a board's `stageSheets`.

A condition (`when`) is `act`'s own (`ActWhen`): each field named equals a value or one of a few.
A field may be a key of the read tool's row, so a rule that needs arithmetic (a quote waiting more
than a week) is worked out by the tool, which returns a word for it. Nothing else.

## What no binding can say

These are refused by the types, and are never added as options:

- a column list, a layout, a width, an order of parts on the screen;
- a colour, a size, a font, an icon per row;
- a formula or an expression;
- "all fields", "the rest", or any default taken from the object's field list;
- a condition beyond the ones above;
- anything a business edits. A binding belongs to a pack; a product changes only its words and
  order.

## The limits

| Limit | Value |
| --- | --- |
| Facts on a queue row | 3 |
| Facts on a board card, a library row, a roll row's fact | 2, 2, 1 |
| Facts on a catalogue tile besides name, price and state | 1 |
| Facts in a record page's header | 3 |
| In-place actions on a row | the first of `act.inPlace` that matches; the rest go under More |
| Filters on a queue | 3 |
| Filters on a calendar | 2 |
| Attention rules in a binding | 2, and one mark shown on a row |
| Tabs on a record page | 5 |
| What a sheet asks | only what its tool takes (ADR 1082); 4 at most |

## The patterns

"Required" slots fail `cos ext check` when empty.

### Queue

For a `work` object. Screen standard: a day's-work screen (D1 to D6).

| Slot | Required | What it holds |
| --- | --- | --- |
| (`queue`) | yes | The object's own: the waiting states, in order, and how they are sorted |
| (`act.inPlace`, `act.sheet`, `act.expanded`) | yes | The object's own: the action on the row for each waiting state, the sheet and what it asks |
| `act.more` | no | Other actions, under More: tools or sheets as `act.sheet` is (added to `act` by step 11) |
| `answers` | yes | Message key for the line over the list: the count and what it means (U34.2). The owner removed this line from the designs on 2026-12-09; the binding still asks for it until the code follows |
| `groups` | no | A message key for a waiting state's heading, where the state's own label will not do |
| `row.title` | yes | A value |
| `row.line` | no | One or two values, joined |
| `row.picture` | no | A picture value; initials when it is a person without one; nothing otherwise |
| `row.facts` | no | Up to three values |
| `row.attention` | no | A condition and a message key; the only coloured thing on the row (U34.8) |
| `mine` | no | The user field "Mine / Everyone" filters by |
| `filters` | no | Up to three select or relation values |
| `create` | no | `"byHand"` (the object's form) or a tool, with a message key |
| `read` | no | The pack's read tool the rows come from |
| `empty` | yes | Message key, the binding's own (U34.6) |
| `density` | yes | `"roomy"` or `"compact"` (U34.5) |

`act.inPlace` is set only where the row shows everything the action will do (U30, amended 2026-12-08). A
waiting state without it opens the item, and the action is on the sheet with what it depends on.

The pattern's (as steps 1 and 2 built them): opening on what waits, the count, the Done filter,
undo by the reverse move, a final move held five seconds, the sheet beside the list, a full-width
button under the row on a phone, refresh on live updates.

### Board

For a `work` object with `stages`. Screen standard: a day's-work screen. Added 2026-12-03.

| Slot | Required | What it holds |
| --- | --- | --- |
| `answers` | yes | As the queue's |
| `columns` | yes | The stage field. Columns are the pipeline's open stages |
| `total` | no | A money or number value summed over each column |
| `card.title` | yes | A value |
| `card.line` | no | One or two values |
| `card.facts` | no | Up to two values |
| `card.who` | no | A user value, shown as initials |
| `card.attention` | no | Up to two conditions with message keys; the first that matches shows |
| `stageSheets` | no | Named for a stage: the tool that enters it and the fields it asks |
| `mine`, `create`, `read`, `empty`, `density` | as the queue | |
| `closed` | yes | Message key for the filter holding won and lost |

The pattern's: the pipeline picker when there is more than one, drag as the move with undo, a
stage's sheet when it needs a fact, counts, one stage at a time on a phone with "Move to".

### Library

For a `library` object. Screen standard: a library and its editor (L1 to L7, E1 to E5).

| Slot | Required | What it holds |
| --- | --- | --- |
| `row.title` | yes | A value |
| `row.line`, `row.picture`, `row.facts` | no | As the queue's; two facts |
| `groupBy` | no | A select or relation value |
| `filters` | yes | The values people choose by, with counts (L1); an empty list says why |
| `usedIn` | yes | The relations that point at it and are shown (L5), or `"nothing"` with a reason |
| `editor.sections` | yes | Sections, each a message key and its fields |
| `editor.leftOut` | yes | Every field in no section, each with why (E1). May be empty |
| `create` | yes | `"byHand"`, a tool, or `"none"` with a reason |
| `empty`, `density` | yes | As the queue's |

The pattern's: search, the list kept while one is open, duplicate, archive in place of delete when
used, the form's fields by the one rule (E2: only an optional field marked, a missed field said
at the field), the unsaved-changes guard.

### Catalogue

For a `sold` object. Screen standard: a library (its editor is the sell editor).

| Slot | Required | What it holds |
| --- | --- | --- |
| `tile.picture` | yes | A picture value |
| `tile.name` | yes | A value |
| `tile.price` | yes | A money value, or the tool key that gives a range |
| `tile.fact` | no | One value (stock left, places left) |
| `filters` | yes | As the library's |
| `usedIn` | yes | As the library's |
| `empty`, `density` | yes | As the queue's |

The pattern's: tiles, draft and on sale from publishing, search, duplicate and archive, and New
and open, which go to the sell editor.

### Calendar with its roll

For a `scheduled` object. Screen standard: a day's-work screen.

| Slot | Required | What it holds |
| --- | --- | --- |
| `entry.title` | yes | A value |
| `entry.line` | no | One or two values |
| `entry.who` | no | A user or person value |
| `entry.fill` | no | Taken and total, as "8 of 12" |
| `entry.attention` | no | A condition and a message key |
| `roll.of` | yes | The log object whose rows are who is coming, and its relation here |
| `roll.person` | yes | The person value on that log |
| `roll.fact` | no | One value |
| `roll.checkIn` | yes | An action of the log's `act` and what undoes it |
| `roll.add` | no | The log's `byHand.on` form, or a tool |
| `filters` | no | Up to two |
| `create`, `empty`, `density` | as the queue | |

The pattern's: the week opening on today, time and length from the object's calendar entry, the
day list on a phone, one-tap check-in with undo, the count of who came.

### Record page

For any object that has a page. Screen standard: a record page (R1 to R5).

| Slot | Required | What it holds |
| --- | --- | --- |
| `header.title` | yes | A value |
| `header.picture` | no | A picture value |
| `header.facts` | no | Up to three values |
| (`act`) | no | The object's own: the common action for each state, and More |
| `tabs` | yes | Up to five, each a message key that reads as a question (U26) and its sections |

A section is one of: `facts` (named fields, edited in place), `rows` (a log object's rows, with a
row as the queue's and an optional action), `lines` (money lines with a total), `text` (one long
text field), `files`. The state in words, what happened and who did it are the pattern's.

### Set-up page

For a slice's settings. Screen standard: a set-up page (S1 to S4, U36).

| Slot | Required | What it holds |
| --- | --- | --- |
| `groups` | yes | Message key and its sentences |
| `sentence` | yes | Message key with the setting in it: "Booking opens {opens} before a class." |
| `sentence.unit` | where a number | Minutes, hours, days, money, a count |
| `sentence.says` | where it affects customers or money | Message key for what will happen (S3) |
| `more` | no | Sentences shown under More |
| `lists` | no | The slice's `setup` objects, each drawn as a plain table |

The pattern's: values picked with their units, never a typed code. The plain table of a set-up
list is the one generic screen, used here by choice (ADR 1081).

### Sell editor

For a `sold` object. Its binding is the object's `editor` declaration of stage 84 (ADR 1040):
sections, rows of its parts, readiness and the real block as its preview. This file does not
restate it. It is reviewed as a binding is.

## Changes to this list

A pattern, slot, option or limit is added or changed only with the owner's agreement, by a dated
line here.

- 2026-12-03: the first list, agreed with the owner in the interview of that day. The board added
  as the eighth pattern.
