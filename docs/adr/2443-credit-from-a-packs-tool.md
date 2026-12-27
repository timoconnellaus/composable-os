# ADR 2443: Credit a pack's tool gives is the gift of whoever pressed it

Status: accepted, 2026-12-27 (stage 184). Builds on
[ADR 2150](2150-credit-is-a-ledger-that-only-grows.md).

A challenge's prize can be credit. `credit.give` is a person's own operation: it needs
`orders:discount`, counts towards what that person may give in 30 days, and can't be called by a
pack, which runs as itself and holds no permission of anybody's.

## Decision

1. **A second operation, `credit.giveForTool`,** for a pack's running tool only. The credit is the gift
   of the person who pressed the tool: their permission is asked, their limit counts it, and over the
   limit it waits for an admin. The ledger says it was them.
2. **Only a press counts.** The tool must be one only a person may call (`humanOnly`) and have been
   called by a person on the staff themselves. An AI, an automation, a customer, and a tool started by
   an approval are refused.
3. **An approved one is given as approved.** The admin who approved it looked.
4. **The two operations share one function**, so the limit is one limit however credit is given.

## Consequences

- An admin's no to a waiting credit leaves the prize written down as given, because the pack isn't
  told. Staff press "It wasn't given" (`undoPrize`) and can give it again.

## Considered

- **Letting a pack call `credit.give`.** The pack would need the permission, and a pack that holds it
  gives credit whoever is asking.
- **Sending staff to the person's page to give it.** Ten people made it, so ten pages, and nothing says
  who has had theirs.
