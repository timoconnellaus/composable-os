# Domain briefs

A domain brief says what one kind of business needs from Composable OS, before any of it is built.
It is written from an interview with the owner, who knows the target clients, and it is the
starting point for that domain's product (`products/<id>/`), its packs and the platform work they
wait on.

| Brief | Status | First client |
| --- | --- | --- |
| [Trades](trades.md) | Agreed (owner, 2026-12-03) | A small trade business, 2 to 15 people, office plus crews; much of its work from real estate agencies |
| [Insurance](insurance.md) | Not agreed: a draft from defaults, to revisit | A small broker (the owner's answer) |
| [Law](law.md) | Not agreed: a draft from defaults, to revisit | A small general practice (assumed) |

## What a brief holds

1. **Who it is for**, and who uses it (the staff roles, the customer).
2. **The first version**: what the owner said a first client cannot go without, and what waits.
3. **Glossary**: the domain's words, and the platform word each one stands for. The product's
   glossary (stage 86 Part H) is written from it.
4. **Objects**, each with its object role (`sold`, `scheduled`, `work`, `library`, `setup`, `log`;
   stage 86 Part A, ADR 1080) and where it comes from.
5. **Slices**: the areas of the admin, each with its short menu (ADR 1080 decision 2).
6. **Three day-in-the-life journeys**, which become the product's journey tests.
7. **Needs and how each is met**, one line per need, marked by what meets it today:
   - **Pack**: an existing pack does it (built, or the step that builds it is named);
   - **Platform**: an existing behaviour or core record does it, and a pack only declares it;
   - **Product**: the product's own setup, words or menu (stage 91);
   - **Gap**: nothing does it yet; the line says what would.

The gap lines across the briefs are the measure of how composable the platform is: a domain that is
mostly Pack, Platform and Product lines is a product to compose; one with many gaps is platform work
first. A brief describes a target; it is not a promise of what is built.

Assumed for every brief unless it says otherwise: Australia first (AUD, GST, Australian
regulators), as for the gym.
