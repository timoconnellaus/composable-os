# ADR 2380: A waiver ends on a day, and its rules sit beside it

Status: accepted, 2026-12-26 (stage 178). Amends ADRs
[0640](0640-agreement-documents-versions-nobody-changes-published-by-a-person.md),
[0641](0641-agreement-points-a-pack-declares-documents-a-person-attaches.md) and
[0642](0642-acceptances-a-record-nobody-changes-and-who-may-agree-for-whom.md).

## Context

A published version cannot change, and "ask again after so many months" is part of a health form's
version. A gym wants a waiver to last a year, to ask only some people, to hold extra words at one
location and to have a witness. Putting these in the version would mean a new version, and a choice
about asking everyone again, each time one of them changed.

## Decision

1. **`core_agreement_rule` holds what a business may change without a new version**: how many months
   a signature lasts, who is asked (members, visitors, guests, people who only watch), whether staff
   witness it, and the document this one is a part of. No row reads as before: for ever, everyone, no
   witness. Only a person with `agreements:manage` writes it, and each write bumps
   `core_agreement_rev`, so a booking planned against the old rule fails and is asked again.
2. **An acceptance keeps the day it ends** (`ends_on`), worked out once when it is made: months
   forward from the day it was signed in the business's zone, stopping at the end of a shorter month.
   It counts through that day. A change to the rule holds for later signatures only: what somebody
   signed is never changed, longer or shorter. They are told it runs out wherever it was asked. A health form keeps its own "ask again".
3. **A part is a document of its own** (`part_of`), asked wherever the document it belongs to is,
   and signed with it in one step. So it has its own versions, its own hash and its own acceptance,
   and nothing about ADR 0640 changes. `core_agreement_place` says at which locations a document is
   asked; no row is all of them.
4. **Which location** is the class's when somebody books, the door's when they come in, and their home
   everywhere else.
5. **Who somebody is** is worked out in one statement with the other facts about a person: a member
   holds a live plan; else a guest or somebody who watches, by the last link sent to them, while it is
   still good; else a visitor. Buying a plan asks what members are asked. Somebody who books, buys or
   comes in is never asked as one who only watches.
6. **A witness is a row beside the acceptance**, by the staff account that is signed in, on its own
   screen. The signing tablet knows only the person signing, so it cannot say who the witness is. A
   waiver waiting for its witness counts for booking and not for getting in. It holds for what is
   signed after it is turned on (`witness_from`), so nobody who signed before is stopped at the door.
   Nobody on the staff witnesses their own signature, or one they made for their child.
7. **Parts and locations are off** (`agreement_places`) until the business turns them on, and the
   switch says to ask a lawyer first.

## Consequences

Every reader of what is due got these at once, since they all ask `appliesTo` and
`countingAcceptance`. An app from before this stage is asked for a part by itself after the document
it belongs to. A new location needs no new version. Migration 2580 only adds.
