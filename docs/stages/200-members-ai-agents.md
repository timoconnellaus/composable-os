# Stage 200: Members use their own AI agent

Read first: [`AGENTS.md`](../../AGENTS.md); ADR [2800](../adr/2800-a-member-connects-their-own-ai-agent.md)
(proposed with this spec); ADRs [0402](../adr/0402-staff-and-customers.md) and
[0411](../adr/0411-audiences-on-operations-as-built.md) (who may call what),
[0021](../adr/0021-mcp-surface.md) and [0032](../adr/0032-mcp-sessions-and-approval-mechanics.md)
(MCP for staff), [0419](../adr/0419-native-sessions-and-customer-sign-in.md) and
[0421](../adr/0421-the-client-app-binding-and-customer-sign-in.md) (customer sign-in),
[0540](../adr/0540-the-family-link.md) (parents and children),
[2040](../adr/2040-a-date-of-birth-and-who-is-a-child.md) (dates of birth); stages
[31](31-bookings.md), [48](48-my-account.md) and 164 (late cancel fees, PR #1344,
not merged yet); [`docs/mcp.md`](../mcp.md).

Status: **proposed, 2026-12-26. Not agreed: do not build.** The owner has asked for the idea and has
not read this spec. His choices are at the end.

## Goal

A member asks their own AI agent "book me into the 6 am class on Thursday", and it is booked. The
agent sees the timetable and the member's own bookings, books, and cancels. It can do nothing else.

## What is there today

- `/mcp` and its consent page accept staff accounts only.
- The member operations exist and run as the member, so the host already holds every booking rule:
  `x.bookings.timetable`, `mine`, `book`, `cancel` and `leaveWaitlist`.
- They do more than an agent should have, rightly, because they were made for the business's own app.
  `mine`, `book` and `timetable` take a child's id; `cancel` and `leaveWaitlist` take a booking's id,
  which may be a linked child's; `cancel` with `confirm` needs no preview first; `book` joins a full
  class's waitlist unless told not to. Step 2 narrows each of these for an agent's calls.
- `/mcp` is not served through a business's own website (ADR 0421).

## What is built

### 1. Connecting

The member's account page gets **Connected apps**. It shows the address to copy, the steps for Claude
and ChatGPT, and the apps already connected. The address is `https://<the business's app
address>/member-mcp`. It is served by the host, never by the business's website code.

