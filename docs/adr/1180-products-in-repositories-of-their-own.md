# ADR 1180: Products in repositories of their own

Status: accepted, 2026-12-08 (the owner's interview "Products in a private repo", his change to
decision 4, and his answers to the spec's questions and agreement to the spec, all of 2026-12-08).
Designed in [stage 92](../stages/92-products-in-their-own-repositories.md). Nothing here is built.
Amends ADRs [0210](0210-hosted-deployments-on-workers-for-platforms.md) and
[1101](1101-postgres-the-only-database.md) (the control plane deleted, decision 9; 1101's decision 5
narrowed, decision 7), and ADRs
[0400](0400-a-general-host-and-products.md), [1002](1002-products-built-once-added-to-or-bespoke.md)
and [1160](1160-a-product-holds-its-whole-composition.md) (where a product lives), and
[0422](0422-client-repos-and-one-command-as-built.md) (what a release's client kit says of its
products), each with a dated note once built. Keeps ADRs [0420](0420-packs-as-packages-as-built.md)
(packs), [0610](0610-three-homes-for-a-client-hosted-by-default.md) (a hosted client's repository
is ours) and [1101](1101-postgres-the-only-database.md) (Postgres; one fleet, now for each group of
products).

## Context

Everything is in one public repository, licensed FSL-1.1: the platform (core, the host's Workers,
the CLI, the packs) and the products composed on it. `products/gym` and `products/crm` are
products (ADR 1002), each with its setup, demo and scenarios (ADR 1160); `hosts/crm` and
`hosts/composable` are what is deployed, `composable` being the fleet every hosted client runs on
today (ADR 1101 decision 5). `hosts/crm/apps/control` is the stage 10 control plane, never deployed
and parked by ADR 1101. The domain briefs for the next products (trades, insurance, law) are in
`docs/domains/`.

A product is what is sold: a kind of business built once, with its menu, its words, its set-up
records and its demo. The owner does not want the gym, and the trades product still to be written,
readable by anyone. The platform is meant to be read.

The code ties the two together. The product catalogue (`PRODUCTS`, `productById`) is imported by
the host's own code, by the registry, by the CLI and by the release's client kit, and the demo gym
is compiled into core's demo job. A product cannot leave without the platform being given its
products from outside.

## Decision

The owner's (interview "Products in a private repo", 2026-12-08):

1. **These move to a private repository:** the product definitions (the gym now; trades, still to
   be written, is written there and never in public), their demo data and scenario tests, the
   domain briefs (`docs/domains`: trades, insurance, law), and the fleet's host definition
   (`hosts/composable`). The fleet is built and deployed from the private repository.
2. **Packs stay in the public repository,** Programs included. Moving domain packs was offered and
   not chosen.
3. **The private repository is built like a client repository:** it depends on the published
   platform, adds its products, and builds and deploys the fleet. Delivering a product to a running
   host as pinned data (ADR 1002 decision 5) was offered for this and not chosen.
4. **The CRM moves to a repository of its own, which is public.** It holds the CRM product, its demo
   data and scenarios, and `hosts/crm`'s host definition, and is built the same way as the private
   repository: the public worked example of a product repository. The platform keeps only a small
   fixture product. The owner was first offered, and accepted, keeping the CRM in the platform
   repository as its test subject; he changed that the same day: "we should move the crm to it's
   own repo too I think - but make it public".
5. **It is done now,** beside the move to Postgres (stage 67), not after it.
6. **History is not rewritten.** The gym product as it is today stays readable in the public
   repository's history.

His answers to the spec's questions, the same day:

7. **A product repository is for a group of products deployed together** (the amendment below).
   `Composable-OS/products` is the gym and trades group and its fleet; insurance, when it comes,
   gets a repository and a deployment of its own. A repository for each product was not chosen.
8. **A product repository builds its host from the platform's source at a released version,**
   checked against that release's manifest. The host's Workers are not npm packages, and
   publishing some forty internal packages to build them was not chosen. The repository pins one
   platform version; `cos release build` fetches the source at the commit that version's manifest
   names, overlays the repository's host and catalogue, and builds the release; `cos product check`
   and `cos product test` check and test its products the same way. The product framework
   (`@composable-os/products`) and the demo data's framework (`@composable-os/demo-data`) are
   published for writing products.
9. **The stage 10 control plane is deleted now,** in this stage: "Delete it now as part of this
   stage". The spec had recommended leaving it parked. With it go everything that exists only for
   it (its CI job, its go-live runbook, the deployment-to-control-plane channel of ADR 0250) and,
   since nothing else then deploys a host into a Workers for Platforms dispatch namespace, the
   deploy engine's namespace path. This is what COS-69 was to do; COS-69 is superseded.
10. **The fleet's release is verified by checksums only,** inside the same private repository and
    behind its reviewed environments. No new GitHub plan: the organisation is on GitHub Free, where
    build attestations in a private repository are not available.
11. **The CRM repository is licensed FSL-1.1-ALv2 with the CLA,** the same as the platform.

So there are three repositories:

| Repository | Visibility | Holds |
| --- | --- | --- |
| The platform (`timoconnellaus/composable-os`) | public | packages, apps, packs, the CLI, the fixture product and the fixture host |
| The CRM (`Composable-OS/crm`) | public | the CRM product, its demo and scenarios, the CRM host |
| The products (`Composable-OS/products`) | private | the gym and trades products, their demos and scenarios, the domain briefs, the fleet's host and the fleet's workflows |

The spec's, agreed with it (stage 92 says why each):

12. **The platform's host is given its product catalogue at build,** as it is given its host
   definition today (`COS_HOST`): one module, `@composable-os/products/catalogue`, replaced by the
   build with the catalogue a product repository names (`COS_PRODUCTS`). The platform's own
   default is the fixture's catalogue. No platform code names a product.
13. **The CLI reads products from the release,** never from a catalogue compiled into it: the client
   kit's `products.json` carries each product whole, and a `catalog.json` carries what a product
   may name (every carried pack's facts and core's operations).
14. **A product repository releases on its own,** with its own version; its manifest names the
    platform version and commit it was built from.
15. **The platform's CI tests products through the fixture,** and runs the CRM repository's
    scenarios against `main` every night and before a release; the private repository runs its own
    against `main` every night. Neither is a check on a pull request.
16. **`pnpm lint` refuses a product in the platform:** a product or host directory, a
    `defineProduct` or `defineHost`, a demo dataset or a product id in a setting, other than the
    fixture's.

## Considered and rejected

- **The products as pinned data delivered to a running host** (ADR 1002 decision 5). Offered and
  not chosen by the owner: the product stays code, compiled and tested with its host.
- **Moving the domain packs too.** Offered and not chosen.
- **Keeping the CRM as the platform's test subject.** Accepted, then changed by the owner the same
  day (decision 4).
- **A git submodule of the platform in each product repository.** It ties a product repository to
  an unreleased commit as easily as to a release, and its checkout is easy to get wrong; a pinned,
  verified release is what a client repository already uses.
- **Rewriting the public history to remove the gym.** Refused by the owner (decision 6).
- **Leaving the control plane parked** until COS-69, or moving it with the CRM. The spec
  recommended the first; the owner chose to delete it (decision 9). It could not have built in the
  CRM repository: it depends on workspace packages that are not published.
- **GitHub Enterprise Cloud** to keep build attestations on the fleet's release. Not chosen
  (decision 10).
- **MIT for the CRM repository,** as blocks are. Not chosen (decision 11).

## Consequences

- **The platform no longer releases a host a business runs.** It releases npm packages and its
  source; the CRM repository releases the CRM host and the private repository the fleet. A client
  repository names the repository whose releases it runs on (`platform.repository`), as it does
  today.
- **What the platform tests is the fixture.** A change that breaks the gym or the CRM and not the
  fixture is caught the next night, not on its pull request.
- **Two more repositories to keep green,** each pinning a platform version and moving it on.
- **The fleet's release carries no signature anyone can check** (decision 10). Trust in what the
  fleet runs rests on who can push to and release from `Composable-OS/products`: its write access
  and its reviewed environments are the whole defence. The CRM repository is public and keeps
  attestations.
- **No host is deployed into a dispatch namespace any more,** and nothing can be without new
  code. The stage 10 spec and ADRs 0210 to 0215 stay as records.
- **Docs and the site describe the platform,** and point at the CRM repository as the example.
- **Old releases stay where they are.** A client repository on an old platform release (the first
  gym client's own one among them) keeps deploying from it.

## Amended 2026-12-08: a repository is a group of products deployed together
The owner, answering stage 92's first question the same day: "it's one repo for a group of
products. Tradies and gym will go together. Insurance coming soon will need its own". A product
repository holds the products that share a deployment, and builds and deploys that deployment.
`Composable-OS/products` is the gym and trades group. A later group gets a repository and a
deployment of its own: insurance, he added, "will be deployed to a different AWS account". A repository for each product was offered and not chosen. This narrows
[ADR 1101](1101-postgres-the-only-database.md)'s decision 5 from one fleet for every product to
one fleet for each group.

## Amended 2026-12-14: the infrastructure code is in the private repository
[ADR 1310](1310-one-target-aws.md) decision 5: the OpenTofu that puts the fleet on AWS is kept only
in the private repository that holds the gym and trades products and the fleet. This repository
publishes the host image, the sandbox function and `cos`, and documents the contract the
infrastructure meets (the SSM parameter `cos deploy` reads). The CRM's public repository has no
infrastructure code and is not deployed.
