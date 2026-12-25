# ADR 2154: What the business owes in credit

Status: accepted, 2026-12-25 (stage 155).

## Decision

`credit.report` (`finance:read`) says what is owed today, in credit and on gift cards nobody has
added, and what was given, sold, put back, used, taken back and ran out between two days. It has no
names. `rec_stored_value` and `rec_stored_value_entry` give reports the same rows, without a name, a
code or an address.

A sale is counted when the money is spent, not when a gift card is sold: finance's book has one
heading for money held for people, and an order credit paid for is a sale of what it bought.

**What a member sees** (`credit.mine`) is their own and their children's. It is an account section
only when they have some or gift cards are in use. Deleting an account says how much would be lost
first ([ADR 0713](0713-deleting-an-account-the-preview-and-its-consequences.md)). No notification names an amount.