**Claude**, checked 26 December 2026
([custom connectors](https://claude.com/docs/connectors/custom/remote-mcp)):

1. On a computer, open Claude, then Customize → Connectors.
2. Choose Add, then Add custom connector. Paste the address and choose Continue.
3. Check the name, choose Add, then Connect.
4. Sign in with the code the business emails, read the page and choose Allow.
5. Ask Claude for the timetable. The connector then shows in Claude on the phone too.

Every Claude plan can do this. The free plan allows one custom connector, and on a Team or Enterprise
plan an owner adds it first.

**ChatGPT**, checked the same day
([custom MCP servers](https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-apps-in-chatgpt),
[steps](https://developers.openai.com/apps-sdk/deploy/connect-chatgpt)):

1. In ChatGPT on the web, open Plugins, choose the plus button, then Add custom MCP server.
2. Type a name, paste the address and choose OAuth.
3. Read the warning, choose "I understand and want to continue", then Create as a plugin.
4. Install it, then sign in and choose Allow, as above.
5. Start a new chat and type @ to pick it.

OpenAI's help page offers this to Business, Enterprise and Edu workspaces, on the web only, and an
admin may have to allow or make it. It does not mention the Free, Go, Plus and Pro plans. Until someone has
tried it on those plans, the account page says ChatGPT needs a work plan. A plugin listed in ChatGPT's
own directory may reach the other plans. That is step 7.

### 2. Sign-in and consent

- The member types their email address and the code the business sends to it, as they do on the website.
  This is a check for this one page. It signs nobody in on the host's address, where customers never
  have a session (ADR 0421), and a staff sign-in in the same browser is not read.
- The page is headed with **the business's own name and logo**, not the product's name.
- It says who is asking: the app's name, marked "name not verified" until step 6, and the web address
  the answer is sent to, such as claude.ai. It warns when that is a program on the member's own computer.
- It says what the app may do, as two lines. "See the timetable and your bookings" is always on. "Book
  and cancel for you" is ticked and can be unticked.
- It says what the app can't do: pay, change the account, or see anyone else, children included.
- It says that what the app reads goes to the company that makes it.
- Someone with no date of birth on file is asked for it (`me.birthDate.set`, asked once, ADR 2040).
  Under 18 is told that an adult is needed and nothing is connected.

### 3. The tools

Six, and no others. There is no general "call any operation" tool, no SQL and no code.

| Tool | Runs | Kind |
| --- | --- | --- |
| `timetable` | `x.bookings.timetable`, without the child's id | read |
| `my_bookings` | `x.bookings.mine`, the member's own only | read |
| `book_class` | `x.bookings.book`, for the member only, in person; the waitlist only when asked to. Answers what it spent, until when a cancel is free, and what not turning up costs | write |
| `check_cancel` | `x.bookings.cancel`, and the host never lets it confirm: in time, late and what that costs, or that it can't be cancelled | read |
| `cancel_booking` | `x.bookings.cancel` with the code `check_cancel` gave | write, marked destructive |
| `leave_waitlist` | `x.bookings.leaveWaitlist` | write |

A pack names its tools for members' agents in its own declaration: each input is offered, left out, or
fixed to a value (`waitlist` is offered and starts at no; the child's id, `holderId` and `online` are
left out). `check_cancel` needs only the read permission and is not counted as a cancel. The host
adds the sign-in, limits, cancel check and labels, so another product's pack only declares its tools.
The list for every product is written to a file in the repo that a test compares, as
`open-operations.json` is.

When the host refuses something the agent can't fix (nothing to pay with, an agreement to sign), the
answer says so and gives the address of the page where the member can. Some of these reach a tool as an
error today, so step 2 turns them into an answer.

### 4. Connected apps, and disconnecting

The member's list shows each app's name, the web address it sends people back to, what it may do, when it
was connected and when it was last used. **Disconnect** ends it at once. Staff who may see the person
see the same list on the person's page. Admins can disconnect an app for them.

### 5. Marked as done by their agent

A booking or cancel made this way reads "Booked by Sam, using Claude" on the person's timeline, in the
audit log and in the member's own booking. The app's name is marked "not verified" when it is.

### 6. The switch

Settings has **Members can connect AI agents**. It is off until the business turns it on. Turning it off
refuses the next call from every member's agent and ends every connection. Only a person on the staff
who may change settings can turn it on or off, never an AI.

## Safe defaults

Settled here, each for the reason given.

| Default | Why |
| --- | --- |
| Nothing takes money: no buying, no drop-ins, no plan changes, no card | A wrong payment is the hardest mistake to undo, and both directories limit payments |
| Booking spends a visit with no check first, but always says what it spent and until when a cancel is free | Booking is what the member asked for, and it can be undone for free until that time |
| A cancel is checked first. `check_cancel` gives a code that works once, for that booking, for ten minutes and for the cost it named | The host can't make an agent ask its person, but it can refuse a cancel whose cost was never shown |
| A cancel that now costs more than the check said is refused, and checked again | Nobody loses a pass or pays a fee they were not told about |
| A drop-in paid for on its own is cancelled on the website | Cancelling one starts a refund, which is money |
| Adults only: 18 or over by the date of birth on file, checked on every call | Agreeing to share data with another company is an adult's decision |
| No child's name, booking or id, even for a parent. A call naming one is answered "not found" | The parent can't agree on the child's behalf to where the data goes until that is designed |
| No waitlist unless the member asked for it | A place that frees later spends a pass when the member may have forgotten |
| The date of birth is never given to the agent, and a refusal over age says only "This class is for other ages" | Today's refusal names the person's age, and this answer goes to another company |
| Each connection: 60 calls a minute. Each member, over all their apps: 5 bookings or cancels a minute and 20 a day | Enough for a person, too few to grab places or watch for one all day |
| The business's own booking limits and opening times apply as they do in its app | An agent must not be a way round a rule |
| At most three connected apps a member | Old connections are the ones nobody remembers |
| Off until the business turns it on | A business should know before its members' data goes to an AI company |
| Disconnect, the switch, and closing or disabling the account are checked on every call | A token that still has time left must stop working at once |

## Without signing in

**My pick: no, not in this version. Everyone signs in.** Most businesses already show their timetable to
everyone, so little is at stake. The trouble is limits: calls come from Anthropic's and OpenAI's servers,
not the person's own computer, so many people share a few addresses. One busy person would use up
everyone's allowance, and there is nobody to disconnect. (For the same reason a signed-in member's agent
is counted by its connection and its member, never by address.) If businesses ask, step 8 adds
the timetable alone, only where the business shows it to everyone (ADR 2140), with an allowance of its
own.

## What Claude, ChatGPT and MCP ask for today

Read on 26 December 2026. Pages with no date of their own are marked "undated".

| Rule | Where |
| --- | --- |
| Current MCP version: 2026-07-28. A server publishes who signs people in for it (RFC 9728) and accepts only tokens made for it | [MCP authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) |
| An app should identify itself by a web address it controls (a client metadata document). The older way, registering itself, was deprecated on 28 July 2026 and stays for at least twelve months | [MCP client registration](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration) |
| Claude takes both ways and recommends the first. It needs S256, an exact match of the address, and a 401 naming the metadata | [Claude: authentication](https://claude.com/docs/connectors/building/authentication) (undated) |
| Claude lists MCP sign-in versions up to 2025-11-25, so the older versions must keep working | [Claude: building connectors](https://claude.com/docs/connectors/building) (undated) |
| Claude asks for `offline_access` when the sign-in server offers it, so that people stay signed in | [Claude: authentication](https://claude.com/docs/connectors/building/authentication) (undated) |
| ChatGPT takes both ways and prefers the first. It needs S256 and sends the `resource`. Its fixed return address needs the issuer in every answer (RFC 9207) | [ChatGPT: authentication](https://developers.openai.com/apps-sdk/build/auth) (undated) |
| ChatGPT asks the person before each write by default. Claude lets the person choose always, ask or never for each tool | [ChatGPT](https://developers.openai.com/api/docs/guides/developer-mode), [Claude](https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities) (both undated) |
| Listing in a directory needs a privacy policy and every tool labelled as read or write. ChatGPT's allows selling physical goods only, and needs a verified person or organisation. Claude lists one entry for many addresses only after a longer review | [Claude](https://claude.com/docs/directory/publish.md), [ChatGPT](https://developers.openai.com/apps-sdk/app-submission-guidelines) (both undated) |

What that means here: the first version uses the older way, an app registering itself, as the staff's
`/mcp` does. Both companies still take it. The newer way is step 6, and should be in before July 2027.
Our sign-in library has it, but only switches it on under a Cloudflare setting that a host running on
Node does not have. So the host must fetch each app's document itself, from public addresses only, and
the library must accept that, which may need a change to it.

## The same thing for tradies' customers, later

The sign-in, consent page, connected apps, limits, labels and switch are the platform's, so Tradies
would only add its tools: `my_visits`, `free_times`, `book_visit`, `check_move` and `move_visit`. The
work is in Jobs, which has no operation a customer may call today. Stage 39 plans the customer's side,
and booking or moving a visit themselves is not in it. Jobs would first need the business to say which
types of work a customer may book, and when; the host would then offer free times and move a visit as it
does for one to ones (ADR 2121). A move inside the business's notice period would ask the office
instead. Many of these customers have only a private link to one job and no account. They would make an
account with the emailed code first, because a link that can be forwarded must not connect an agent.
Quotes, variations and invoices stay out, since each is a promise to pay. Size: large, nearly all of it
the customer's side of Jobs, which the website needs anyway.

## Acceptance criteria

1. A member connects Claude with the address and an emailed code, sees the business's own name on the
   consent page, asks for the timetable, books, sees the booking, and cancels it. Tried with the real
   Claude on a test business, and with ChatGPT on a plan that allows it.
2. A staff token is refused at `/member-mcp` and a member's token at `/mcp`. A staff cookie never counts
   on the member's page, and approving there leaves no customer session behind.
3. The tool list is exactly the six. Any other operation by name is refused as unknown.
4. A parent's agent gets no child's name, booking or id from any tool, and can't book for one, cancel
   for one or take one off a waitlist, by its id or otherwise. The same parent still can in the
   business's app.
5. Someone under 18, or with no date of birth, can't connect. A date of birth corrected to under 18
   stops a live connection on its next call.
6. `cancel_booking` is refused without a code, with a used or old code, with another booking's code or
   another member's, and when the cost has gone up since.
7. Nothing an agent can call makes an order, a payment or a refund. A late cancel fee is only ever the
   one `check_cancel` named. A drop-in paid for on its own is refused by `check_cancel` and by
   `cancel_booking`.
8. The 6th booking or cancel in a minute and the 21st in a day are refused with when to try again,
   counted over all the member's apps, also when they arrive at the same moment. Many members calling
   from one address don't use up each other's allowance.
9. After Disconnect, the switch, or the account being closed or disabled, the next call is refused, and
   so is a refresh.
10. The person's timeline, the audit log and the member's booking all name the app.
11. The consent page can't be shown inside another site, can't be answered from one, and shows an app's
    name as plain text whatever is in it.
12. Every tool answers a refusal in the business's words, with the page to go to when there is one. A
    full class is refused, not waited for, unless the agent asked for the waitlist.
13. The Bookings pack holds only its tool declaration: a test pack with a different tool gets the
    sign-in, limits, labels and switch without a change to the platform.

Tests run on a real Postgres. One end-to-end test plays the agent: connect, book, cancel, disconnect.

## Not here

Buying, drop-ins, plans and pauses; one to ones, rooms, weekly bookings; children; what is left on a
membership or pass; online class links; messages; staff's own `/mcp`, which does not change;
practitioners.

## Suggested build order

Sizes: S is one short piece, M is one normal pull request, L is several.

| Step | What | Size | Needs |
| --- | --- | --- | --- |
| 1 | Members' sign-in for agents: its own address and issuer, the emailed code on the consent page, the connection row, a disconnect that works at once, the switch | L | the spec agreed |
| 2 | The six tools, no children, adults only, the cancel code, the limits, the label | L | step 1; PR #1344 merged, for the fee |
| 3 | Mock-ups of the consent page, Connected apps (web and phone) and the setting, agreed by the owner | S | the spec agreed |
| 4 | Those screens built | M | steps 1 and 3 |
| 5 | Tried with the real Claude and ChatGPT; the end-to-end test; the help page, docs and site; one business turns it on for a few weeks | M | steps 2 and 4 |
| 6 | Apps proved by their own web address (client metadata documents) | M | step 5; before July 2027 |
| 7 | Listed in Claude's and ChatGPT's directories: first find out how each lists one app with an address for every business | L | step 5 and the owner's choice 1 |
| 8 | The timetable without signing in | S | step 5, and a business asking |
| 9 | Tradies | L | step 5 and Jobs' customer side |

**The gym's staff start on 9 January, and that comes first. Every step here can wait until after it.**
None of it is needed for that day, and step 1 touches sign-in, which should not change in the days
before. Step 3 is the only one that touches no running code.

## Choices for the owner

1. **List it in ChatGPT's and Claude's directories?** It may be the only way for members on a personal
   ChatGPT plan. It needs the company verified, a longer review at Claude because every business has its
   own address, and some finding out at ChatGPT for the same reason. **My pick: yes, but only after one
   business has used it for a few weeks (step 7). Claude by address comes first.**
2. **Included for every business, or an extra?** **My pick: included.** It costs little to run, since
   the member's own AI plan pays for the AI.

## Status

- **Step 1** — not built — needs: the owner agreeing the spec — Members' sign-in for agents

- **Step 2** — not built — needs: step 1, PR #1344 — The tools and their limits

- **Step 3** — not built — needs: the owner agreeing the spec — Mock-ups

- **Step 4** — not built — needs: step 1, step 3 — The screens

- **Step 5** — not built — needs: step 2, step 4 — Tried for real, documented, one business uses it

- **Step 6** — not built — needs: step 5 — Apps proved by their own web address

- **Step 7** — not built — needs: step 5, the owner's choice 1 — The directories

- **Step 8** — not built — needs: step 5, a business asking — The timetable without signing in

- **Step 9** — not built — needs: step 5, Jobs' customer side — Tradies
