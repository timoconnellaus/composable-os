# PRDs

A PRD (requirements document) says what people need to do and the words we use, agreed with the
owner before any screen is drawn. One file for each feature or part of the application,
`docs/prds/<name>.md`, written with the [`write-prd`](../../skills/write-prd/SKILL.md) skill, which
has the template. It names its epic, the GitHub issue the work is tracked under
([ADR 1950](../adr/1950-every-piece-of-work-has-an-issue.md)), and the epic links it.

- **The PRD says what and why. The stage spec says how** ([ADR 2910](../adr/2910-prd-then-screens-then-the-build-with-retros.md)):
  the design in code, the build order, the acceptance criteria and what is built. A spec links its
  PRD and does not repeat it. One PRD can have several specs.
- **The copy here is the record.** A draft can be worked out anywhere, such as a shared document;
  once agreed it is here, and a change to it, during the build too, is made here with a dated note.
- **A domain brief** ([`docs/domains`](../domains/README.md)) is wider: what one kind of business
  needs across a whole product. A PRD is one feature of it.
- This repository is public: no customer or person named, nobody quoted, no private product, no
  unfixed weakness.
