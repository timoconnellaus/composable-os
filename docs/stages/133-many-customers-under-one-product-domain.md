# Stage 133: Many customers under one product's domain

Read first: [`AGENTS.md`](../../AGENTS.md); ADRs
[0615](../adr/0615-every-entry-decides-the-client.md) (every entry decides the client),
[0616](../adr/0616-secrets-and-addresses-per-client.md) (secrets and addresses per client),
[0619](../adr/0619-hostnames-and-cos-front.md) (hostnames and the three rules that keep clients
apart on one domain) and [1810](../adr/1810-a-products-domain-shared-by-its-customers.md) (this
stage's decision); [`docs/deploying-to-aws.md`](../deploying-to-aws.md); code:
`packages/db/postgres/registry.sql`, `packages/db/src/registry.ts`,
`packages/create-composable-os/src/fleet/clients.ts`, `apps/app/test-two-clients/`.

Status: **spec agreed** (the owner, 2026-12-23, through the coordinator: "let another gym share the
same domain, which the app refuses today", for both the gym and the tradies products). Progress is
in the Status section.

## Goal

Each product has a domain of its own, and each customer of it signs in at an address of its own
below that domain: `gym-a.gymproduct.example`, `gym-b.gymproduct.example`. Today the second one is
refused, because a domain that is not the fleet's is taken to be one customer's.

One customer never reaches another's data or session through it.

The names here are made up. The owner has not picked the real ones, and a later change of domain is
a setting and a command per customer, not a release.

## What changes

1. **A product's domain is a setting of the fleet**, in the registry: a domain, the product it is
   for, and whether it is the product's current one. A product may have several while customers move
   from one to the next. `cos fleet product-domain list | set <product> <domain> | remove <domain>`.
2. **A customer's addresses there are fixed by its id:** `<id>.<domain>` for staff and customers
   signing in, `<id>-desk.<domain>` for its TV. No other form is accepted. An id is never used
   twice, so neither is an address.
3. **`cos client add` uses it.** A new customer of a product with a current domain gets its address
   there unless another is named. It starts unverified with the usual fallback on the fleet's
   domain, and `cos client hostname verify` makes it the customer's address.
4. **A customer can move** from the fleet's domain or an old product domain to the current one, by
   `hostname add` then `hostname verify`.
5. **Email.** A customer's mail may be sent from `<id>.<domain>` or below it, never from the bare
   product domain or another customer's name.

## What keeps customers apart

Two customers under one product domain are one *site* to a browser, exactly as two customers under
the fleet's domain are today. ADR 0619's three rules therefore apply to a product domain unchanged:

- **Only our code is served there.** No customer's own web pages: a `web` or `preview` hostname
  under a product domain is refused by the registry, by `cos` and again when a request arrives.
- **A write comes from the exact same address.** No address under any product domain can be an
  allowed origin of any customer, whether set by a person or left in the database.
- **Only `__Host-` cookies are read**, which a page on a neighbouring address cannot set.

The customer is decided by looking the whole hostname up in the registry (ADR 0615), never by
reading the id out of it. A cookie, token, ticket or link of customer A is unknown at customer B
because each customer has its own secrets and its own database schema.

## Acceptance criteria

1. Two customers of one product serve side by side under one product domain, for the gym and for a
   second product, and each address finds its own customer.
2. Tests present customer A's staff cookie, customer cookie, device token, refresh token, MCP
   token, support token, sign-in handoff code and calendar feed address at customer B. Each is
   refused, and B's own is accepted by the same request.
3. A write to B sent from A's address is refused, and A's address gets no CORS permission at B.
4. Links in emails and texts, and public pages, carry the right customer's address.
5. The registry refuses: a hostname under a product domain that is not that customer's exact
   address; a web or preview hostname there; a sender domain there outside the customer's own name;
   a product domain that existing rows contradict; removing one in use. Each rule holds whichever
   order the rows are written in, including at the same time.
6. A registry made before this stage gets the new table and rules at the fleet's next upgrade,
   before the new processes start.
7. `cos` refuses a product domain that is the fleet's, a shared suffix, a subdomain, or another
   product's; and refuses a customer of another product under it.
8. Changing the domain: set the new one, add and verify each customer's address, remove the old.
9. A runbook for adding a second customer to a live system.

## Not in this stage

- One sign-in page shared by a product's customers ("which business are you?").
- One phone app that finds its customer: a build is made for one address.
- The Tradies product, which is stage 104's. The rules here know a product only by its id, so
  they are tested with a second product id.
- Choosing or buying the domains, DNS, and any release or deploy.

## Suggested build order

1. The registry: table, rules, upgrade of an existing one, and the reads that fail closed.
2. `cos`: the setting, the default addresses, sharing and moving.
3. Crossover tests on the two-client host.
4. Docs and the runbook.

## Status

Spec agreed (2026-12-23).

- **Step 1** — built — PR #PENDING — The registry: a product's domains and their rules.

- **Step 2** — built — PR #PENDING — `cos`: the setting, the addresses, sharing and moving.

- **Step 3** — built — PR #PENDING — Crossover tests under one product domain.

- **Step 4** — built — PR #PENDING — Docs and the runbook.
