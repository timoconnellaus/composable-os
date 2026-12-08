# Design up front in FigCraft

## Decided
- **FigCraft holds every screen design.** kim interviews link to its frames instead of carrying mockups.
- **Scope:** the staff app (every pack's screens), customer-facing client apps (web and native), the trades product end to end, the gym product end to end, and the marketing and docs sites.
- **The workbench is dropped.** An agreed FigCraft frame is the binding design: it replaces the agreed mockup (U33) and the workbench approval of pattern bindings (ADR 1120), both amended with a dated note. Built screens are still passed in kim review, checked against the frame.
- **Library:** every shared part in `packages/ui` is a FigCraft component, mapped to its code with code connect.
- **Location:** `design/` in the repo, committed, as files that mirror the apps: `design/library.figcraft` (Foundations and Components, published as a FigCraft library) and a folder per app (`design/apps/trade/staff/`, `design/apps/trade/mobile/`, `design/apps/gym/staff/`, `design/apps/gym/member/`, more as their steps start) holding one file per screen or flow, each using the library. Git cannot merge a `.figcraft` file, so two pieces of work never share one (decided 2026-12-08). The gym product has a staff app and a member app; the trades product has a staff app (no client app yet). **COS-64** (Platform backlog) adds the check on main that the components match `packages/ui`.
- **Who draws:** mostly agents over MCP. Tim sketches now and then, and agents finish the designs against the components.
- **Design to Multica:** one item per screen or flow, linking its FigCraft frame plus an exported PNG, made by the coordinator once Tim passes the design.
- **Gate:** a screen item waits until its design is passed. Other items are unaffected.
- **FigCraft closed:** agents work headless on `design/`. Tim watches by keeping the file open, and it reloads on each save (tested 2026-12-08).
- **The kim factory is retired** (PR #798, merged). The owner's design decisions, rubric and exemplars moved to `docs/design/`. Multica's skills were updated to point there.

## The work: one PR, built in steps, reviewed as it goes
1. **The component library:** every `packages/ui` part drawn as a FigCraft component and mapped with code connect.
2. **The rules:** amend U33, ADR 1120 and `docs/screen-standards.md` to name the FigCraft frame as the binding design. Update Multica's `cos-design` and `cos-brief` skills to draw options in FigCraft instead of kim mockups.
3. **The trades staff app and mobile app** (`apps/trade/staff`, `apps/trade/mobile`), starting with real estate management, scheduling and stock (`.kim/plans/2026-12-08-tradies-staff-app-the-first-three-areas.md`).
4. **The gym staff app and member app** (`apps/gym/staff`, `apps/gym/member`), end to end.
5. **The staff app's screens,** pack by pack.
6. **Client apps** (web and native), then the marketing and docs sites.

Tim reviews each step before the next one starts.
