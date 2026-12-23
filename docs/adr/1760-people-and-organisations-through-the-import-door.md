# ADR 1760: People and organisations through the import door

Status: accepted, 2026-12-23 (stage 132 step 1, the first trade business's move). Builds on ADRs
[0470](0470-the-import-door.md) (the import door), [0247](0247-duplicate-rules-and-scan.md) (the check for
someone already on file) and [0455](0455-staff-invites-and-native-sign-in-by-tokens.md) (accounts
are invited, never made by an import).

## Context

`record.import` (ADR 0470) writes extension objects by a key from the source, so a second run makes
nothing twice and never overwrites a person's edit. People and organisations had no such door.
`import.csv.*` matches a person by email alone, has no key, and a second run cannot tell what the
first wrote. A trade's customers often have a mobile and no email, and a business that moves keeps
its old system running beside the new one for a while, so the import is run more than once.

## Decision

**Two operations, `person.import` and `organisation.import`** (`packages/core/src/operations/
people-import.ts`), shaped as `record.import` is: up to 25 rows a call, each with the source's
key, `dryRun`, one answer a row. A person's door (`actors: ["human"]`, `records:write`,
`bulk-write`, not on MCP). A person row is a given name, an optional family name, emails, phones,
a description, tags and the key of the organisation they belong to; an organisation row is a name,
a description and tags.

**A key seen before** updates its record field by field. A field the source changed is written
while it still holds what the import last wrote there; if someone changed that field here since,
the row is a `conflict` with the fields and nothing of it is written. An edit to a field the source
did not change stops nothing. A record deleted or merged is a `conflict`. An email or phone the
person keeps stays as it is here (its label, which one is the main one), and the shown name follows
the names only while both names and it are still what the import gave. Only the name the source
changed is written. What the import wrote is kept in `core_import_key`, as
`record.import` keeps it, under the object `person` or `organisation`. No migration.

**A new key goes through the check for someone already on file** (ADR 0247), and the import never
decides a likeness by itself:

- A person whose **email** belongs to someone on file is that person (`on_file`). The key is
  recorded against them, and nothing they have is changed, except that a phone is added when they
  had none. An email is one person's on the host, so there is no other reading. They are not put
  with the row's organisation. When the email is on a person another key already stands for (made by an
  import, or taken up by one), the row is `invalid`: two customers of the source share an email,
  and the import joins nobody. A dry run
  cannot see that across two calls, so the command checks its files for it before it signs in.
- Any other likeness (the same phone, the same name) is answered `possible_duplicate`, with the
  ids and the rules and no names, and nothing is written. The row answers it with `sameAs`: `new`,
  or the id of the one on file.
- An organisation of the same name is answered `possible_duplicate` the same way.
- A record an import made is never such a likeness. The source holds two customers of one name or
  one phone as two, and a dry run, which writes nothing, would otherwise answer differently from
  the run that follows it.
- Only someone the caller may see is named, even by id, and only they are taken up.

A key recorded against a record that was on file is marked in what the import wrote (`$onFile`),
and no later run changes that record, whatever the file then says. Nobody is merged.

**An organisation is named by its key.** A person's `organisationKey` is the key
`organisation.import` took. A dry run may come before the organisations are written; the write
refuses a person whose organisation has not been imported. It is set when the person is made and
not changed by a later run: a move between businesses is made in the app.

**What an import writes starts nothing.** Both operations are import operations for automations
and notices (`isImportOperation`), as `record.import` is: their events start no automation and
send no message. No account is made, nobody is invited, and no consent is set for anyone.

## Consequences

- An extension's records that point at people (a job's customer, a site's customer) are imported
  after the people, with the ids these operations answer.
- The same email on two rows of one call is refused whole: the host keeps an email on one person,
  and the command checks its file for it before signing in.
- A pack's tool that writes records for an import (a job, by its own key) calls the ordinary
  record operations, whose events are not marked as imported. Marking them needs the origin of a
  tool's calls to carry it, which is not built. Until then such a tool must send nothing itself.
