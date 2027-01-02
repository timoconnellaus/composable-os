# ADR 2513: A new business picks how it starts

Status: accepted, 2027-01-02 (stage 191). Builds on [0167](0167-first-run-setup-wizard.md)
(a product's own setup screen) and [1160](1160-a-product-holds-its-whole-composition.md) (a product's setup).

## Context

A gym that runs classes and a gym people walk into want different first values: when cancelling stops
being free, and what to do next. Every new gym got the values of the first kind.

## Decision

1. **A product may offer ways to start** (`setupScreen.starts`): a name, a line that says what it sets, and
   entries of the same kinds as the product's setup. The setup screen asks once, with the first picked.
   The gym has two: Classes and Open gym.
2. **The host applies it as setup closes,** through the ordinary operations, as the admin who pressed the
   button. So it is checked and audited as if they had set each value, and is refused as one.
3. **It is never applied again,** and only a first setup has it. Nothing reads which one was picked but
   Today's Get started list. Every value is changed where it always is, and none is locked.
4. **An entry sets settings or makes a record it can find again.** A setup that failed half way is finished
   by pressing the button once more, and makes nothing twice. `checkProduct` holds entries to this.

## Consequences

A product with other kinds of customer adds a start of its own and no code. A business that changes its mind
later changes the settings; there is no "start again as".
