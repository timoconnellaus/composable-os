# Stage 105: Review on the real screen

Renumbered 2026-12-22 from stage 98, with its ADRs 1320 and 1325 now 1331 and 1332 and its block DI now DJ (migration 1910 keeps its number): the text chat line keeps stage 98, ADRs 1320 to 1329 and block DI. Commits and branch names below keep the numbers they were made under.

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md),
[`packages/ui/README.md`](../../packages/ui/README.md), ADRs
[0402](../adr/0402-staff-and-customers.md) (audiences), [0834](../adr/0834-record-files.md)
(record files) and [1050](../adr/1050-a-record-is-made-by-hand-only-as-its-object-declares.md) (made by hand); the skills `write-extension` and
`add-automations-tools-dashboards`; the plan of the interview that decided this,
[`.kim/plans/2026-12-15-our-own-review-tool-and-element-ids.md`](../../.kim/plans/2026-12-15-our-own-review-tool-and-element-ids.md).
The screens are in `.kim/mockups/platform/review/`.

Status: **spec agreed (2026-12-16)**. The decisions below are the owner's
answers in the interviews of 2026-12-15 and 2026-12-16; he agreed the review mode screens on
2026-12-16. [ADR 1331](../adr/1331-every-element-names-what-it-shows.md) records the names.

## Goal

The owner reviews a running app, web or phone, by pointing at what is wrong and saying so. Each
comment reaches the agent already knowing which screen, part, object, field, record and operation
it is about, with a picture and what was going on, so the fix lands in the right file the first
time. Today a review runs through kim's live review: a pin carries a DOM element and a source line,
and on a screen drawn from metadata that line is the generic form or list, not the field's
definition in a pack.

## What exists today (from the code, 2026-12-16)

- 743 `data-testid` attributes, written by hand for the e2e specs; 248 `data-slot` attributes on
  the shared parts (shadcn's); a few `data-block` (rich text) and `data-name`.
- Most staff screens are drawn from metadata: an object's fields (the record form, the made-by-hand
  New dialog, ADR 1050), a menu place (the slice shell), an operation (a button that calls one).
- The host has operations for everything a person does, an MCP server (`apps/app/src/server/mcp`)
  that exposes them, record files for pictures (ADR 0834), and `onTestEnvironment()`, which is true
  on local development and a staging client.
- The phone app is the client template's Expo app (`templates/client/apps/mobile`), its parts the
  `blocks/native-*` blocks and each pack's native blocks.

## Decided by the owner (2026-12-15)

