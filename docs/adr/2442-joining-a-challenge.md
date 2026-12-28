# ADR 2442: Joining a challenge, free or paid

Status: accepted, 2026-12-27 (stage 184). Builds on
[ADR 2041](2041-ages-checked-wherever-someone-books-or-buys.md),
[ADR 2300](2300-one-rule-for-who-can-have-something.md) and
[ADR 2311](2311-a-place-is-held-while-it-is-paid-for-in-the-app.md).

## Decision

1. **Who something is for is asked on the way in, not only at the till.** ADR 2300's rule was asked
   when an order was made. A free challenge has no order, so a record that declares `agesOf` with
   `who: true` has it asked by the host at the same moments as the ages: whoever joins, or whoever
   staff put in. Staff may let somebody past what they were shown, by the same "let them past".
2. **A paid one is a held place** (ADR 2311): fifteen minutes to pay by card in the app, theirs once
   it is paid, let go when it isn't. A phone app that takes no cards says to join at the desk.
3. **The price is what they were shown.** The press sends it, and a changed one is refused.
4. **Leaving gives nothing back, and coming back is free.** What they did still counts. Taking someone
   out, or calling the challenge off, owes them what they paid, which a person approves as for any
   refund. Someone taken out can't join again by themselves. One that is over can't be called off:
   nobody is owed back what they had.
5. **What counts is fixed once someone has joined**, which classes too. The dates, the target, the
   prize and the words can change. When staff put someone's count right, that person reads what was
   added or taken off, and why.
6. **A prize is given by a person, after they look**, once each, written down before it is given so two
   presses give one ([ADR 2443](2443-credit-from-a-packs-tool.md) for credit). A draw is run by hand.
7. **Its group and chat follow who is in it.** Joining puts someone in the group and leaving takes them
   out. The chat is that group's ([ADR 2190](2190-a-groups-people-chat.md)), with its rules: a child's
   parent is there for them, never the child
   ([ADR 2191](2191-a-childs-place-in-a-chat-is-their-parents.md)), and it is closed until the business
   turns chats on. Someone who leaves only the group is not put back; someone taken out of the
   challenge and added again is.
8. **Its program is given by Programs' own tool**, once, and the day it starts from is kept with their
   place. Community reads no assignments: a coach sees only their own clients', and Community's tools,
   which a coach may use, would pass that limit.

## Considered

- **Asking who it is for in the pack's tool.** A record made another way (an import, staff's own list)
  would skip it.
- **Part of the price back when someone leaves.** Every business would want its own rule. Staff can
  give credit.
