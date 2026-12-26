# ADR 1820: A product's domain, shared by its customers

Status: accepted, 2026-12-23 (stage 133). Amends
[ADR 0619](0619-hostnames-and-cos-front.md) ("a domain is one client's"). Builds on
[ADR 0615](0615-every-entry-decides-the-client.md).

## Context

The owner decided that each product has its own domain and its customers sign in below it. ADR 0619
knows two kinds of domain: the fleet's, whose names we give out, and a client's own, which only
that client may have a name under, because whoever holds a domain's DNS holds every name below it.
A product's domain is neither: we hold its DNS, and many clients are under it.

Two clients under one registrable domain are same-site. That is already so on the fleet's domain,
and ADR 0619's three rules exist for it: no client-written code there, writes only from the exact
same origin, and only `__Host-` cookies read. All three find the domain through
`COS_FLEET_DOMAIN`.

## Decision

**A third kind of domain, declared in the registry.** `registry_product_domains` holds the domain,
its product and whether it is the product's current one. It is data, not a deploy setting, so a
change needs no release, and the rules about it can be enforced where the hostnames are written.

**Every rule of the fleet's domain holds under every declared product domain,** current or not,
until it is removed:

- A hostname there is `<client id>.<domain>` (staff) or `<client id>-desk.<domain>` (desk) and
  nothing else. No `web` or `preview`. A client id cannot end in a surface's suffix, so the two
  forms never collide.
- A sender domain there is `<client id>.<domain>` or below it.
- No origin there is an allowed origin of any client.

**The database enforces the shape, the host fails closed.** Triggers refuse a hostname or sender
that breaks the rules, a product domain that existing rows contradict, one under or over another,
renaming one, and removing one in use. The triggers take one lock, so two writes at once cannot
each miss the other. The host checks again when it reads: a row that breaks a rule is left out and
reported, and the front rules refuse any hostname under a product domain.

**The name does not decide the client.** The fixed form stops one client being given another's
name; a request is still resolved by exact lookup of the hostname.

**The product is checked by `cos`, not the database.** Putting a client of one product under
another's domain is a mistake, not a breach, and a client's product is a setting that can change.

**The registry can be upgraded.** `registry.sql` was run once, when the database was made. What
follows its `-- registry:upgrade` line is written to be run any number of times, and
`prepareFleetDatabase` runs it on a registry that is already there. An upgrade prepares the
database before it starts the new processes. The older release ignores the table, so a rollback
works, but it does not apply the host's own checks; the triggers still hold.

**Certificates and proof stay as for a client's own domain:** one CloudFront tenant per hostname,
and the `_cos-client` TXT record naming the environment and client, though we now write it
ourselves. It stops a staging fleet taking a live client's address.

## Consequences

- A client's address contains its id, which is then public and permanent.
- Moving a client to another domain changes its origin: people sign in again, TVs pair again, and
  its phone app is rebuilt.
- The three rules of ADR 0619 now protect clients from each other on more than one domain. A change
  that weakens one weakens it on all of them.
- Each address is two DNS records we add by hand. A wildcard certificate per product domain would
  remove that, and is worth doing only with many more clients.
- Not taken: a wildcard tenant (one tenant for all of a product's clients, whose proof would no
  longer name a client); one shared sign-in address with the client chosen after sign-in (one
  origin for all clients, so nothing in the browser would keep them apart).
