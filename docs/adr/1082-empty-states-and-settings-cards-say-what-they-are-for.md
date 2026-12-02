# ADR 1082: Empty states and set-up cards say what they are for

Status: accepted, 2026-12-02. From the second screen review's cross-cutting faults. Builds on
[ADR 1081](1081-tailored-screens-primitives-shared-patterns-chosen.md) (U34 test 6) and screen
standards L6 and S2.

## Context

Two reviews of the staff app found the same two fillers on many screens. Empty lists and panels
said "No … yet", "Nothing yet." or "No results" with no word about what goes there or how to
start, because the shared empty state's action was optional and a bare sentence was easier still.
Thirteen cards on Settings → Your business said "Set up and change." (or "See how it is set up."),
written once in the page for every set-up list and core settings page, because nothing declared
what each governs.

## Decision

1. **An empty state's first step is required by its type.** The shared `EmptyState`
   (`packages/ui`, copied to `blocks/ui-empty-state`) takes either the `action` that starts the
   first one, or `noFirstStep` naming why there is none from here (`nothing-matched`,
   `customers-fill-it`, `made-elsewhere`, `someone-else-adds`, `all-done`) together with a
   `description` that says what fills it or who can. Every use is a decision. The generic table
   takes its empty state from its caller; it has no fallback of its own. A load failure is not an
   empty state: `ErrorState` is built on `Empty` directly.
2. **A set-up card's line is declared where the card is.** A set-up object
   (`navigation: "settings"`) must give `settingsLine`: one line, in the business's words, of what
   it governs. The contract's type requires it, and the manifest check (`cos ext check`, install)
   refuses a set-up object without one, or with a filler line. Any other object may give one, for
   a product that files its list under Settings (membership plans). Core's own settings pages
   carry their line beside their route (`CORE_SETTINGS`). `places.mine` returns it as each
   entry's `description`, and the card shows it; the page writes no line of its own.
3. **No lint for bare sentences.** A bare empty sentence has no reliable mark: the same words are
   status lines, field hints and labels. The type and review catch it instead.

## Consequences

- A runtime extension with a set-up object and no `settingsLine` is refused at its next check or
  install until it adds one. Every shipped pack's set-up objects have theirs.
- Native blocks keep their own empty lines (the part is web only).
