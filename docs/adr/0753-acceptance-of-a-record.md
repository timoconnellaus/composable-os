# ADR 0753: The acceptance of a record

Status: accepted, 2026-12-04 (stage 39, build step 4). Builds on
[ADR 0641](0641-agreement-points-a-pack-declares-documents-a-person-attaches.md) (agreement points), [ADR 0642](0642-acceptances-a-record-nobody-changes-and-who-may-agree-for-whom.md)
(acceptances), [ADR 0645](0645-the-copy-and-the-signed-pdf-host-mail-and-a-second-attachment.md) (the copy) and
[ADR 0649](0649-signing-at-the-desk.md) (the desk origin), and amends ADR 0641 (a point asked for
each record), ADR 0649 (a second page on the desk origin, opened by a link) and
[ADR 0755](0755-the-mine-reach-for-pack-roles.md) (what a limited role's tool may call). The
stage 39 spec numbered this ADR 0753.

## Context
A trades business needs two things agreed by its customer that a document's acceptance (ADR 0642)
cannot hold: approving extra work (a variation: these lines, at these prices, before the work) and
signing finished work off (what was done, where and when). Both are about one record, not about a
person once: a current acceptance of the business's terms does not approve the next variation.
What was agreed must be exactly what was shown, and must not change afterwards. On site, the
crew's phone is the usual place: the customer has no account and the crew cannot wait for an
email. The office also takes a customer's word by phone. The customer's link and My account are
step 6's; this step builds the model, the office's record, the page on the business's phone and the
copy.

## Decision
**A record point.** An object's `agreements` may declare `record` (`packages/sdk/src/agreements.ts`):
who the customer is (a relation to person, here or one step away: `job.customer`), what is
`shows`n (its fields, fields of records its relations name, and `lists` of the pack's own records
that name it, with a quantity-times-price `total`), what it `holds` once accepted, the states it
is asked in (`while`), what accepting and declining set (`accept`, `decline`: a state, a
read-only datetime host fact, `decidedBy` customer or office, the note, the office's name), who
may sign on the business's phone (`onSite`: only the `customer`, confirmed, or whoever is
`present`), and whether the office records the customer's word (`office`). A record point asks
every time, for its record; it is never asked once per person, never gates a write (`enter`,
`person`, `keeps`, `importMovesOver` and `inlineStep` are refused with it), and is skipped by the
person's due agreements. Jobs declares `variation` (on `jobs.variation`: approve or decline, only
the customer, the office may record it) and `signoff` (on `jobs.job`: no decline, whoever is
present; no prices or lines).

**The business's wording first.** A customer is asked at a point only once a published document is
attached there (`no_wording`, naming the point); its "how" (a typed name or a drawn signature) is
the capture. The office may record a customer's word without it. Asking also needs a customer and
their email address (`no_customer`, `no_address`), since every acceptance sends a copy.

**The acceptance.** `core_record_acceptance` (migration 1071), a table of its own rather than
columns on `core_agreement_acceptance`, whose triggers are a document's: the record (object and
id), the point, the decision (accepted or declined), the **fingerprint** (SHA-256 of the canonical
JSON of the snapshot) and the snapshot itself, the attached document's version (none only for the
office), the customer, who (`customer`, `present`, `self`, `office`), how (`typed`, `drawn`,
`office`), the channel (`handover`, `link`, `account`, `office`), the typed name or signature, the
note, who started it or recorded it, and the host's time. The database refuses any change and any
delete but erase (clearing who it names) and merge (moving it), as ADR 0642's. Its words on the
copy and in the record's history say which: "Recorded by [staff] on the customer's word",
"Approved on site by [customer], typed as [name], on the business's phone, started by [crew], who
confirmed it was them", "Signed on site by [name] on the business's phone, started by [crew]".

**Checked when accepted, in one write.** The host reads the record as the snapshot again and
compares fingerprints; the acceptance is inserted by a statement that re-checks the record's
covered columns in the same batch (`INSERT … SELECT … WHERE`), and a guard row's insert fails when
it inserted nothing, so a write between the read and the batch refuses the acceptance (`changed`:
"This changed since it was shown. Look again.") and nothing is written. The same batch sets the
record's facts through `updateRecordAsHost` (a variation `approved` or `declined` with
`decidedBy`, `decidedAt`; a job's `signedOffAt`), its lines follow it (ADR 0507), and the copy is
queued. The host never moves a job's stage: the office does.

**The hold.** Once a record has an acceptance (any channel), triggers the schema reconciler builds
for the object (`packages/core/src/agreements/hold-sql.ts`, never a migration on `x_*`) refuse
every writer a change of a held column (`core_record_held`, rule `held`): `record.update`, a tool,
an import, the host and a raw statement. On a held list (a variation's lines) a held column, a move
to or from the record, and a new record naming it are refused; other columns (a line's state)
stay free, so voiding an approved line (charging less) stays possible and the acceptance keeps
what was approved.

**The page on the business's phone.** A pack's tool a person calls (never an AI, never a runtime
extension) asks `agreement.record.handover` for one record; the host answers a URL on the desk
origin, `/accept#<token>`, ending 15 minutes on. The token is 256 random bits in the URL's fragment
(never sent to a server but by the page itself), kept as its SHA-256: the tool runs in cos-runner,
which is given the desk origin's address (`deskOrigin`) but never `DESK_SECRET`. Starting another
for the record ends the earlier one. The page sends the token once to `handover.open`, which claims
it in one statement and sets a `__Host-cos-handover` cookie (kept as its HMAC under `DESK_SECRET`);
`handover.show`, `handover.accept` and `handover.decline` reach only that hand-over, are public,
`deskOnly` and `hostInternal` (ADR 0649), and refuse a staff session. Approving needs
`customerPresent: true` at the start and the page's "Are you [customer]?" (`customer_only`).
The desk origin answers those calls' refusals (ended, not found, changed, customer only) with 200
and the error in the body: each is a screen the page shows, not a failed load. A deployment
without the desk hostname refuses the start (`no_handover`): its customers use the link.

**The office's record.** `agreement.record.office`, from a pack's tool a person calls, records the
customer's word as the office's (no wording needed), with the same fingerprint, snapshot, facts,
hold and copy.

**The copy.** `core_record_copy` queues one per acceptance with an address; it is sent by
`sendAgreementCopies` (ids by prefix) through the host's agreements mail (ADR 0645), with a PDF of
the snapshot and the wording. A pack tool's own calls hold no mail runtime, so the office's copy
from a tool is sent by the minute's sender.

**A limited role.** ADR 0755's crew limit lets a tool call the three `agreement.record.*`
operations, held as `record.get` is: a crew account starts a page only for a record it reaches.

## Consequences
- A variation approved on the phone, by the office, or (step 6) by the link is one model, held
  the same way, with one copy.
- What was agreed cannot drift: any later change to a held field is refused at the database, and
  the snapshot shows exactly what was shown.
- The hand-over page holds no staff credential and nothing it reads outlives the 15 minutes.
- Step 6's link and My account reuse the record point, the fingerprint, the hold and the copy with
  channel `link` or `account` and `by: self`.
