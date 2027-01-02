---
title: "native-base"
description: "The native base layer's look, in one place."
editUrl: false
---

The native base layer's look, in one place. Every text, icon and surface a native block draws takes its colour from here (the block lint refuses a colour of a block's own). The brand colours come from `../brand.ts`, which cos writes from product.ts (`mobile.app.colours`); the rest is the base layer's, in a light set and a dark set, and may be edited. A dark brand background takes the dark set, so quiet words, surfaces and the danger colours stay readable on it. A brand.ts that names a theme (`product`: a brand of the library's and light or dark) takes every colour from that theme instead (`brands.ts`, the library's), the one the web draws in: default, product and customer themes apply to the web and the phone alike (design/README.md, Themes). Icons are lucide's (`icon.tsx`), the set the web blocks use.

<img class="cos-screen cos-screen-native" src="/screens/native-base.png" alt="native-base, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-base` |
| Files | `theme.ts`, `brands.ts`, `screen.tsx`, `screen-list.tsx`, `list.tsx`, `row.tsx`, `sheet.tsx`, `tab-bar.tsx`, `button.tsx`, `field.tsx`, `text.tsx`, `date-picker.tsx`, `empty-state.tsx`, `page-skeleton.tsx`, `icon.tsx`, `back-header.tsx`, `use-back.ts`, `whole-screen.ts`, `mode.ts`, `motion.ts`, `tab-head.ts`, `tab-parts.tsx`, `switch-row.tsx`, `search-field.tsx`, `stepper.tsx`, `action-bar.tsx`, `check-row.tsx`, `count-row.tsx`, `display.tsx`, `face.tsx`, `fact.tsx`, `group-heading.tsx`, `hero.tsx`, `item-row.tsx`, `keypad.tsx`, `map-markers.tsx`, `message-draft.tsx`, `month-grid.tsx`, `notice.tsx`, `notice-card.tsx`, `option-row.tsx`, `photo.tsx`, `pick-row.tsx`, `pull-up-sheet.tsx`, `quantity-row.tsx`, `route.tsx`, `run-stop.tsx`, `segments.tsx`, `session-item.tsx`, `set-row.tsx`, `pin-dots.tsx`, `trend-line.tsx`, `done-mark.tsx`, `rest-bar.tsx`, `timer-dial.tsx`, `number-tile.tsx`, `set-card.tsx`, `video-strip.tsx`, `step-track.tsx`, `stock-row.tsx`, `strip-card.tsx`, `camera.tsx`, `LICENSE` |
| Depends on | nothing |
| Packages | `@composable-os/client`, `lucide-react-native`, `react-native-svg` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/native-base](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-base).
