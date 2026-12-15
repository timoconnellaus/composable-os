# Shared components in kim designs

## Decided

- **Mockups stay HTML.** FigCraft is not part of interviews: drawing there is slow, and every part ends up drawn twice.
- **A mockup is built from the real parts** in `packages/ui`, with sample data. The picked option is already the code.
- **A mockup can add a new part.** It sits beside its mockup until that option wins, then moves into `packages/ui`.
- **Agreeing records pictures** of the mockup at each width and theme.
- **The check compares the built screen with the agreed pictures,** with a small tolerance. Not with the mockup drawn again, which would change together with the screen.
- **A changed screen is shown side by side:** agreed next to current, the differences outlined.
- **A mockup's file lives in `.kim/mockups`,** so kim works the same in every repo. The mockup names the screen it designs in its own file.
- **The 593 agreed FigCraft frames are all redrawn in HTML now,** by Opus subagents. (Owner's answer; I had suggested redrawing each only when it next changed.)
- **Stage 96's screen generator stops.** A mockup built from the real parts is already the screen's code.
- **The proof is Book a class** (gym, member's phone).
- **kim's workspace has one kind of thing per tab:** Canvas, Diagrams, Document. Built and live on 15 December.

## Order

1. The proof: Book a class, start to finish. Mockup from the shared parts, one round of pushback, agree, change the code, watch the check fail. Time each round.
2. The redraw of the 593 frames, once the proof has settled the mockup's file format and the check. Each redrawn screen is held against its frame's picture before it replaces it.
3. The docs: the ADRs that reverse "FigCraft before build", and stage 96's status.

## Not decided

- How the Opus subagents are run for the redraw (how many at once, and who looks at the results).

## The move, 15 December

- **kim's library** shows every mockup in `.kim/mockups` on one canvas (`kim library` sends them; only changed files go up). In kim's PR 354.
- **489 of the 593 chosen frames already have code that draws them** (`design/frames.json`: a block's view or a waiting screen, with a fixture state each). `node design/tools/mockups.mjs` draws each one as the frames check does and saves the page as HTML under `.kim/mockups/<product>/<page>/`, with its stylesheets and fonts once each under `.kim/mockups/shared/`. All 489 drew.
- **These are the screen's page, without the app's shell** (sidebar and header), as the frames check compares them.
- **104 chosen frames have no code yet.** Those are the ones to draw by hand from the shared parts.
- The exported files are built from the views and fixtures; a design change is made there and exported again, not in the HTML.
