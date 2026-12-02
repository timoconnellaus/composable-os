# Automations eval (withdrawn, waiting for the builder)

Stage 5 acceptance criterion 9 ([docs/stages/05-automations.md](../../docs/stages/05-automations.md))
was an eval in which an MCP client model turned 10 "automate this…" prompts into extensions with an
automation (`extension_write`, `extension_check`, `extension_propose`), a person approved them and a
grader checked each in test mode and with Jev.

Extension authoring is no longer exposed over MCP or to the Assistant: the builder writes a
business's extensions (stage 87 step 10, [ADR 1090](../../docs/adr/1090-the-builder.md)). So the
runner, its harness and its tests were removed. The eval runs again once the builder can drive it
(`build.extension`): an acceptance criterion of stage 87 step 3
([docs/stages/87-the-builder.md](../../docs/stages/87-the-builder.md)). The removed code is in the
git history at the commit before stage 87 step 10.

What is kept is history: [REPORT.md](REPORT.md) and the reports of the runs made (`reports/`). The
cases' requests also live on, verbatim, in the judge's calibration set
(`evals/judge/sets/authoring-intent.ts`).
