# ADR 2162: A part that scrolls the whole tab

Status: accepted, 2026-12-25 (stage 156). Amends [ADR 2010](2010-five-tabs-and-the-parts-packs-put-on-them.md).

## Context

A tab in the member app is a screen that scrolls, with parts one under another. A feed is as long as
the person cares to read. Drawn inside a scrolling screen, every post and photo is kept in memory at
once, and the phone slows down.

## Decision

1. **A part may say it `fills` the tab.** It then draws the scrolling itself, with everything else on
   the tab given to it as `above`: the title, the next booking, the other parts. One for each tab.
2. **`ScreenList` in `native-base` is that scroll:** the phone's own list, which draws only what is
   near the glass, with the same edges, title and pull to refresh as `Screen`.
3. **A card is drawn again only when it changes.** The list hands each card the same objects between
   renders, so a like redraws one post.
4. **What was last read is kept for when there is no signal.** `readKeeping` in the client keeps one
   answer on the phone and gives it back, with since when, if the network fails; the calendar already
   did this (stage 142) and now shares it. A refusal from the host takes it away. Signing out takes
   everything away. Photos are never kept.

## Consequences

- A part that fills goes under the others, whatever its place in the list.
- `TabScreen` replaces `Screen` and `TabParts` on a tab that may have one. A tab with none draws as it
  did.

## Considered

- **A list inside the scrolling screen.** React Native draws all of it, and warns.
- **A tab of its own for the feed.** The plan has five tabs and Home is where people look first.
