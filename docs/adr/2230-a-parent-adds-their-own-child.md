# ADR 2230: A parent adds their own child

Status: accepted, 2026-12-25 ([stage 163](../stages/163-parents-and-children.md), piece 23 of the gym
app plan). Amends ADR [0540](0540-the-family-link.md), where only staff made a family link.

## Decision

1. **A business may let parents add children** (Settings, Ages and families; `family_parents_add`).
   Off where nobody chose. The gym product's setup turns it on for a new gym, never for a running
   one.
2. **Adding makes a new Person**, with the date of birth, and the link to the parent. Only someone
   under 18, by someone who is not a minor, at most 12 children an account and 5 requests a day.
3. **It never links someone already on file.** A live Person with the same first name, last name and
   birthday is a request staff answer: link them, add a new Person, or say no. Until then the parent
   reads "will check and link", and nothing of the person found.
4. **What a parent writes for staff** is kept with the request. People with `people:link` read it on
   the child's page. It is in no class list, export, search or AI answer.
5. **Taking a child off** ends the link at once. While the child holds a plan it is a request, since
   somebody still pays for it.
6. **A child's own sign-in** is an address their parent gives, from the age the business sets
   (`family_sign_in_from`, 13). An address someone else signs in with, or that is on another Person,
   waits for staff. A child signed in sees only their own. **No code is sent to an address on file
   for a child under that age**, on every host that holds dates of birth. Staff often put a parent's
   address on the child's record, so the first time one is refused, the staff who link families are
   told on the child's page to move it to the parent's record. An address is on one live Person at a
   time, so until they do, that parent can't sign in. An account that is there already still can.
7. **Prices are for whoever pays.** `me.family.view` gives a child's plan to each parent linked now,
   and its price and next payment only to the one who pays it.
8. **Every write is a person's**: never the assistant, an MCP client, an automation or extension code.

## Consequences

- "Will check and link" tells a parent that a person with that name and birthday exists. That is the
  owner's choice, over adding the same child twice; the limit of five a day keeps it from being used
  to look people up.
- Staff who link families get a notice for each request, and answer it on the person's page.
