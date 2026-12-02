# A builder chat for each customer

The idea: every customer (a gym, a studio) gets a chat where they describe what they want and the
system builds it into their own setup.

## What already exists to build on
- **The Assistant** (ADR 0340): one chat per person, acting through operations with their permissions.
- **Extension authoring** (ADR 0041): a model writes an extension, checks it, and proposes it;
  a person approves it from a diff and a plain summary. Never applied without review.
- **Rules, automations and pipelines a business edits** (stage 82, ADR 1020): data, not code.
- **Products and additions** (ADR 1002): a client is its product plus additions; additions only add.

So most of the machinery is there. This interview settled who it is for, how far it reaches and how a change goes live.

## Decisions
- **For the business's owner and admins only.** Changing the setup stays an admin act, as it is today (`extensions:manage`).
- **A Build place of its own**, with a preview of the change beside the chat. It can be the same agent as the Assistant underneath, and the Assistant can hand off to it.
- **The line is "never modify what is standard".** It can configure anything standard (settings, prices, classes, pages, rules, automations, pipelines) and build anything new: its own extensions with their records, fields, screens, and their own tools and automations in code. It never edits a shipped pack, block or the product's menu and words. Screens are in from the start and follow the screen rules as those grow.

- **A customer builds their own product:** start from a product (gym, crm) or from nothing, choose packs, lay out the menu, set the words, and add their own. A customer who changes the menu has a product of their own (ADR 1002's bespoke case), made self-serve; standard packs are never edited.
- **Approval is a Publish button.** Anyone with access to the builder can publish. There is no other approval step.
- **The goal:** anyone can build any product from our prebuilt parts, configuring them and adding their own. No rules that limit it beyond never editing what is standard.
- **Preview on a copy of their own data**, made for each build and thrown away when it is published or abandoned.
- **Invited people only, for now.** You create the client on the shared host (the operator's commands) and invite its owner, who gets a host and a builder. Self-serve sign-up on composableos.dev comes later, once the builder works (owner, 2026-12-02).
- **Model cost is included in the plan, with a monthly limit.**
- **Not now:** promoting one customer's addition into the product for everyone. Maybe later.
- **First use: your own non-gym business**, starting from the CRM product. That is the first acceptance test: set up a working CRM for it through the builder alone.

## Decided without asking (say if you disagree)
- **What a customer builds is kept on their host, as versions.** Extensions use the working copy and proposals of ADR 0041. Screens are the per-client screen versions of stage 75, so a build is a draft version and Publish makes it live, and going back is publishing the old one. The model builds the bundle in a Cloudflare sandbox, never on the customer's host.
- **The checks are the same as ours:** `cos ext check`, `cos ext test` and the screen lint run on every build, the same as for our own work, so a build that would break the host can't be published.

## Next
- Write the stage spec (`docs/stages/85-the-builder.md`) and an ADR, building on ADRs 0041, 0340, 0960 (stage 75) and 1002.
- Likely steps: the Build place with chat and preview; preview copies of a client's data; building and publishing a client's own product (packs, menu, words); extensions and their screens through the builder; the monthly model limit.
- First acceptance test: your own non-gym business, set up from the CRM product through the builder alone.
