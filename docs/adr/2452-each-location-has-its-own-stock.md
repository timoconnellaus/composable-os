# ADR 2452: Each location has its own stock

Status: accepted, 2026-12-26 (stage 185). Builds on ADRs
[1387](1387-stock-kept-in-several-places.md), [1930](1930-a-thing-sold-is-counted-as-one-of-stocks-parts.md) and
[2280](2280-a-value-of-its-own-at-a-location.md).

## Context

A gym with two locations has hoodies at both desks. Stock already counts by place (a warehouse, a van)
and a shop's size can already be counted as one of its things.

## Decision

1. **A place may be at a location**: `stock.placesAt` names the places object's relation to `location`.
   Stock's own place has it, and it may be empty (a van is at none).
2. **A sale comes off the place of the location it was made at**, when that place holds any, else off the
   place the thing's sales come off first, as before.
3. **`stock.get` takes a `location`** and then says no more than that location's places hold.
4. **The total is what the database refuses past.** What one location has is a guide: a sale made there
   while its shelf is empty still goes through, off another place, and staff bring one over.
5. **An order says where it was sold** (`core_order.sold_at`, `order.start`'s `soldAt`, staff only).
   `location` stays where the person belongs, whose prices they pay. Somebody from one location who buys
   a drink at another takes it off that one's shelf.
6. **`stock.count` with `at`** starts counting for a business with several locations in one go: it makes
   the part, and a place for each location that has none, and sets what is there. The next count of it
   adjusts the same places.

## Proof

`packages/core/test/stock-counted-as.test.ts`, "a sale at a location".
Migration 2650 adds one empty column, which the version before can leave in place.
