# ADR 2232: A parent or guardian signs before a child joins

Status: accepted, 2026-12-25 ([stage 163](../stages/163-parents-and-children.md)). Beside ADRs
[0642](0642-acceptances-a-record-nobody-changes-and-who-may-agree-for-whom.md) and
[1900](1900-a-child-asks-a-parent-to-agree.md), which are about a business's own documents.

## Decision

1. **One switch, off everywhere** (`family_parent_signs`), a new gym included. The words and the law
   need a lawyer's reading, and what a parent can sign for a child is different in each state.
   Settings says so beside the switch.
2. **With it on, one check** (`family/signed.ts`), after ages and before agreements: nobody under the
   signing age starts a plan, buys a pass or is booked until a signing stands for them. The refusal
   is the same for the child, their parent, staff and an AI (`guardian_signs`). A class, a room and
   a one to one ask the same, in place, and then carry on. A class booked every week (ADR 2260) is
   not booked by the host until it is signed, and the email says so.
3. **Three ways to sign.** A parent linked to the child signs in their account. A child who joins
   alone, or staff for them, gives a parent's name and email, and the parent signs from the link.
   Staff record one signed on paper. Each keeps the name typed, what they are to the child, the
   sentence as it was read and when.
4. **The link** opens one page and signs once. It holds 256 random bits, kept as a SHA-256 only, and
   stops after two weeks, when it is used and when another is sent. A wrong id, a wrong token and an
   old link are one answer. The business's documents due for the child are agreed to on the same page.
5. **Signing by link links nobody.** The signer gets no account and no sight of the child.
6. **No web address in a name that goes into the email.** The child types the parent's name and the
   address, so either could be made into a link to a stranger. Such a name is refused, the child's
   own name too, and one on file already is left out of the words (`family/names.ts`). A full stop
   inside a word is refused with them: "St. John" needs its space.
7. **Erasing someone who signed by link** finds them by their address: their name and address go from
   the signing and the emails, a link still waiting ends, and the signature stands.

## Consequences

- Who signs from a link is whoever reads that inbox: the address came from the child. This is one of
  the things for the lawyer.
- The business's own documents agreed to from the link keep the name and address they were agreed
  with, as evidence, until the retention period ends (ADR 0642). Erasing the signer does not reach
  them.
- Turning the switch on stops the next booking of every child nobody has signed for, not the
  bookings already made.
