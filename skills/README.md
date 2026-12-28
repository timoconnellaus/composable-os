# Skills

Instructions for an agent building on Composable OS (ADR 0405). Each folder is one skill: a
`SKILL.md` with standard skill frontmatter (`name`, `description`) and plain Markdown that any
agent can read. `.claude/skills/` links to each folder so Claude Code loads them; other agents are
pointed here from `AGENTS.md`.

| Skill | For |
| --- | --- |
| [`write-extension`](write-extension/SKILL.md) | A new extension: objects, fields, relations, permissions, views, behaviours |
| [`add-automations-tools-dashboards`](add-automations-tools-dashboards/SKILL.md) | Tools, automations and dashboards on an extension |
| [`add-block`](add-block/SKILL.md) | A ready-made screen added to a client app with `cos add`, restyled and wired to a route |
| [`start-client-app`](start-client-app/SKILL.md) | A company's own product: a client repo from the template or an existing one, its packs, the first deploy |
| [`import-content`](import-content/SKILL.md) | A company's existing posts and pictures loaded with `cos content import` |
| [`import-courses`](import-courses/SKILL.md) | Courses, videos and students moved from a course platform with `cos courses import` |
| [`import-trade-business`](import-trade-business/SKILL.md) | A trade business's customers, sites, open jobs and booked visits moved from its old job system with `cos jobs import` |
| [`import-programs`](import-programs/SKILL.md) | A gym's programs loaded from a coach's documents as data, over MCP (`x.programs.programSave`) |
| [`write-prd`](write-prd/SKILL.md) | The first step of a feature: what people need, agreed with the owner in plain business language before any screen |
| [`design-screens`](design-screens/SKILL.md) | A screen designed with the owner: kim rounds, a running mockup, then the docs and the build from the agreed mockups |
| [`review-build`](review-build/SKILL.md) | A built pull request, before it is merged: read by a fresh Opus agent and by Gemini, with an answer to every finding |
| [`retro`](retro/SKILL.md) | The short look back that closes the PRD, the screens and the deployed back end: skills, rules and checks changed |
| [`product-gym`](product-gym/SKILL.md) | What the Gym product is: its packs, words, places, known gaps and files; read before work that touches it |
| [`product-tradies`](product-tradies/SKILL.md) | What the Tradies product is: who it is for, where its plan stands, known gaps and where its files will live; read before work that touches it |

Every skill says when to use it, the steps and the rules, and ends with its check when the work
has one (the import skills end with their dry run in the steps). A skill points at code and at
the Deals extension; it does not copy them.

`CONTRACT_VERSION` holds the extension contract version these skills describe, and each skill
says it. `pnpm lint` fails when the SDK's `CONTRACT_VERSION` is a different number
(`scripts/check-skills-version.mjs`): update the skills, then the number.

There is no eval of the skills. When a skill leads an agent wrong, fix the skill.