1. **A pinned element names** its screen (the menu place and the screen's kind), the shared part and
   its variant, the object and field behind it, the record it shows, the pack and block it came
   from, and the operation a button calls.
2. **The names are written automatically** by the shared parts and the metadata-driven screens. A
   name is written by hand only where there is no metadata to write it from.
3. **The names ship in every build**: development, staging and live.
4. **They replace `data-testid`**, so the e2e specs and the review use one name.
5. **Review mode lives inside the app**, not in a page that frames it.
6. **Who**: staff holding the new `review` permission, on local development and staging only.
7. **Comments are records** in a general **Feedback** pack, made and read through operations.
8. **A comment keeps**: its words, the element's names, a picture of the screen with the pin, the
   width and theme, who is signed in and their role, recent console errors and failed requests, and
   the URL.
9. **The agent hears** through an MCP tool that waits for new comments, and through `cos review wait`.
10. **States**: open, seen, working on it, fixed (the agent, saying what changed), done (only the
    owner). Reopening sends a comment back to open. Each comment has a thread of replies.
11. **Web and phone together** in the first version. *Changed 2026-12-16:* the web first, working
    end to end, then the phone (steps 6 and 7, after the gym's review).
12. **Review mode shows** numbered pins with their state on the screen you are on, a side panel of
    every open comment with a link to its screen, and an element's name when hovered, before
    pinning.
13. **On the phone** review mode is turned on from the app's menu; while it is on, a tap pins
    instead of pressing, and shows the element's name and a comment box.
14. **The phone is reviewed** on the owner's Android phone (a development build against the Mac's
    dev server) and in the Android emulator.
15. **Order**: this is built first; the gym's UI review (the weekly class form and the rest) is done
    with it afterwards.

### Added 2026-12-16 (the owner, that day)

16. **Waiting for you.** When the agent needs an answer (a clarifying question), its reply asks, and
    the comment waits for the owner until he replies. It shows as a dot on the pin, a "Waiting for
    you" group at the top of the side panel, the question marked in the thread with the reply box
    ready to answer, and the count on the top bar's Review button (on or off).
17. **`cos review` works as kim does**, with hooks: in Claude Code, new comments and answers reach
    the agent after each tool call, and when it has nothing left to do its Stop hook waits for the
    next one instead of ending the turn. `cos review wait` remains for waiting on purpose (run in
    the background).

## The design in one page

**Names.** Every element that means something carries `data-cos` (web) or `testID` (native, which
React Native writes as `data-testid` on the web and exposes to Android's accessibility tree). Its
value is a short name of the kind `kind:key`:

| Kind | Written by | Example |
| --- | --- | --- |
| `screen` | the slice shell, from the menu place | `screen:classes/weekly-classes` |
| `form` / `dialog` / `list` / `record` | the metadata screens, from the object | `dialog:bookings.series.new` |
| `field` | `Field` and the record form, from the object's field | `field:bookings.series.staffMember` |
| `action` | an operation's button, from the operation | `action:bookings.seriesCreate` |
| `row` | a list row, from its record | `row:bookings.series/ser_8f2` |
| `block` | a pack's block, from its folder | `block:bookings-staff-timetable` |
| `part` | a hand-written screen's own element | `part:timetable.week-switch` |

A comment stores the pinned element's name and its ancestors' (the chain from the screen down), so
`screen:classes/weekly-classes › dialog:bookings.series.new › field:bookings.series.staffMember`
says the fix is in `packs/bookings/index.ts`. The shared part and its variant come from
`data-slot` and `data-variant`, which the parts already write.

**Feedback pack** (general). One object, `feedback.comment`: its words, its state, the element's
chain of names, the URL, the screen's name, width, theme, platform (web or phone), the person and
their role, the console errors and failed requests (the last 20 of each), and the picture (a record
file). Replies are its thread (`feedback.reply`); an agent's reply may **ask** (a question), and a
comment whose last reply asks is **waiting for** the owner until he replies. Operations: add, list
(by state, by screen, waiting), get, move (to a state), reply, and wait (returns the comments added,
moved or answered since a cursor, waiting up to 60 seconds for one). The permission `feedback:review` opens all of them; staff only (ADR 0402). The
host refuses every Feedback operation unless `onTestEnvironment()`.

**Review mode, web.** A Review button in the top bar (the shell's), shown only to a holder of the
permission on a test environment. Turned on: hovering outlines an element and shows its name; a
click opens the comment box at that spot; pins already made on this screen are numbered and
coloured by state; a side panel lists every comment not done, those waiting for you first, then by
screen, each opening its screen with its pin. The Review button's count is the comments waiting for
you. A pin opens its comment: the thread, the state, and the owner's Done and Reopen.
While review mode is on, clicks pin and do not press. (Changed by the owner, 2026-12-16: with review mode on, the pins and the panel show and the page works as usual; holding Option, Alt elsewhere, outlines what is under the pointer and a click pins. On a touch screen a tap pins.)

**Review mode, phone** (steps 6 and 7, later). A Review row in the app's menu, shown under the
same rule. Turned on: a bar across the top with the count of open comments and Turn off; a tap shows
the element's name and the comment box in a sheet; the bar's count opens the list of comments in a
sheet. Its screens are drawn when that work starts.

**The agent.** The MCP server exposes the Feedback operations; `x.feedback.commentWait` is the
waiting tool. `cos review wait|list|show|move|reply|ask` calls the same operations from a terminal,
against the dev server or a staging client. `cos review hooks install` adds two hooks to the
repository's `.claude/settings.json`, as kim installs its own: after each tool call it prints what
is new since the agent last looked (comments, answers, reopened ones), as the hook's added context;
on Stop, while a review is open in this checkout and the agent has comments it has not moved to
fixed, it waits for the next change and hands it back instead of ending. A review is "open" from
`cos review start` until `cos review stop`, so a session that is not reviewing is never held.

## Open question for later (the phone, step 7)

**Who is signed in on the phone app.** The phone app is the member app: a person signs in to it
as a member (a customer session), and the Feedback pack is staff only. The recommendation: on a
test environment, review mode on the phone shows when the member signed in is the Person of a
staff account holding `feedback:review` (the owner's own member login on staging), and the comment
is made as that staff account. The alternative is a separate staff sign-in inside the phone app for
review, which is more to build and to remember.

## Out of scope

- Review on a live client.
- A customer (member) leaving a comment; the Feedback pack is staff only.
- Comparing a screen with an agreed picture (stage 95's check).
- Moving every `data-testid` in one pull request: the specs move over as they are next touched,
  and the lint refuses new ones.

## The screens

Drawn from the shared parts in `.kim/mockups/platform/review/` (kinds from
`docs/screen-standards.md`):

| Screen | Kind | Mockup |
| --- | --- | --- |
| The top bar's Review button, off | part of the shell | `review-off.html` |
| Review on, an element hovered and named | overlay | `review-hover.html` |
| The comment box at a pin | popover | `review-new-comment.html` |
| Pins on a screen and the side panel | overlay and side panel | `review-pins-and-panel.html` |
| A comment, its thread and state | side panel | `review-a-comment.html` |
| The web app at phone width | sheet | `review-phone-width.html` |
| A comment, dark | side panel | `review-a-comment-dark.html` |
| A comment waiting for you: the agent's question, the answer box | side panel | `review-waiting-for-you.html` |

## Acceptance criteria

1. A shared part given a name writes `data-cos` (web) or `testID` (native); `Field`, the record
   form, the made-by-hand dialog, the list and its rows, the record page, an operation's button and
   the slice shell write theirs from metadata with no hand-written name.
2. `pnpm lint` refuses a new `data-testid`, and a pressable element in a custom screen that has no
   name and calls no operation. Playwright's test id attribute is `data-cos`; the existing
   `data-testid` keep working until moved.
3. The Feedback pack passes `cos ext check` and `cos ext test`: each operation, the permission, the
   test-environment refusal, the states (only a person moves a comment to done; the agent may not),
   the picture as a record file, and wait returning within 60 seconds with what changed.
4. On local development, an admin turns review mode on, hovers the weekly class form's Coach field,
   sees `field:bookings.series.staffMember`, pins a comment, and `cos review wait` prints it with
   its chain, picture path, width, theme, role and URL.
5. With `cos review hooks install` and `cos review start`, a Claude Code session is handed a new
   comment after its next tool call, and its Stop hook waits for the next comment; after
   `cos review stop` neither hook does anything.
6. The agent moves a comment to seen, working on it and fixed with a reply; the owner sees the pin's
   colour change and marks it done or reopens it. An agent's reply that asks shows the comment as
   waiting for the owner (the pin's dot, the panel's first group, the top bar's count) until he
   replies, and his reply reaches the agent through the hooks and `cos review wait`.
7. Every screen above is built as its agreed mockup at 1280 and 390 wide, light and dark.
9. (Steps 6 and 7.) The phone: Review in the menu, a tap on a field in the Android emulator, the
   comment, and `cos review wait` prints it with platform `phone`.
8. The docs site has the Feedback pack's pages; CONTEXT.md has **Review mode**, **Element name** and
   the Feedback pack's words.

## Suggested build order

The web first, working end to end (steps 1 to 4), then the gym's review with it, then the phone.

1. ADR 1331 and the names on the web: the shared parts, the metadata screens, the shell, the lint,
   Playwright's attribute.
2. The Feedback pack: object, replies that ask, operations, permission, the test-environment
   refusal, the picture, wait, its MCP exposure.
3. Review mode on the web.
4. `cos review` and its hooks.
5. (The gym's UI review, with steps 1 to 4.)
6. The names on the phone: the native parts and the packs' native blocks.
7. Review mode on the phone, its screens drawn and agreed first, and the Android development
   build against the local dev server (`pnpm dev` and the emulator), documented in CONTRIBUTING.md.

## Status

Spec agreed (2026-12-16). Each build step changes its own line here
(CONTRIBUTING.md, Working in parallel).

- **Step 1** — built — commit 3ecf8a41b; commit afc2ba634; commit 5bc5aeef7 — The names on the web, ADR 1331 (branch `stage-98-names`): `packages/ui/src/lib/cos-name.ts` (`named`, `nameChain`, `screenName`); `screen:` on the slice shell's page region from the menu place (`screen:<slice>/<place>`, a slice's settings `screen:<slice>/settings`, Today `screen:landing/<place>`, a place across `screen:across/<place>`); `form:`, `field:` and `action:record.update` on the record form, `dialog:<object>.new`, `field:` and its `action:` on the made-by-hand dialog; `list:` and `row:` on the table, board, calendar and gallery; `record:` on the record page; `action:<operation>` on a record action; `block:<folder>` on a pack screen (`SCREEN_BLOCKS` from screens-plugin.ts); `scripts/check-test-ids.mjs` refuses a new `data-testid` against a baseline per file. Deviations: Playwright's test id attribute stays `data-testid`, since switching it would break the existing `getByTestId` calls; specs find names with `byName` (`apps/app/e2e/names.ts`) and move over as they are next touched. The lint's second rule (a pressable element in a custom screen with no name and no operation) is left for later: a block's button reaches its operation through the pack's hooks, several calls away, so a check cannot tell which buttons call one without false alarms; it waits for the generated parts to take a name

- **Step 2** — built — commit 19087011f — The Feedback pack (branch stage-98-feedback): `feedback.comment` and `feedback.reply`, seven tools under the restricted `feedback:review` (commentAdd, commentList, commentGet, commentMove, commentDone, replyAdd, commentWait), done only through commentDone (a person's own), waiting for the reviewer from a reply that asks; ADR 1332: `testOnly` tools, reads the host waits on (commentWait, up to 60 seconds), `ctx.caller.actor`. The picture is a record file that belongs to the comment (branch `stage-98-pictures`, migration 1910, ADR 0834 and ADR 1332 amended 2026-12-16): a field of type `file` (`screenshot`, `agentReads: "testEnvironment"`), the reviewer's own upload attached once by `commentAdd`, served to whoever may read the comment, deleted with it; an agent reads it with `file.read` on a test environment only, and `cos review show` and `wait` save it in `.cos/review/pictures/` and print its path

- **Step 3** — built — commit 5deb38fdf; commit 6474e0d92 — Review mode on the web: the shared parts in `packages/ui/src/components/review.tsx` (the mockups in `apps/screens/waiting/feedback/` now draw from them), review mode in `apps/app/src/components/review/` (the Review button beside the bell and Cmd-. or Ctrl-., the outline and element name on hover, a click that pins and does not press, the comment box beside what is pinned, numbered pins by state, the side panel under the top bar or a sheet on a phone, a comment's thread with Reply, Answer, Reopen and Done), the last 20 console errors and failed requests and failed operations (`capture.ts`), and the screenshot with its pin uploaded as the comment's record file (`picture.ts`; ADR 0834 amended 2026-12-16). A comment has a number, its pin's. One end-to-end journey: `apps/app/e2e/review-mode.spec.ts`. Reviewed by a second agent against the mockups at 1280 and 390, light and dark; its findings fixed. Deviations: the parts are listed code-only in `design/parts-checks.json`, agreed as HTML mockups (2026-12-15), not drawn in the design library; Tab from the comment box is not held inside it, and the panel's heading is the side panel's own level

- **Step 4** — built — commit 79e8cc35b — `cos review` and its hooks (branch `stage-98-cos-review`): `cos review start|stop|status|sign-in|sign-out|wait|list|show|move|reply|ask` and `cos review hooks install|uninstall` (`packages/create-composable-os/src/review/`). The calls are the agent's: the CLI is an MCP client of the host's `/mcp` (OAuth registration, the consent page once, PKCE, a 127.0.0.1 redirect) and calls each tool through `call_operation` as the actor `mcp`, so replies are recorded `byAgent` and `commentDone` is refused; no platform change, ADR 1332 amended. The open review, the cursor and the tokens are in `.cos/review/` (ignored by git). The PostToolUse hook hands over what a person changed since the agent last looked; the Stop hook hands back the comments not fixed once, then waits in the background (asyncRewake) and wakes the agent with the next change; both exit in the shell without an open review. Deviation: the Stop hook waits whenever a review is open, not only while comments wait to be fixed, so a comment added or reopened after every one was fixed still reaches the agent. Tested against a fake host, and the connection against the real `/mcp` (`apps/app/test/cos-review.test.ts`); not yet run with a Claude Code session on the dev server, which needs step 3's review mode to make a comment

- **Step 5** — not built — needs: steps 1 to 4 — The gym's UI review

- **Step 6** — not built — needs: step 1 — The names on the phone

- **Step 7** — not built — needs: steps 2 and 6 — Review mode on the phone
