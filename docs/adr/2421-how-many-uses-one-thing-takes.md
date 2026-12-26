# ADR 2421: How many uses one thing takes

Status: accepted, 2026-12-26 (stage 182). Builds on
[ADR 0493](0493-the-allowance-behaviour.md).

## Context

"2 small group or 1 one to one each week" is one allowance spent two ways. A spender could say how many
uses it takes (`units`), the same for everybody; here it depends on what the member bought.

## Decision

A holder's `spendsOn` may name a number field of its own, `takes`: how many of its uses one of these
takes. Empty, the spender's own `units`, or one. The count, its limit in the database and what goes back are
unchanged, because a use already keeps its units.

Someone with one use left is refused something that takes two, with the count.
