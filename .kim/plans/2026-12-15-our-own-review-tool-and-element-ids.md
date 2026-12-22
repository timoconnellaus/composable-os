# Our own review tool and element ids

## Why
kim's pins give a DOM element and a source line. On our screens that line is usually the generic form or list component, so it doesn't say which object, field, screen or operation the comment is about.

## Decisions
**Element ids**
- A pinned element names: its screen (menu place and kind), the shared part and variant, the object and field, the record, the pack and block, and the operation a button calls.
- Written automatically by the shared parts (web and native) and metadata-driven screens; hand-written only where there's no metadata (lint refuses a custom screen's action without one).
- Shipped in every build.
- They replace `data-testid`: specs move over gradually, lint stops new ones.

**Review mode**
- Inside the app, web and native together in the first version.
- Web: a button in the shell turns it on; hovering shows an element's id; click to pin.
- Native: turn it on from the app's menu; while on, a tap pins instead of pressing and shows the id and a comment box; a bar at the top turns it off.
- Shows numbered pins with their state on the current screen, and a side panel of every open comment, each linking to its screen.
- Local dev and staging, for staff with a new `review` permission.
- Comments are records in a general **Feedback** pack, made and read through operations, so MCP gets them too.
- Each comment keeps: words, element ids, screenshot with the pin, width and theme, who is signed in and their role, recent console errors and failed requests, URL.
- States: open → seen → working on it → fixed (agent, with what changed) → done (only the owner). Reopen sends it back to open. Each pin has a thread.
- The agent hears through an MCP tool that waits for new comments, and `cos review wait`.
- Native is reviewed on the owner's Android phone (dev build against the Mac's dev server) and the Android emulator.

**Order**
Build the ids and review mode first, then do the gym UI review with it. The weekly class decisions (other interview) wait for that review.

## Next
1. Spec: a new stage (ids + Feedback pack + review mode web and native), with an ADR for the ids as a contract.
2. Review mode's screens drawn from the shared parts and agreed before build.
3. Build in worktrees, then the UI review.
