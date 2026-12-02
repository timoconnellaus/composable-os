# The builder is where all customisation happens

What builds or changes the product inside the app today, and what happens to each.

## Goes (decided: the builder replaces it)
- **Plugins** (stage 17 W7, ADR 0347). Half built: the `agent-plugins` package (manifest, merge)
  and the install/update cards in the assistant. No install operation, no tables, no Plugins page.
  Remove the package and the cards; amend ADR 0347 as withdrawn.
- **The assistant writing extensions.** `extension.write`, `extension.propose` and friends are
  exposed over MCP, so the in-app assistant and an outside MCP client can write and propose an
  extension today (stage 3b, ADR 0041). They become the builder's alone: not exposed over MCP, not
  offered to the assistant. The extension proposals on Settings → Installed features go too; the
  builder's Changes and Publish replace them.
- **Saved code made by a person** (Code Mode scripts and A2UI producers outside a pack). Only a
  plugin could ship them; with plugins gone, only packs ship producers.

## Stays (not customisation)
- **Developers' own path:** a client repo, `cos ext check`, `cos deploy`. That is outside the app.
- **The assistant doing work** through operations (finding, writing records, drafting emails,
  agents like the researcher). It uses the product; it doesn't change it. When asked to change
  the product, it says so and opens the builder.

- **A person's own routines** stay in the assistant: they are one person's, not the business's setup (owner, 2026-12-02).

- **The builder is for the app's design only** (owner, 2026-12-02): records, fields, screens, menu, words, packs. Prices, classes, the timetable and other settings are running the business: the normal screens stay, and the in-app assistant can change them. This amends stage 87, which had the builder configure settings too.

- **Rules, automations and pipelines** are running the business: their stage 82 screens and the assistant, not the builder (owner, 2026-12-02).

## Next
Amend stage 87 and ADR 1090 to match, and add a step that removes plugins, extension authoring outside the builder and the proposals screen.
