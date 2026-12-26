# ADR 2800: A member connects their own AI agent

Status: **proposed, 2026-12-26** ([stage 200](../stages/200-members-ai-agents.md)). Nothing here is in
force until the owner agrees it. Would amend ADRs [0402](0402-staff-and-customers.md) (customers never
reach MCP), [0411](0411-audiences-on-operations-as-built.md) (MCP lists only what staff may call),
[0401](0401-platform-packs-screens.md) and [0421](0421-the-client-app-binding-and-customer-sign-in.md)
(a customer never signs in on the host's address). Builds on ADRs [0021](0021-mcp-surface.md),
[0032](0032-mcp-sessions-and-approval-mechanics.md), [0419](0419-native-sessions-and-customer-sign-in.md)
and [0540](0540-the-family-link.md).

## Context

The owner wants members to use the software with their own AI agents, for example to book a class. ADR
0402 says customers and the public never reach MCP, and ADR 0411 keeps customer-only operations out of
it. Those rules were written for the staff's `/mcp`, which reaches nearly every operation, runs SQL and
code, and queues work for approval. Stages 31, 43 and 49 and ADR 0503 already speak of a member's own AI
client reaching the customer tools, but none was built.

## Decision

1. **A second MCP address, for customers only:** `/member-mcp`. The staff's `/mcp` is unchanged: no
   customer reaches it, and it lists only what staff may call. What ADRs 0402 and 0411 say stays true of
   `/mcp`, the admin UI, Code Mode and `query.sql`.
2. **Its own sign-in.** It has its own issuer with a path of its own, its own metadata addresses, consent
   page, scopes (`member.read`, `member.book`) and a store apart from the staff's. A token names the one
   address it is for, and neither address takes the other's. The path is beside `/mcp`, not under it,
   because the staff's route also answers for everything below it.
3. **Served by the host at the business's app address**, not through its website. Website code is the
   business's own to write, and it must not be able to read an agent's token. It also works for a
   business with no website. The page shows the business's name, whatever the address. ADRs 0401 and 0421
   keep customer cookies off the host's address, and that stays: the consent page checks an emailed code
   for that one consent, holds the answer in a cookie of its own for ten minutes, and makes no customer
   session. It reads no staff cookie. `scripts/check-host-cookies.mjs` gets the new cookie's name.
4. **The call is the customer's.** It takes the outside path as that customer, with audience `customer`:
   the visibility seam, booking windows, holds, ages, agreements and limits all apply, and nothing is
   queued for approval. It is not an `mcp` or `assistant` actor, which are staff's. The origin is
   `surface: "mcp"` with the app's id, name and connection, and that is what "done by their agent" is
   read from.
5. **Less than the customer, never more.** A connection narrows the customer it acts for, in the host:
   - only operations on the **member agent list**. Being open to `customer` is not enough: a shipped
     pack declares each tool, and which inputs are offered, left out or fixed. The generated list is a
     file in the repo, so adding one shows in review. An extension written at run time can't add one;
   - **no family link.** The seam gives the call the customer's own records and no dependant's, on
     reads and writes, by id as well as in lists. Leaving inputs out is not enough, since a booking's id
     may be a child's. The mark is part of the principal and goes with it into a pack tool's own calls,
     and everything that reads the family link asks one shared function, held by a test that lists who
     asks;
   - adults only: 18 on the business's own day, whatever its signing age, read by the host. The date and
     the age are never told to the agent, in a refusal either.
6. **Nothing an agent calls takes or returns money.** The host refuses to start with a listed operation
   of orders, payments or subscriptions, and refuses such a call from inside a listed tool. A record paid
   for by its own order can't be cancelled by an agent, which the host checks before the cancel runs,
   because that starts a refund. A late cancel fee is the one cost allowed, and only through point 7.
7. **A write that gives up what the member holds, or adds a fee, needs the host's own check first.** The
   check gives a code tied to the connection, the record and the cost, for one use within ten minutes.
   The write without it is refused, and refused again if the cost has gone up. Booking spends a visit
   without one: it is what the member asked for, and the answer says what it spent and until when it can
   be undone for free.
8. **The connection row is the authority**, as ADR 0032 decided for staff. It is a customer's row in its
   own table, read on every call with the account's status and the business's switch. Closing, disabling
   or erasing the account ends its connections, and a merge ends the connections of the record that goes.
9. **Limits are per connection and per customer**, the second counted in the database, so connecting
   again or from two apps does not add to it. They come before the operation's own. The count by address
   (ADR 0940) is not used here: every member of one AI company's app calls from the same few addresses.
10. **Apps register themselves at first**, as they do with the staff's `/mcp`, so their name is not
    proved and the consent page says so. Client metadata documents, which MCP prefers since 28 July 2026,
    come next (stage 200 step 6), fetched by the host from public addresses only.
11. **The business turns it on.** Off is the default, and only a person on the staff may change it.
12. **The public gets no MCP address.** The timetable without signing in is a later step with its own
    amendment.

## Why

- Opening `/mcp` to customers would put one missed check between a member and the staff's tools. Two
  addresses with separate tokens mean a mistake in one handler does not open the other.
- `customer` operations include buying, joining, deleting the account and reading a child's records. A
  list an agent may use has to be shorter, and chosen one at a time.
- The app on the other end can't be trusted to ask its person first. ChatGPT asks by default, and Claude
  lets the person turn asking off. So the host keeps to what it can enforce: small tools, a cost shown
  before it is taken, and limits.
- A member who gives an app access has agreed for themselves. They have not agreed for a child.

## Considered

- **One address for staff and customers, told apart by sign-in:** refused, as above.
- **On the business's website:** a nicer address, but the token would pass through website code.
- **An API key the member pastes:** no consent page, no expiry, and it ends up in a chat.
- **A new `agent` audience:** every operation would have to state it, and the call is still the
  customer's. A list on top of `customer` says the same with less.

## Consequences

- A customer principal can now carry "no family link". Many operations outside the seam read the link, so
  this is a good part of step 2's work.
- The business must be told, and tell its members, that what an agent reads goes to the AI company. The
  privacy wording needs that line before a business turns it on.
- An agent can still act on something it misread. The label, the cancel check and Disconnect limit what
  that costs.
- Any pack can offer its customers' tools the same way. Jobs is the next one expected.
