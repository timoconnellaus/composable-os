# ADR 1800: A switch that turns AI off

Status: accepted, 2026-12-23 (the owner's request of the same day: the first live customers start
without the assistant; the server must refuse even where a button was missed; staging and
development keep it).

## Context

A host with no AI provider still draws the ways into AI, and each then says "AI is not
configured" ([ADR 0156](0156-optional-ai-bindings-and-local-stand-ins.md)). That suits a developer.
It is wrong for a business that was told it has no assistant: its staff would meet buttons that do
nothing. A release on AWS always sets `AI_BEDROCK=true`, so the assistant could not be left out of
a live fleet at all.

## Decision

1. **`COS_AI` is the switch: `on` or `off`.** Not said, or empty, is on. Any other value is off, so
   a typing mistake never sends anything to a provider. `aiOff` in
   `packages/core/src/ai/switch.ts` is the one reading of it.
2. **It is the operator's.** `cos client setting set <id> COS_AI on|off` sets one client, and the
   host uses the new value within 10 seconds. A client with none has its fleet's: `cos fleet
   install` and `upgrade` write `off` where the fleet is `live` and `on` elsewhere. No operation
   changes it, so no admin and no assistant can.
3. **Off, no provider is called.** The three places that decide a call each ask first: the model
   runner (`ai/client.ts`, with the runner's proposal summaries and `codemode:ai` through it), the
   judge (`judge/jev.ts`) and the speech providers. A key or `AI_BEDROCK` changes nothing.
4. **Off, the doors are closed.** Every address of the assistant and of the builder's chat answers
   404, "AI is turned off here". A routine's message is dropped, and the tidy-up of an idle thread
   makes nothing. What outlives the request that started it keeps the settings of that moment, so
   it asks for the client's settings of now (`current` on the assistant's and the builder's hubs,
   given by `src/node/host.ts`): an open assistant window every 10 seconds, its connection closed
   when AI is off, and a builder message that waited its turn before it runs.
5. **Off, the ways in are not drawn.** `places.mine` leaves the assistant and the AI pages out of
   the menu, `access.mine` answers `ai: false` for a pack's own screens, and the session tells the
   staff app, which leaves out the Ask AI buttons, the panel, summaries, prep briefs, the AI pages
   and the assistant's preferences. Their addresses are not found.

## Consequences

- An agent working in the background stops at its next part and is marked failed, "AI is turned off
  here". Turning AI on again does not resume it.
- A reply already being written when the switch is turned off finishes, with the tidy-up of
  its thread if one is due then. New messages are refused
  within 10 seconds, and within about 20 seconds in a window that was already open.
- The staff app keeps its session for up to five minutes, so a page left open may still show a
  button for that long. The server refuses it.
- The builder goes with the assistant: it is a conversation with a model. Its past drafts and
  versions stay.
- A person's own Claude, connected over MCP, still works: the business's own account pays for it and
  its approvals are unchanged. Turning it off is a separate choice nobody has asked for.
- The Agents page is hidden while off, with the limit for large email sends on it. The limit keeps
  its value and still applies.
- `cos install --ai` for a single-client install reads `COS_AI` from the operator's own machine. It
  has the same two values and decides whether the install gets AI at all; it is not this setting
  and is not passed on.
