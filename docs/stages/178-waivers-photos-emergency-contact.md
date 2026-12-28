# Stage 178: Waivers, photos and emergency contact

Read first: [`AGENTS.md`](../../AGENTS.md); stage [44](44-agreements.md) and ADRs
[0640](../adr/0640-agreement-documents-versions-nobody-changes-published-by-a-person.md) to 0644 (agreements), stage
[163](163-parents-and-children.md) (parents and children), stage
[168](168-more-than-one-location.md) (locations), stage [169](169-getting-in.md) (getting in), stage
[56](56-client-notes.md) (note kinds); code: `packages/core/src/agreements/`, `packages/core/src/care/`.

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A waiver lasts as long as the gym says, holds extra words where a location needs them, and can be
signed from a link before a guest arrives. The gym knows who does not want photos taken, whom to
call in an emergency, and what a coach needs to know about a child in their class.

## What a business can do

1. **Say how long a waiver lasts**: for ever, or so many months. The person is emailed before it runs
   out and sees it in their account. Once it has, they are asked to sign before they book or get in.
2. **Say who signs**: members, casual visitors, guests, people who only watch. Children's parents sign
   for them. When it is asked (before booking, or before getting in) is where the document is attached.
3. **Send a signing link** to a guest or somebody who comes to watch. They need no account. The desk
   sees it on the person and on the class list.
4. **Add words for a location** to a waiver, signed together with it, each with its own version. A
   document of its own can also be for some locations only.
5. **Ask for a witness**: staff sign as the witness, and nobody who signs from then on gets in before
   they do.
6. **Ask about photos**: "Photos in the gym's app" and "Photos in ads and social media", each yes or
   no, never part of the waiver.
7. **Ask for an emergency contact**: needed, asked or off.
8. **Write down an accident or a near miss** from the person or the class, with who, when and where
   filled in, and put the person on hold from the same place.

## What a member sees

In Account: **Photos** (a section for each person, two questions, changed any time) and **In an
emergency** (name, relation, phone; for a child also allergies, medicine and who can collect them).
A waiver about to run out says so: "Your waiver runs out on 4 May. Sign it now."

## Rules

- **The host decides.** What is due is still answered in one place (`agreementsDue`); every screen,
  tool and door asks there.
- **A waiver runs out at the end of its last day** in the business's zone. Months count forward and
  stop at the end of a shorter month: signed on 29 February for 12 months, it ends on 28 February.
- **Changing how long a waiver lasts holds for signatures from then on.** What somebody signed is
  never changed. Changing the words asks everyone again only when the business publishes the version
  as "everyone agrees again".
- **Not answered is never a yes.** Staff see "Not asked yet", and the class list shows a crossed-out
  camera only for a no.
- **A child's photos, contact and care details are their parent's to give.** A child with a sign-in of
  their own reads them and changes none.
- **Care details and the contact are read one person at a time**, by the parent, staff who may see
  the person, or the staff member of a class the person is on. Every read is recorded. No AI, automation or
  pack reads their words.
- **A gym already running keeps what it has**: its waivers last for ever and ask everyone, and nobody
  is asked about photos or a contact until it turns that on.

## Settings

Settings, Waivers and photos.

| Setting | Choices | Starts as (new gyms) |
| --- | --- | --- |
| Lasts, for each waiver | For ever, or 1 to 120 months | 12 months |
| Who signs, for each waiver | Members, visitors, guests, people who only watch | Members, visitors and guests |
| Witness, for each waiver | Off, staff | Off |
| Extra words by location | Off, on | Off, until a lawyer has read it |
| Photo questions | Ask, off | Ask |
| Emergency contact | Needed, asked, off | Asked |
| Accident note | Which kind of note | Accident or near miss |

## Not here

Writing legal words for a gym. Checking children's collection by code.

**Waits for a lawyer.** Words by state (Extra words by location is off, and its line says to ask a
lawyer first) and a parent signing for a child (stage 163's switch, which stays off).

## Acceptance criteria

- A waiver signed on 29 February for 12 months ends on the last day of February.
- Changing the words asks everyone again only when the gym says it matters.
- A guest signs from their link before they arrive, and the desk sees it.
- Turning photos to no takes effect on the class list at once.
- A door code comes only once the waiver is signed, and witnessed where the gym asks for that.
- A document for one location is asked of its members and of nobody else.
- A parent changes a child's photo answers at any time; each change is kept with its date.
- A parent who gives allergies for a child has them read only by the staff of a class the child is on
  and by staff who may see the child, and each read is recorded.

## Suggested build order

1. The host: how long, who, locations, witness, links, photos, contact and care.
2. Settings, the person's page and the class list.
3. The member app and the website.

## Status

- **Step 1** — built — PR #1382 — The host: how long, who signs, locations, witness, guest links, photos,
  contact and care details; migration 2580, ADRs 2380 to 2383

- **Step 2** — built — PR #1382 — Settings (Waivers and photos), the person's page, the class list, writing
  down an accident; a new gym's starting values and the demo gym's answers

- **Step 3** — built — PR #1382 — Photos and emergencies in the account on the web and in the app, a waiver
  about to run out, the page a guest signs on

### Changes from the brief

- The witness signs on their own signed-in screen, not on the tablet: the tablet knows only who is
  signing (ADR 2380).
- A coach's account opens a contact or care details on the day of the class only. On the person's page a
  child's care details need `agreements:health`; whom to call does not.
- Asking for a witness holds for signatures from then on.
- With a contact needed, booking says to add it in Account. The booking screens have no form for it.
- An adult who comes with a young child (stage 167) and a yes to a waitlist offer are asked for a
  contact too.
- An accident is written down in the staff screens on the web, not in the coach's phone app.
- The demo gym has no waiver: its words are the gym's to write, and only a person publishes them.
- Not yet tried on a real phone: pressing the number to call, and the form in Account.
