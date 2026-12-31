# ADR 2493: A perk's code shows when it is asked for

Status: accepted (stage 189).

## Decision

1. **Perks are part of the setting `rewards`**: a name, the offer, a picture, a code or none, and who it is for
   (plans, home locations, months as a member).
2. **The host decides who sees one.** Somebody with no plan sees none.
3. **The list says that there is a code, never the code.** Pressing it asks the host again and is written in the
   audit log, so a business can tell a local shop how often it was used.

## Consequences

- A code can be passed on by a member once they have seen it. A business that minds uses "Show this".
