# ADR 1940: The platform's stored words name no industry

Status: accepted, 2026-12-25 (stage 78, step 21). Follows
[ADR 1130](1130-neutral-identifiers-declared-parts-and-the-stock-pack.md) (neutral identifiers in the
packs) into the platform's own tables, and [ADR 1400](1400-a-products-own-words.md) (a product's words
for what a person reads). Amends the word, not the rule, in
[ADR 0830](0830-note-levels-kept-out-of-every-bulk-path.md) to
[0834](0834-record-files.md), [ADR 0436](0436-pack-roles-and-the-door-role.md) and
[ADR 1900](1900-a-child-asks-a-parent-to-agree.md).

## Context

The packs' field names and roles lost their gym words in stage 78, but two were kept by the platform in
its own tables, where every product has them:

- a note's level `coaches`: the staff who look after the one person a note is about;
- an ask to agree made to the `gym`: nobody is linked to the child, so the business is asked, by an
  operation named `me.agreements.askGym`.

Neither is about a gym. An electrician's host stored `coaches` on every note kept to the staff who look
after a customer, and an assistant or an API client had to send that word.

## Decision

1. **The level is `carers`.** It is the platform's own word for the relation: `carer.set`,
   `core_person_carer`. Who may read such a note does not change.
2. **The ask is made to the `business`**: `core_agreement_ask.kind`, `me.agreements.askBusiness`, and
   `businessAskedAt` in what `me.agreements` answers.
3. **What a person reads still comes from the product's words.** The level reads "Client's coaches" in
   Gym, as before, and "Client's staff members" where a product sets no word of its own.
4. **The old words are not accepted beside the new.** No assistant or automation can write a note at that
   level. The public API is not used by any client yet
   ([ADR 0417](0417-the-api-contract-and-versions.md)), so its two names change with it.

## Stored data and going back

Migration 2100 rewrites the word in `core_activity`, `core_note_kind` and `core_agreement_ask`, and the
checks and the two triggers that name it, in one transaction. Times, authors and links are left alone.
A test applies it over rows written before it.

**A release from before this one cannot run on the changed data.** It asks for `coaches` by name, so it
would show those notes to admins only, not to their authors or to who looks after the person, and be
refused when it writes one. The migration is marked breaking, so the deploy stops the old release first and a fleet does
not roll back across it. A fix goes forward.

Two things are not rewritten:

- **Audit rows** keep the word that was true when they were written.
- **What was open or waiting during the upgrade.** A settings page left open, or an approval already
  waiting that repeats a note kind's levels, is refused with the levels there are. The person loads the
  page or asks again.

## What stays, and why

- **`member` in the consent register** (`core_consent`, how a person said yes) is evidence. It means the
  person's own account said so, and evidence is not rewritten to read better.
- **`member` as an account role**, and a member of a list or a group, are the general meaning of the word.
- **`member_status` and the membership lists** are about memberships, which a business sells or does not.
- **Programs' own `gym` values** are the Programs pack's, which is for that field only.

## Considered

- **Keep the word and translate it where it is shown.** Labels already do. The stored value is still what
  the assistant, the API and an import send, and what the next module copies.
- **`owners` or `assigned`.** Both already mean something else here: who owns a record, and who a task is
  given to.
- **Accept both words for one release.** The old release cannot run on the new rows in any case, so it
  would help only a page left open for a few minutes.
