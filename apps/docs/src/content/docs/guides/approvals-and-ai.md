---
title: "Approvals and AI"
description: "The approval pipeline, the policy adjudicator, model roles, and what an AI may and may not do."
sidebar:
  order: 3
editUrl: false
---

An outline; the full description is in [docs/architecture.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/architecture.md#6-approval-pipeline)
(the approval pipeline) and [its AI section](https://github.com/timoconnellaus/composable-os/blob/main/docs/architecture.md#8-ai).

## Every call is gated

Each operation call passes through the approval pipeline
([ADR 0011](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0011-approval-pipeline.md), [ADR 0018](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0018-invocation-pipeline-and-gate.md)):

1. a **deterministic gate**: the actor and the operation's risk class give `auto`, `deny` or
   `review`, never below the deployment's floor;
2. an optional **policy adjudicator**, which judges the simulated change against the
   organisation's written policy ([ADR 0204](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0204-policy-adjudicator.md));
3. a **human queue** for what is left, in the Approvals inbox.

A `review` decision dry-runs the operation, which causes no real effect, and records a pending
action with its diff; a person approves or rejects it
([ADR 0022](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0022-approval-queue-and-simulation.md)). Every decision is audited. The diff
names each record it shows as the record's page names it, never by its id: reading a pending
action (`approval.get`, `approval.status`) gives `names`, the name of every record its diff
names (the record it changes, the records its relations point at, the record whose stock it
changes), of every record in the input a call with nothing to preview runs with (a tool, or a
call that runs on approval: `{ object, id }`, core ids, and the record a tool's record action
takes), and of the records its creates became, as the reader may see them. A card shows such an
input in words: each record by its name or its kind, never its id or its object's key. Its
fields read as the record's page shows them: by their labels, money in its currency, dates and
times as the rest of the app words them, a choice by its label. A change of one record names it
in its title ("Delete variant Red cap, S"); a deletion shows only the facts the record's list row
shows, from the list its pack ships, and nothing more when there is none. The card shows no risk
class: a short phrase only where the title cannot say it ("Sends an email", "Changes how the app
is set up"). Once decided, the card says its outcome in place, once, without its buttons.

## What only a person does

- **Loosening approval policy is a human admin's only**, and auth secrets are env-only: identity
  and policy are not AI-configurable.
- An operation may allow only human actors (`actors: ["human"]`), and a pack's tool may be
  `humanOnly` ([ADR 0512](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0512-one-per-person-and-tools-only-a-person-may-call.md)).
- A tool or a field may be **a person's to approve** (`personApproves`): anyone else's call waits
  for a person whatever the policy says ([ADR 0552](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0552-a-tool-a-person-approves.md)).
- **A change to how the system is set up** (an extension, a schema change) is never made or
  approved from a device session, such as the company's app on a phone: the host refuses it
  there, and a person makes or reviews it in the web admin
  ([ADR 0872](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0872-the-owners-client.md)).

Each operation's actors and each tool's flags are on their reference pages.

## Model roles

Code asks for a model **role** (such as `review`), never a model id. The shipped models are
Amazon Bedrock's: Amazon Ergo for the text roles, Nova Pro for pictures and Titan for search by
meaning. Each model is called through the Australian inference profile where it has one, else in
Sydney, else through the US profile ([stage 71](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/71-models-vectors-mail-on-aws.md)). An
admin may point a role at another model in Settings → Platform → AI, which shows where each role
is called, its usage and its cost. Another provider (OpenAI, Anthropic and others) can be used only
with a key the operator sets; keys are never set from Settings or stored in the database.

Search by meaning keeps its vectors in the client's own schema (pgvector), so they go with its
data. What the host stores stays in Sydney; `residency.get` names every outside service that is
on for a business, with what passes through it
([docs/deploying-to-aws.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/deploying-to-aws.md#where-data-is)).

## MCP and the assistant

An MCP client and the in-app assistant call the same operations as the UI, through the same
pipeline, with the same descriptions the reference pages show.


This guide is [docs/guides/approvals-and-ai.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/guides/approvals-and-ai.md), written by hand beside the code.
