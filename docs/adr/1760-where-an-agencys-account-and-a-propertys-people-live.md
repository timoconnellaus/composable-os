# ADR 1760: Where an agency's account and a property's people live

Status: proposed, 2026-12-22. Not agreed by the owner. Written after the Properties list was built
(`packs/jobs/blocks/jobs-properties`), to settle what the other drawn trade screens wait on.
Builds on [ADR 1141](1141-parties-a-core-record-on-any-object.md) (parties),
[ADR 1382](1382-a-work-order-is-a-record-of-its-own.md) (the work order) and
[ADR 0755](0755-the-mine-reach-for-pack-roles.md) (what a crew account reads). Touches
[ADR 1490](1490-one-quote-and-invoice-model-a-product-configures.md), which is also proposed.

## Context

Four trade screens are drawn and cannot be built: the Agencies list, one agency, one property and
New property (`apps/screens/waiting/jobs`). They ask for seven things nothing stores:

- for an agency: its payment terms, its usual spending limit and its accounts email;
- for a property: its landlord, its tenant, the tenant's mobile and how to get in.

What exists already:

- An agency is an organisation, the job's `organisation`. A property is a site (`jobs.site`), with
  an address and hazards. The hazards field says access codes are not kept in it.
- A job declares parties with the roles agency, property manager, landlord and tenant. A party is
  a Person or an organisation, so a tenant's mobile is already the Person's phone.
- The crew role reads jobs, visits, crew places and visit types. It does not read sites,
  organisations or work orders. It gets a job's site address and hazards, and the customer's and
  the tenant's name and primary phone, only through the pack's tools (`myJob`, `contacts`).
- The host hides records from a role by object, not by field (ADR 1382).
- Payment terms are one number for the whole business (`paymentTermsDays` in the invoice
  settings). Stage 104 step 3 says an account's terms go on the organisation, not the job.

## Decision (recommended)

1. **A property's landlord and tenant are parties on the site.** `jobs.site` declares
   `parties` with the roles landlord, tenant and property manager, the same values the job uses.
   No new field for either, and none for the tenant's mobile: it is the tenant's phone as a Person.
   A new work order at a site starts with the site's parties copied onto the job, where the office
   can change them for that job. The job's parties stay what the crew and the invoice read, so
   nothing built on them changes.
2. **How to get in is one long text field on the site, `access`**, labelled "Getting in": where
   the key is, a lockbox, a pet, parking. Whether a door or alarm code may be written there is question 3;
   until it is answered the field's help says not to.
3. **An agency's account is a record of its own in Jobs, `jobs.account`**, one for an
   organisation: `organisation` (unique), `paymentTermsDays`, `spendingLimit` and `accountsEmail`.
   Empty terms mean the business's own. The usual limit fills a new work order's limit and can be
   changed on that order. It is the same shape as the work order beside its job, and for the same
   reason: the crew role never reads it, and the organisation keeps no trade fields.
4. **Invoicing asks, it does not reach in.** When an invoice is made for an organisation, the due
   date and the address it is sent to come from the product through the `billable` object's
   declaration (ADR 1490 decision 3 gains two optional names: terms in days, and an email). The
   core invoice never reads a Jobs record.

## Who may read what

| What | Office (admins, members) | Crew |
| --- | --- | --- |
| An agency's terms, limit and accounts email | Yes | No |
| The landlord | Yes | No |
| The tenant's name and mobile | Yes | Only for a job they are on, in its week, as now |
| Getting in | Yes | Only for a job they are on, in its week, through `myJob` beside hazards |

Nobody outside the business reads any of it. A customer's link shows none of it. The tenant's
details and "Getting in" are personal and security details: they are left out of exports the
crew can make, of texts and emails the host fills, and of the job report.

## Other ways, and why not

- **Terms, limit and email as fields on the organisation.** It follows stage 104's words most
  closely and needs no new object. But an organisation is shared by every product and pack, a
  spending limit means nothing to a gym, and core invoicing would come to depend on fields a pack
  added. If the owner prefers it, only decision 3 changes.
- **Terms and accounts email in core, on the organisation, for every product.** Right if a gym's
  company accounts need their own terms too. It is a core migration and a wider change than the
  trade screens need tonight; decision 4 leaves the door open to it.
- **Landlord and tenant as relation fields on the site.** Simpler to read, but a second way to say
  who is on a record, which ADR 1141 was written to stop.
- **Parties only on the job, none on the site.** Nothing new, but the office retypes the tenant
  for every work order at the same flat, and the property page has no one to show between jobs.

## Questions for the owner

1. Decision 3 or fields on the organisation?
2. May the crew read "Getting in" at all, or only the office, who tells them?
3. Are door and alarm codes allowed in "Getting in"? If yes it should be kept out of search and
   the assistant's reading as well.
4. When a tenant moves out, is the old tenant kept on the site as history or removed?

## Consequences

- No core migration. The pack gains one object, one field and one parties declaration; the
  upgrade's dry run shows them.
- Agencies, one agency, one property and New property can then be built from the drawn views. The
  Agencies list's overdue groups still need the invoice reads.
- The Properties list can show tenant and landlord on each row and search them, as its search box
  already says.

## Pick-up note

Branch `cloud/agency-property-data` holds this file only, from `timoconnellaus/tradies-build`.
Nothing is built. Not checked against the code: whether a site's parties can be copied by
`enquire` in the same request, and how `contacts` would name a site's party for the crew. Once the
owner answers, change the status, build on a branch from the tradies build, and add the fields to
stage 104's Status. The screens' side is pull request 1008.
