# The library's modes, before and after the tiers

The library's variables are in tiers (design/README.md, Variables). Before, one collection, Theme,
held eight modes. Now a brand is a mode of Brand and light or dark is a mode of Theme.

Each column is one of the eight old modes, with the Brand mode and Theme mode that replace it. Each
cell is the value the role resolves to now. All 768 values were compared with the old file's and all
are the same: a cell that differed would read "≠ was" with the old value.

| Role | Light (Composable OS + Light) | Dark (Composable OS + Dark) | Tradies Light (Tradies + Light) | Tradies Dark (Tradies + Dark) | Gym Light (Gym + Light) | Gym Dark (Gym + Dark) | Ghetto Movement Light (Ghetto Movement + Light) | Ghetto Movement Dark (Ghetto Movement + Dark) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `background` | #ffffff | #0a0a0a | #ffffff | #0e0d0a | #ffffff | #070b1f | #f5f4f0 | #0b0b0b |
| `foreground` | #0a0a0a | #fafafa | #13110f | #f9f6f2 | #0b1437 | #f3f4fb | #0b0b0b | #ffffff |
| `card` | #ffffff | #171717 | #ffffff | #171613 | #ffffff | #0f1533 | #ffffff | #161616 |
| `card-foreground` | #0a0a0a | #fafafa | #13110f | #f9f6f2 | #0b1437 | #f3f4fb | #0b0b0b | #ffffff |
| `popover` | #ffffff | #171717 | #ffffff | #171613 | #ffffff | #0f1533 | #ffffff | #232323 |
| `popover-foreground` | #0a0a0a | #fafafa | #13110f | #f9f6f2 | #0b1437 | #f3f4fb | #0b0b0b | #ffffff |
| `primary` | #171717 | #e5e5e5 | #ddf924 | #ddf924 | #c4f23a | #c4f23a | #7a3df5 | #7a3df5 |
| `primary-foreground` | #fafafa | #171717 | #171613 | #171613 | #0b1437 | #0b1437 | #ffffff | #ffffff |
| `secondary` | #f5f5f5 | #262626 | #f5f3ef | #282623 | #eceaff | #1c2350 | #eceae4 | #232323 |
| `secondary-foreground` | #171717 | #fafafa | #171613 | #f9f6f2 | #0b1437 | #f3f4fb | #0b0b0b | #ffffff |
| `muted` | #f5f5f5 | #262626 | #f5f3ef | #282623 | #f2f3f8 | #1a2044 | #eceae4 | #232323 |
| `muted-foreground` | #737373 | #a1a1a1 | #6a6965 | #a6a4a0 | #5a6182 | #a3a9c9 | #5c5c5c | #a3a3a3 |
| `accent` | #f5f5f5 | #262626 | #fbfee3 | #292c0d | #f0efff | #23265a | #efe8ff | #2a2140 |
| `accent-foreground` | #171717 | #fafafa | #171613 | #f9f6f2 | #0b1437 | #f3f4fb | #0b0b0b | #ffffff |
| `destructive` | #e7000b | #ff6467 | #e7000b | #ff6467 | #e7000b | #ff6467 | #e7000b | #ff6467 |
| `border` | #e5e5e5 | #ffffff 10.2% | #e5e3de | #2f2e2a | #e1e3ee | #262d57 | #dddcd6 | #2a2a2a |
| `input` | #e5e5e5 | #ffffff 14.9% | #e5e3de | #f9f6f2 14.9% | #e1e3ee | #f9f6f2 14.9% | #dddcd6 | #f9f6f2 14.9% |
| `ring` | #a1a1a1 | #737373 | #171613 | #ddf924 | #0b1437 | #c4f23a | #6a2de6 | #b79dff |
| `success` | #16a34a | #26c55f | #16a34a | #26c55f | #16a34a | #26c55f | #16a34a | #26c55f |
| `chart-1` | #f54900 | #1447e6 | #f54900 | #1447e6 | #f54900 | #1447e6 | #f54900 | #1447e6 |
| `chart-2` | #009689 | #00bc7d | #009689 | #00bc7d | #009689 | #00bc7d | #009689 | #00bc7d |
| `chart-3` | #104e64 | #fe9a00 | #104e64 | #fe9a00 | #104e64 | #fe9a00 | #104e64 | #fe9a00 |
| `chart-4` | #ffb900 | #ad46ff | #ffb900 | #ad46ff | #ffb900 | #ad46ff | #ffb900 | #ad46ff |
| `chart-5` | #fe9a00 | #ff2056 | #fe9a00 | #ff2056 | #fe9a00 | #ff2056 | #fe9a00 | #ff2056 |
| `sidebar` | #fafafa | #171717 | #171613 | #070604 | #0b1437 | #050818 | #0b0b0b | #0b0b0b |
| `sidebar-foreground` | #0a0a0a | #fafafa | #f5f5f2 | #f5f5f2 | #f3f4fb | #f3f4fb | #ffffff | #ffffff |
| `sidebar-primary` | #171717 | #1447e6 | #ddf924 | #ddf924 | #c4f23a | #c4f23a | #7a3df5 | #7a3df5 |
| `sidebar-primary-foreground` | #fafafa | #fafafa | #171613 | #171613 | #0b1437 | #0b1437 | #ffffff | #ffffff |
| `sidebar-accent` | #f5f5f5 | #262626 | #ffffff 9% | #ffffff 9% | #ffffff 9% | #ffffff 9% | #ffffff 9% | #ffffff 9% |
| `sidebar-accent-foreground` | #171717 | #fafafa | #f5f5f2 | #f5f5f2 | #f3f4fb | #f3f4fb | #ffffff | #ffffff |
| `sidebar-border` | #e5e5e5 | #ffffff 10.2% | #ffffff 10.2% | #ffffff 10.2% | #ffffff 10.2% | #ffffff 10.2% | #ffffff 10.2% | #ffffff 10.2% |
| `sidebar-ring` | #a1a1a1 | #737373 | #ddf924 | #ddf924 | #c4f23a | #c4f23a | #b79dff | #b79dff |
| `warning-border` | #fcd34d | #f59e0b 40% | #e2470f 45.1% | #ff6b3d 45.1% | #e2470f 45.1% | #ff6b3d 45.1% | #e2470f 45.1% | #ff6b3d 45.1% |
| `warning-bg` | #fffbeb | #f59e0b 10.2% | #fcede7 | #26160f | #fcede7 | #26160f | #fcede7 | #26160f |
| `warning-foreground` | #78350f | #fde68a | #13110f | #f9f6f2 | #0b1437 | #f3f4fb | #0b0b0b | #ffffff |
| `white` | #ffffff | #ffffff | #ffffff | #ffffff | #ffffff | #ffffff | #ffffff | #ffffff |
| `overlay` | #000000 50.2% | #000000 50.2% | #000000 50.2% | #000000 50.2% | #000000 50.2% | #000000 50.2% | #000000 50.2% | #000000 50.2% |
| `ring-50` | #a1a1a1 50% | #737373 50% | #ddf924 | #ddf924 50% | #c4f23a | #c4f23a 50% | #b79dff | #b79dff 50% |
| `destructive-10` | #e7000b 10% | #ff6467 10% | #e7000b 10% | #ff6467 10% | #e7000b 10% | #ff6467 10% | #e7000b 10% | #ff6467 10% |
| `destructive-20` | #e7000b 20% | #ff6467 20% | #e7000b 20% | #ff6467 20% | #e7000b 20% | #ff6467 20% | #e7000b 20% | #ff6467 20% |
| `destructive-40` | #e7000b 40% | #ff6467 40% | #e7000b 40% | #ff6467 40% | #e7000b 40% | #ff6467 40% | #e7000b 40% | #ff6467 40% |
| `destructive-60` | #e7000b 60% | #ff6467 60% | #e7000b 60% | #ff6467 60% | #e7000b 60% | #ff6467 60% | #e7000b 60% | #ff6467 60% |
| `destructive-90` | #e7000b 90% | #ff6467 90% | #e7000b 90% | #ff6467 90% | #e7000b 90% | #ff6467 90% | #e7000b 90% | #ff6467 90% |
| `primary-90` | #171717 90% | #e5e5e5 90% | #ddf924 90% | #ddf924 90% | #c4f23a 90% | #c4f23a 90% | #7a3df5 90% | #7a3df5 90% |
| `secondary-80` | #f5f5f5 80% | #262626 80% | #f5f3ef 80% | #282623 80% | #eceaff 80% | #1c2350 80% | #eceae4 80% | #232323 80% |
| `secondary-90` | #f5f5f5 90% | #262626 90% | #f5f3ef 90% | #282623 90% | #eceaff 90% | #1c2350 90% | #eceae4 90% | #232323 90% |
| `accent-50` | #f5f5f5 50% | #262626 50% | #fbfee3 50% | #292c0d 50% | #f0efff 50% | #23265a 50% | #efe8ff 50% | #2a2140 50% |
| `input-30` | #e5e5e5 30% | #ffffff 4.5% | #e5e3de 30% | #f9f6f2 4.5% | #e1e3ee 30% | #f9f6f2 4.5% | #dddcd6 30% | #f9f6f2 4.5% |
| `input-50` | #e5e5e5 50% | #ffffff 7.5% | #e5e3de 50% | #f9f6f2 7.5% | #e1e3ee 50% | #f9f6f2 7.5% | #dddcd6 50% | #f9f6f2 7.5% |
| `input-80` | #e5e5e5 80% | #ffffff 11.9% | #e5e3de 80% | #f9f6f2 11.9% | #e1e3ee 80% | #f9f6f2 11.9% | #dddcd6 80% | #f9f6f2 11.9% |
| `foreground-60` | #0a0a0a 60% | #fafafa 60% | #13110f 60% | #f9f6f2 60% | #0b1437 60% | #f3f4fb 60% | #0b0b0b 60% | #ffffff 60% |
| `muted-50` | #f5f5f5 50% | #262626 50% | #f5f3ef 50% | #282623 50% | #f2f3f8 50% | #1a2044 50% | #eceae4 50% | #232323 50% |
| `border-50` | #e5e5e5 50% | #ffffff 5.1% | #e5e3de 50% | #2f2e2a 50% | #e1e3ee 50% | #262d57 50% | #dddcd6 50% | #2a2a2a 50% |
| `background-10` | #ffffff 10% | #0a0a0a 10% | #ffffff 10% | #0e0d0a 10% | #ffffff 10% | #070b1f 10% | #f5f4f0 10% | #0b0b0b 10% |
| `background-20` | #ffffff 20% | #0a0a0a 20% | #ffffff 20% | #0e0d0a 20% | #ffffff 20% | #070b1f 20% | #f5f4f0 20% | #0b0b0b 20% |
| `sidebar-foreground-70` | #0a0a0a 70% | #fafafa 70% | #f5f5f2 70% | #f5f5f2 70% | #f3f4fb 70% | #f3f4fb 70% | #ffffff 70% | #ffffff 70% |
| `transparent` | #ffffff 0% | #0a0a0a 0% | #ffffff 0% | #0e0d0a 0% | #ffffff 0% | #070b1f 0% | #f5f4f0 0% | #0b0b0b 0% |
| `ring-destructive` | #e7000b 20% | #ff6467 40% | #e7000b 20% | #ff6467 40% | #e7000b 20% | #ff6467 40% | #e7000b 20% | #ff6467 40% |
| `button-destructive-bg` | #e7000b | #ff6467 60% | #e7000b | #ff6467 60% | #e7000b | #ff6467 60% | #e7000b | #ff6467 60% |
| `button-outline-bg` | #ffffff | #ffffff 4.5% | #ffffff | #f9f6f2 4.5% | #ffffff | #f9f6f2 4.5% | #f5f4f0 | #f9f6f2 4.5% |
| `button-outline-border` | #e5e5e5 | #ffffff 14.9% | #e5e3de | #f9f6f2 14.9% | #e1e3ee | #f9f6f2 14.9% | #dddcd6 | #f9f6f2 14.9% |
| `button-outline-hover-bg` | #f5f5f5 | #ffffff 7.5% | #fbfee3 | #f9f6f2 7.5% | #f0efff | #f9f6f2 7.5% | #efe8ff | #f9f6f2 7.5% |
| `ghost-hover-bg` | #f5f5f5 | #262626 50% | #fbfee3 | #292c0d 50% | #f0efff | #23265a 50% | #efe8ff | #2a2140 50% |
| `field-bg` | #ffffff 0% | #ffffff 4.5% | #ffffff 0% | #f9f6f2 4.5% | #ffffff 0% | #f9f6f2 4.5% | #f5f4f0 0% | #f9f6f2 4.5% |
| `field-hover-bg` | #ffffff 0% | #ffffff 7.5% | #ffffff 0% | #f9f6f2 7.5% | #ffffff 0% | #f9f6f2 7.5% | #f5f4f0 0% | #f9f6f2 7.5% |
| `switch-track-off` | #e5e5e5 | #ffffff 11.9% | #e5e3de | #f9f6f2 11.9% | #e1e3ee | #f9f6f2 11.9% | #dddcd6 | #f9f6f2 11.9% |
| `switch-thumb-on` | #ffffff | #171717 | #171613 | #171613 | #0b1437 | #0b1437 | #ffffff | #ffffff |
| `switch-thumb-off` | #ffffff | #fafafa | #ffffff | #f9f6f2 | #ffffff | #f3f4fb | #f5f4f0 | #ffffff |
| `tabs-trigger-fg` | #0a0a0a 60% | #a1a1a1 | #13110f 60% | #a6a4a0 | #0b1437 60% | #a3a9c9 | #0b0b0b 60% | #a3a3a3 |
| `tabs-trigger-active-bg` | #ffffff | #ffffff 4.5% | #ffffff | #f9f6f2 4.5% | #ffffff | #f9f6f2 4.5% | #f5f4f0 | #f9f6f2 4.5% |
| `tabs-trigger-active-border` | #ffffff 0% | #ffffff 14.9% | #ffffff 0% | #f9f6f2 14.9% | #ffffff 0% | #f9f6f2 14.9% | #f5f4f0 0% | #f9f6f2 14.9% |
| `kbd-tooltip-bg` | #ffffff 20% | #0a0a0a 10% | #ffffff 20% | #0e0d0a 10% | #ffffff 20% | #070b1f 10% | #f5f4f0 20% | #0b0b0b 10% |
| `destructive-focus-bg` | #e7000b 10% | #ff6467 20% | #e7000b 10% | #ff6467 20% | #e7000b 10% | #ff6467 20% | #e7000b 10% | #ff6467 20% |
| `destructive-5` | #e7000b 5% | #ff6467 5% | #e7000b 5% | #ff6467 5% | #e7000b 5% | #ff6467 5% | #e7000b 5% | #ff6467 5% |
| `destructive-30` | #e7000b 30% | #ff6467 30% | #e7000b 30% | #ff6467 30% | #e7000b 30% | #ff6467 30% | #e7000b 30% | #ff6467 30% |
| `muted-60` | #f5f5f5 60% | #262626 60% | #f5f3ef 60% | #282623 60% | #f2f3f8 60% | #1a2044 60% | #eceae4 60% | #232323 60% |
| `muted-40` | #f5f5f5 40% | #262626 40% | #f5f3ef 40% | #282623 40% | #f2f3f8 40% | #1a2044 40% | #eceae4 40% | #232323 40% |
| `muted-30` | #f5f5f5 30% | #262626 30% | #f5f3ef 30% | #282623 30% | #f2f3f8 30% | #1a2044 30% | #eceae4 30% | #232323 30% |
| `primary-foreground-20` | #fafafa 20% | #171717 20% | #171613 20% | #171613 20% | #0b1437 20% | #0b1437 20% | #ffffff 20% | #ffffff 20% |
| `primary-ink` | #171717 | #e5e5e5 | #171613 | #ddf924 | #0b1437 | #c4f23a | #6a2de6 | #b79dff |
| `attention` | #d97706 | #d97706 | #ddf924 | #ddf924 | #b8b5ff | #b8b5ff | #b79dff | #b79dff |
| `topbar` | #ffffff | #0a0a0a | #171613 | #070604 | #0b1437 | #050818 | #0b0b0b | #0b0b0b |
| `topbar-foreground` | #0a0a0a | #fafafa | #f5f5f2 | #f5f5f2 | #f3f4fb | #f3f4fb | #ffffff | #ffffff |
| `topbar-muted-foreground` | #737373 | #a1a1a1 | #a8a8a3 | #a8a8a3 | #a9aecb | #a9aecb | #a3a3a3 | #a3a3a3 |
| `topbar-border` | #e5e5e5 | #ffffff 10.2% | #ffffff 10.2% | #ffffff 10.2% | #ffffff 10.2% | #ffffff 10.2% | #ffffff 10.2% | #ffffff 10.2% |
| `topbar-muted` | #f5f5f5 | #262626 | #ffffff 9% | #ffffff 9% | #ffffff 9% | #ffffff 9% | #ffffff 9% | #ffffff 9% |
| `topbar-primary` | #171717 | #e5e5e5 | #f5f5f2 | #f5f5f2 | #f3f4fb | #f3f4fb | #ffffff | #ffffff |
| `topbar-primary-foreground` | #fafafa | #171717 | #171613 | #070604 | #0b1437 | #050818 | #0b0b0b | #0b0b0b |
| `topbar-field` | #ffffff | #ffffff 4.5% | #ffffff 0% | #0e0d0a 0% | #ffffff 0% | #070b1f 0% | #f5f4f0 0% | #0b0b0b 0% |
| `topbar-field-border` | #e5e5e5 | #ffffff 14.9% | #ffffff 16.1% | #ffffff 16.1% | #ffffff 16.1% | #ffffff 16.1% | #ffffff 16.1% | #ffffff 16.1% |
| `slice-current` | #0a0a0a | #fafafa | #ddf924 | #ddf924 | #c4f23a | #c4f23a | #b79dff | #b79dff |
| `sidebar-current` | #ffffff 0% | #0a0a0a 0% | #ddf924 | #ddf924 | #c4f23a | #c4f23a | #b79dff | #b79dff |
| `heading-family` | Inter | Inter | Inter | Inter | Inter | Inter | Impact | Impact |
| `heading-weight` | 600 | 600 | 600 | 600 | 800 | 800 | 400 | 400 |
| `heading-case` | original | original | original | original | upper | upper | upper | upper |
| `button-radius` | 8 | 8 | 8 | 8 | 999 | 999 | 4 | 4 |

Also unchanged: `radius-sm` 6, `radius-md` 8, `radius-lg` 10, `radius-xl` 14, and the eight `kind-*`
colours, which moved from the Rostering collection into Theme.
