# ADR 1382: A work order is a record of its own

Status: accepted, 2026-12-22.

Amends [ADR 0756](0756-the-jobs-pack.md). Records the rules
[stage 104](../stages/104-tradies-first-version.md) step 3 built.

## Context

When another business orders work (an agency, a strata manager, a builder, an insurer), it sends
its own number for the job and often the most it lets be spent without being asked. The office
checks that limit before it books, and quotes the number on the invoice. The business itself is
already the job's organisation, and its people are the job's parties (ADR 1141).

The host hides records from a role by object, not by field, and a crew account reads jobs and
sees no prices (ADR 0755). A spending limit on the job would be read by every crew member.

## Decision

The number and the limit are a record beside the job: `jobs.order` ("Work order"), one for a job,
with how it came (typed in, by phone, by email). The crew role does not read it. `enquire` takes
an `order` with the business that sent it and makes both, once for the same request. The job
holds no money, as before.

A customer's own job has no such record: that is what tells a work order from a customer job.

## Consequences

- The work orders list reads the orders beside the open jobs and shows each row's limit and
  number.
- Going over the limit (step 13) compares a job's approved lines with this record.
- Work orders that arrive by email (stage 36) make the same record with `received: email`.
