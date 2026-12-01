# Designing the builder

Follows "A builder chat for each customer" (`.kim/plans/2026-12-01-a-builder-chat-for-each-customer.md`):
invited businesses only, build any product from our parts, never edit what's standard, a Publish
button, preview on a copy of their data, model cost included up to a monthly limit.

## The design (see the mockups)
- **Start:** "What does your business do?", in a sentence, or start from CRM, Gym or Nothing.
- **The builder:** chat on the left, the real app on the right, running on the draft against the
  copy of the business's data. The top bar shows the draft and its number of changes, History,
  Changes and Publish.
- **What the model did** shows as a short checklist under each reply (record, screen, menu,
  checks), in plain words, with no code.
- **Preview:** view as Owner, Staff or Customer, on desktop or phone. New things are outlined
  until published. The copy of the data can be refreshed.
- **Publish:** lists the changes in plain words, with Undo on each, shows that the checks passed,
  and says what happens to the data. Going back is History, which publishes an older version.
- **Phone:** the same builder, with Chat and Preview as two tabs.

## Decided without asking
- The model's sample rows (e.g. three made-up projects) exist only in the preview copy, never in
  live data.
- A build that fails its checks shows why in the chat, and the model fixes it before Publish is
  enabled.

## Decisions
- **The layout as drawn:** chat left, preview right, Publish at the top.
- **A full-screen page of its own**, reached from a Build link every admin always has; editing the menu can never remove it.
- **One shared draft per business.** Every admin sees the same draft, and Publish publishes all of it.
- **Point at something in the preview** (📍) and talk about it in the chat.
- **No files for the business.** It sees only the plain-words list of changes; you see the files as operator.
- **The publish dialog as drawn.**
- **The first screen as drawn.**
- **The full builder on a phone**, with Chat and Preview as two tabs.

## Next
Write stage 85 (`docs/stages/85-the-builder.md`) and its ADR from this plan and the one before it.
