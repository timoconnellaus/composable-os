# ADR 2480: Telling people about a change is a purpose of its own

Status: accepted, 2026-12-26 (stage 188; [the spec](../stages/188-tell-members-about-a-change.md)).
Amends ADRs [0675](0675-consent-to-be-contacted.md), [0678](0678-every-sender-asks-the-consent-register.md)
and [1370](1370-pipelines-follow-ups-and-campaigns.md).

## Context

A business has to tell people about new hours, new rules or a new price. Until now a message to many
people was a campaign, which needs a yes to news and offers. Somebody who said no to offers still has to
hear that their price changes.

## Decision

1. **A new purpose, `service`**: a notice about somebody's own plan, or about the place they belong to.
   It needs no yes to news and offers and has no stop link. It is still refused to an address on the
   suppression list, and it never goes to a child: their parent or guardian is told. A child with nobody on file is
   shown to staff as not told, and Send again leaves them out.
2. **Only the host sends one.** No pack, tool, automation or assistant can declare the purpose. A person
   with the permission `notices:send` (admins have it, and can give it) presses Send. A rule that changes
   with it also needs `extensions:manage`.
3. **One notice is one thing told** (`core_notice`), with a row for each person (`core_notice_person`),
   worked out when it goes. Those who joined after it was planned are told too.
4. **App, email and text, whichever the business has set up.** Alerts and texts wait for the end of quiet
   hours. A child's parent gets one message, naming the child.
5. **Staff's words are plain words with three details**: first name, business name and the day it starts.
   The screen says to keep offers out of it. The host can't tell an offer from a notice.

## What was not chosen

- Using a campaign without its check for a yes. A campaign is for selling, and the check is what
  protects people from it.
- A box to tick for "this is not marketing". The person writing it would answer for themselves.

## Consequences

- A business can misuse this to send offers. Who sent what, and to how many, is kept in the audit log.
- "News and offers" in Account stays as it was, one switch each for app, email and text. It now says that
  a no never stops reminders or news of a change to their plan.

**Amended 2026-12-31**, when this met guests and an adult with a child:

- **A change to a class reaches everyone who is coming**, the adult named with a child included.
- **A guest is told by email alone**, at the address given for their visit. A guest who is a child, or who gave
  no address, isn't written to: the person bringing them is, and the row keeps who it was about. A guest
  isn't a customer with an account, so "What's changed" never holds it for them.
