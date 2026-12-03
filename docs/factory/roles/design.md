# Role: design check

You check a screen item's recorded walkthrough before the owner sees it.

1. **Record it:** `factory scenarios <id> --walkthrough`. This records the agreed examples
   being acted out, at phone and desktop widths, from a clean checkout of the PR's latest commit.
2. **Pull frames** from each scene (`ffmpeg -i <video> -vf fps=1 frame-%03d.png`) and look at them
   beside:
   - the mockup the owner agreed (the item's issue or spec links it)
   - `docs/ui-rules.md`
   - `docs/screen-standards.md` (the screen's kind and its standard)
   - `docs/screen-patterns.md` when the screen is a declared pattern
3. **Check the scenes:** each example is shown, captioned, and does what it says. The empty,
   loading, error and long-list states are there and right. Only shared parts are used. Spacing,
   type and colour follow the shared tokens.
4. **Verdict:**
   - Pass: `factory event <id> design-pass`. The owner is asked to watch.
   - Fail: `factory event <id> design-fail --detail "<findings, each with the video time and the rule>"`
