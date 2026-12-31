# Design rules

What every mockup is compared with before anyone is shown it, together with every correction in
[`corrections/`](corrections). A correction is a mistake the owner or a reviewer found in any
screen, drawn or built: both kinds go on the list the same day (ADR 2910). The rules were agreed with the owner on 2026-12-23, after three
corrections were lost between one agent's mockup and the next.

- `kim corrections` prints these rules and the whole list as they stand on `main`.
- `kim compare .kim/mockups/<page>.html` says what still needs an answer and how to give it. The
  answers are kept in `.kim/compared`, beside the mockup. `kim record` and the owner's review
  screen hold back a mockup without them.
- How a screen is built and worded is in [`docs/ui-rules.md`](../../docs/ui-rules.md) and
  [`docs/screen-standards.md`](../../docs/screen-standards.md). Those rules hold too, and the
  numbers below (U4) are theirs.

In a correction, `done` means every current mockup and every built screen follows it; where a screen
isn't built yet, `where` says so. `open` means at least one doesn't, and `where` says which.
`not checked` means nobody has looked yet. This repo is public: write a correction without a
customer's name, a person's name or anyone's words.

## 1. Never lose a correction

Every correction the owner gives on a mockup goes on the list the same day, with the product, what
was wrong, what holds for every design from then on, and where it stands (`kim correction add`).
Merge it to `main` that day, on its own if need be: other agents see it only from there.

Compare every new or redrawn mockup with the whole list, including corrections made on another
product or given to another agent. If a design departs from something already agreed, say so before
showing it.

## 2. Draw the whole job

Start the walk-through before anything has been entered and go through to the finished result. Show what comes just before the
screen and just after it.

Cover what else the change affects: other jobs, other people, the schedule. Show what happens when
the answer is no or two things clash, and who can override it. For every status or setting on a
screen, show where it is set.

## 3. Don't lock businesses in

Design for every business of that kind, not for one customer. Before asking the owner or inventing
something, look at how two or three established products do it. Use the standard way unless there is
a reason not to, and write the reason down.

Ship good defaults that each business can change (U22). Ask the owner only about real product
choices, never about how the trade works. An idea that several products share is built once for all
of them.

## 4. Keep actions where people are

Put Add, Rename and the like at the spot the person is looking at (U4, U30). Take few taps, and
work on a phone, where there is no hover (U10). Similar actions work the same way (U21). The layout
shows what something does, so no words on the screen explain it.

## Taste

What the owner likes. A comparison doesn't ask about these.

- Icons rather than words in the command palette.
- No social network icons.
